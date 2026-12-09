/**
 * FraudGuard AI — Full-Stack Server Entry Point
 *
 * Serves the REST API (/api/*) backed by SQLite and the Isolation Forest ML engine,
 * and mounts Vite middleware in development or static dist/ assets in production.
 */

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  GEO_LOCATIONS,
  HIGH_RISK_MERCHANTS,
  NORMAL_MERCHANTS,
  generateSyntheticTransaction,
  getAllCustomers,
  getDashboardSnapshot,
  getTransactionById,
  ingestAndScoreTransaction,
  queryAlerts,
  queryTransactions,
  seedInitialTransactions,
  updateAlertReview,
  type AlertReviewStatus,
} from './server/db.ts';
import { isolationForest } from './server/mlModel.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const VALID_REVIEW_STATUSES = new Set<AlertReviewStatus>([
  'Pending',
  'Confirmed Fraud',
  'Cleared',
  'Reviewed',
]);

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

/** Reject payloads that look like real banking credentials or payment card numbers */
function containsSensitiveCardPattern(text: string): boolean {
  const digitsOnly = text.replace(/[\s-]/g, '');
  return /\b\d{13,19}\b/.test(digitsOnly);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '100kb' }));

  // Basic security headers for API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'FraudGuard AI Engine',
      database: 'SQLite (WAL)',
      model: {
        algorithm: 'Isolation Forest',
        nEstimators: isolationForest.nEstimators,
        maxSamples: isolationForest.maxSamples,
        trainingSamples: isolationForest.trainingSampleCount,
        trainedAt: isolationForest.trainedAt,
      },
    });
  });

  app.get('/api/dashboard', (_req, res) => {
    try {
      res.json(getDashboardSnapshot());
    } catch {
      res.status(500).json({ error: 'Failed to aggregate dashboard telemetry.' });
    }
  });

  app.get('/api/catalog', (_req, res) => {
    res.json({
      customers: getAllCustomers(),
      normalMerchants: NORMAL_MERCHANTS,
      highRiskMerchants: HIGH_RISK_MERCHANTS,
      locations: GEO_LOCATIONS.map((g) => ({ city: g.city, countryCode: g.countryCode })),
    });
  });

  app.get('/api/transactions', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';
      const riskLevel =
        typeof req.query.riskLevel === 'string' ? req.query.riskLevel.slice(0, 24) : 'All';
      const status = typeof req.query.status === 'string' ? req.query.status.slice(0, 24) : 'All';
      const rawLimit = Number(req.query.limit ?? 120);
      const limit = Number.isFinite(rawLimit) ? Math.min(250, Math.max(1, rawLimit)) : 120;

      const items = queryTransactions({ search, riskLevel, status, limit });
      res.json({ transactions: items, count: items.length });
    } catch {
      res.status(500).json({ error: 'Failed to retrieve transactions.' });
    }
  });

  app.get('/api/transactions/:id', (req, res) => {
    const id = sanitizeText(req.params.id, 40);
    if (!id) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }
    const detail = getTransactionById(id);
    if (!detail.transaction) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    res.json(detail);
  });

  app.post('/api/transactions', (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const customerId = sanitizeText(body.customerId, 24);
      const merchantName = sanitizeText(body.merchantName, 80);
      const merchantCategory = sanitizeText(body.merchantCategory, 60) || 'General Retail';
      const location = sanitizeText(body.location, 80);
      const amount = Number(body.amount);
      const txFrequency1hOverride =
        body.txFrequency1h !== undefined ? Number(body.txFrequency1h) : undefined;
      const merchantRiskIndex =
        body.merchantRiskIndex !== undefined ? Number(body.merchantRiskIndex) : undefined;

      if (!Number.isFinite(amount) || amount <= 0 || amount > 250000) {
        res.status(400).json({
          error: 'Amount must be a positive number between $0.01 and $250,000.',
        });
        return;
      }

      if (!merchantName || merchantName.length < 2) {
        res.status(400).json({ error: 'Merchant name is required.' });
        return;
      }

      if (!location || location.length < 2) {
        res.status(400).json({ error: 'Transaction location is required.' });
        return;
      }

      if (
        containsSensitiveCardPattern(merchantName) ||
        containsSensitiveCardPattern(customerId)
      ) {
        res.status(400).json({
          error: 'Real card numbers or banking credentials are prohibited. Use fictional customer IDs.',
        });
        return;
      }

      if (
        txFrequency1hOverride !== undefined &&
        (!Number.isFinite(txFrequency1hOverride) ||
          txFrequency1hOverride < 1 ||
          txFrequency1hOverride > 50)
      ) {
        res.status(400).json({ error: 'Hourly frequency must be between 1 and 50.' });
        return;
      }

      if (
        merchantRiskIndex !== undefined &&
        (!Number.isFinite(merchantRiskIndex) || merchantRiskIndex < 0 || merchantRiskIndex > 1)
      ) {
        res.status(400).json({ error: 'Merchant risk index must be between 0.0 and 1.0.' });
        return;
      }

      const result = ingestAndScoreTransaction({
        customerId: customerId || undefined,
        amount,
        merchantName,
        merchantCategory,
        merchantRiskIndex,
        location,
        txFrequency1hOverride,
      });

      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'Failed to process transaction.' });
    }
  });

  app.post('/api/transactions/generate', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawMode = typeof body.mode === 'string' ? body.mode : 'auto';
      const mode =
        rawMode === 'normal' || rawMode === 'suspicious' || rawMode === 'high_risk'
          ? rawMode
          : 'auto';

      const result = generateSyntheticTransaction(mode);
      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'Failed to generate synthetic transaction.' });
    }
  });

  app.get('/api/alerts', (req, res) => {
    try {
      const reviewStatus =
        typeof req.query.reviewStatus === 'string' ? req.query.reviewStatus.slice(0, 30) : 'All';
      const riskLevel =
        typeof req.query.riskLevel === 'string' ? req.query.riskLevel.slice(0, 24) : 'All';
      const alerts = queryAlerts({ reviewStatus, riskLevel, limit: 150 });
      res.json({ alerts, count: alerts.length });
    } catch {
      res.status(500).json({ error: 'Failed to retrieve fraud alerts.' });
    }
  });

  app.patch('/api/alerts/:id/review', (req, res) => {
    try {
      const alertId = sanitizeText(req.params.id, 40);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reviewStatus = sanitizeText(body.reviewStatus, 30) as AlertReviewStatus;
      const reviewerNote = sanitizeText(body.reviewerNote, 300);

      if (!alertId) {
        res.status(400).json({ error: 'Invalid alert ID.' });
        return;
      }

      if (!VALID_REVIEW_STATUSES.has(reviewStatus)) {
        res.status(400).json({
          error: 'reviewStatus must be Pending, Reviewed, Confirmed Fraud, or Cleared.',
        });
        return;
      }

      const updated = updateAlertReview(alertId, reviewStatus, reviewerNote);
      if (!updated) {
        res.status(404).json({ error: 'Fraud alert not found.' });
        return;
      }

      res.json({ alert: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update alert status.' });
    }
  });

  app.post('/api/demo/reset', (_req, res) => {
    try {
      seedInitialTransactions(true);
      res.json({ ok: true, snapshot: getDashboardSnapshot() });
    } catch {
      res.status(500).json({ error: 'Failed to reset demo dataset.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FraudGuard AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FraudGuard AI server:', err);
  process.exit(1);
});
