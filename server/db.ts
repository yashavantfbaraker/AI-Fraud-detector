/**
 * FraudGuard AI — SQLite Persistence Layer
 *
 * Uses better-sqlite3 with strictly parameterized prepared statements.
 * Stores fictional customer baselines, scored financial transactions,
 * and fraud alerts with review workflow state.
 */

import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import {
  isolationForest,
  type FeatureContribution,
  type RiskLevel,
  type TransactionStatus,
} from './mlModel.ts';

export interface CustomerProfile {
  customer_id: string;
  full_name: string;
  home_city: string;
  country_code: string;
  lat: number;
  lng: number;
  avg_spend: number;
  account_tier: string;
}

export interface TransactionRecord {
  id: string;
  customer_id: string;
  customer_name: string;
  amount: number;
  merchant_name: string;
  merchant_category: string;
  location: string;
  country_code: string;
  is_foreign: number;
  tx_timestamp: string;
  tx_frequency_1h: number;
  avg_customer_spend: number;
  spend_deviation_ratio: number;
  merchant_risk_index: number;
  distance_km: number;
  isolation_score: number;
  avg_path_length: number;
  risk_score: number;
  risk_level: RiskLevel;
  status: TransactionStatus;
  anomaly_reasons: string[];
  feature_contributions: FeatureContribution[];
  created_at: string;
}

export type AlertReviewStatus = 'Pending' | 'Confirmed Fraud' | 'Cleared' | 'Reviewed';

export interface FraudAlertRecord {
  id: string;
  transaction_id: string;
  customer_id: string;
  customer_name: string;
  amount: number;
  merchant_name: string;
  merchant_category: string;
  location: string;
  tx_timestamp: string;
  risk_score: number;
  risk_level: RiskLevel;
  reasons: string[];
  review_status: AlertReviewStatus;
  reviewer_note: string;
  reviewed_at: string | null;
  created_at: string;
}

export interface MerchantCatalogItem {
  name: string;
  category: string;
  riskIndex: number;
}

export const NORMAL_MERCHANTS: MerchantCatalogItem[] = [
  { name: 'Whole Foods Market', category: 'Groceries', riskIndex: 0.06 },
  { name: 'Blue Bottle Coffee', category: 'Dining & Cafe', riskIndex: 0.08 },
  { name: 'ConEdison Utility Pay', category: 'Utilities', riskIndex: 0.05 },
  { name: 'Delta Air Lines', category: 'Airlines & Travel', riskIndex: 0.22 },
  { name: 'Apple Store Online', category: 'Consumer Tech', riskIndex: 0.24 },
  { name: 'Target Retail #0412', category: 'Department Store', riskIndex: 0.11 },
  { name: 'Uber Trip Services', category: 'Transit & Rideshare', riskIndex: 0.14 },
  { name: 'AWS Cloud Billing', category: 'Software & Cloud', riskIndex: 0.16 },
  { name: 'CVS Pharmacy #209', category: 'Healthcare', riskIndex: 0.07 },
  { name: 'Marriott Hotels', category: 'Hospitality', riskIndex: 0.21 },
];

export const HIGH_RISK_MERCHANTS: MerchantCatalogItem[] = [
  { name: 'Vortex Offshore Crypto', category: 'Offshore Crypto Exchange', riskIndex: 0.91 },
  { name: 'Apex Bullion & Wire', category: 'Precious Metals & Wire', riskIndex: 0.86 },
  { name: 'NovaGift Bulk Cards', category: 'Prepaid Gift Cards', riskIndex: 0.82 },
  { name: 'Zenith Luxury Watches', category: 'High-Value Luxury', riskIndex: 0.68 },
  { name: 'GlobalRemit Express', category: 'Cross-Border Remittance', riskIndex: 0.78 },
  { name: 'PrimeBet Sportsbook', category: 'Online Gaming & Wagering', riskIndex: 0.74 },
];

export interface GeoLocationNode {
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
}

export const GEO_LOCATIONS: GeoLocationNode[] = [
  { city: 'New York, US', countryCode: 'US', lat: 40.7128, lng: -74.006 },
  { city: 'San Francisco, US', countryCode: 'US', lat: 37.7749, lng: -122.4194 },
  { city: 'Chicago, US', countryCode: 'US', lat: 41.8781, lng: -87.6298 },
  { city: 'Austin, US', countryCode: 'US', lat: 30.2672, lng: -97.7431 },
  { city: 'Seattle, US', countryCode: 'US', lat: 47.6062, lng: -122.3321 },
  { city: 'Boston, US', countryCode: 'US', lat: 42.3601, lng: -71.0589 },
  { city: 'Toronto, CA', countryCode: 'CA', lat: 43.6532, lng: -79.3832 },
  { city: 'London, UK', countryCode: 'UK', lat: 51.5072, lng: -0.1276 },
  { city: 'Frankfurt, DE', countryCode: 'DE', lat: 50.1109, lng: 8.6821 },
  { city: 'Singapore, SG', countryCode: 'SG', lat: 1.3521, lng: 103.8198 },
  { city: 'Lagos, NG', countryCode: 'NG', lat: 6.5244, lng: 3.3792 },
  { city: 'Bucharest, RO', countryCode: 'RO', lat: 44.4268, lng: 26.1025 },
  { city: 'Jakarta, ID', countryCode: 'ID', lat: -6.2088, lng: 106.8456 },
  { city: 'Sao Paulo, BR', countryCode: 'BR', lat: -23.5505, lng: -46.6333 },
];

const FICTIONAL_CUSTOMERS: CustomerProfile[] = [
  { customer_id: 'CUST-1001', full_name: 'Elena Vance', home_city: 'New York, US', country_code: 'US', lat: 40.7128, lng: -74.006, avg_spend: 145, account_tier: 'Private Checking' },
  { customer_id: 'CUST-1002', full_name: 'Marcus Sterling', home_city: 'San Francisco, US', country_code: 'US', lat: 37.7749, lng: -122.4194, avg_spend: 210, account_tier: 'Corporate Platinum' },
  { customer_id: 'CUST-1003', full_name: 'Priya Nair', home_city: 'Chicago, US', country_code: 'US', lat: 41.8781, lng: -87.6298, avg_spend: 95, account_tier: 'Standard Retail' },
  { customer_id: 'CUST-1004', full_name: 'David Morales', home_city: 'Austin, US', country_code: 'US', lat: 30.2672, lng: -97.7431, avg_spend: 120, account_tier: 'Premier Banking' },
  { customer_id: 'CUST-1005', full_name: 'Hannah Lindqvist', home_city: 'Seattle, US', country_code: 'US', lat: 47.6062, lng: -122.3321, avg_spend: 165, account_tier: 'Premier Banking' },
  { customer_id: 'CUST-1006', full_name: 'Samuel Osei', home_city: 'Boston, US', country_code: 'US', lat: 42.3601, lng: -71.0589, avg_spend: 88, account_tier: 'Standard Retail' },
  { customer_id: 'CUST-1007', full_name: 'Claire Beaumont', home_city: 'Toronto, CA', country_code: 'CA', lat: 43.6532, lng: -79.3832, avg_spend: 175, account_tier: 'Wealth Select' },
  { customer_id: 'CUST-1008', full_name: 'Arthur Pendelton', home_city: 'London, UK', country_code: 'UK', lat: 51.5072, lng: -0.1276, avg_spend: 240, account_tier: 'Corporate Platinum' },
  { customer_id: 'CUST-1009', full_name: 'Mei-Ling Zhou', home_city: 'Singapore, SG', country_code: 'SG', lat: 1.3521, lng: 103.8198, avg_spend: 195, account_tier: 'Wealth Select' },
  { customer_id: 'CUST-1010', full_name: 'Lukas Weber', home_city: 'Frankfurt, DE', country_code: 'DE', lat: 50.1109, lng: 8.6821, avg_spend: 155, account_tier: 'Private Checking' },
];

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'fraudguard.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS customers (
    customer_id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    home_city TEXT NOT NULL,
    country_code TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    avg_spend REAL NOT NULL,
    account_tier TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    amount REAL NOT NULL,
    merchant_name TEXT NOT NULL,
    merchant_category TEXT NOT NULL,
    location TEXT NOT NULL,
    country_code TEXT NOT NULL,
    is_foreign INTEGER NOT NULL DEFAULT 0,
    tx_timestamp TEXT NOT NULL,
    tx_frequency_1h INTEGER NOT NULL DEFAULT 1,
    avg_customer_spend REAL NOT NULL,
    spend_deviation_ratio REAL NOT NULL,
    merchant_risk_index REAL NOT NULL,
    distance_km REAL NOT NULL,
    isolation_score REAL NOT NULL,
    avg_path_length REAL NOT NULL,
    risk_score INTEGER NOT NULL,
    risk_level TEXT NOT NULL,
    status TEXT NOT NULL,
    anomaly_reasons TEXT NOT NULL,
    feature_contributions TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS fraud_alerts (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    amount REAL NOT NULL,
    merchant_name TEXT NOT NULL,
    merchant_category TEXT NOT NULL,
    location TEXT NOT NULL,
    tx_timestamp TEXT NOT NULL,
    risk_score INTEGER NOT NULL,
    risk_level TEXT NOT NULL,
    reasons TEXT NOT NULL,
    review_status TEXT NOT NULL DEFAULT 'Pending',
    reviewer_note TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
  );
`);

// Create indexes for fast history filtering
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(tx_timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_tx_customer ON transactions(customer_id);
  CREATE INDEX IF NOT EXISTS idx_tx_risk ON transactions(risk_level);
  CREATE INDEX IF NOT EXISTS idx_alerts_status ON fraud_alerts(review_status);
`);

function seedCustomers(): void {
  const insertCust = db.prepare(`
    INSERT OR IGNORE INTO customers
      (customer_id, full_name, home_city, country_code, lat, lng, avg_spend, account_tier)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertMany = db.transaction((customers: CustomerProfile[]) => {
    for (const c of customers) {
      insertCust.run(
        c.customer_id,
        c.full_name,
        c.home_city,
        c.country_code,
        c.lat,
        c.lng,
        c.avg_spend,
        c.account_tier
      );
    }
  });
  insertMany(FICTIONAL_CUSTOMERS);
}

seedCustomers();

export interface CreateTransactionInput {
  customerId?: string;
  amount: number;
  merchantName: string;
  merchantCategory: string;
  merchantRiskIndex?: number;
  location: string;
  countryCode?: string;
  txFrequency1hOverride?: number;
  txTimestamp?: string;
  reviewStatusSeed?: AlertReviewStatus;
}

let txSequenceCounter = 1000;

function generateId(prefix: string): string {
  txSequenceCounter += 1;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-4)}${txSequenceCounter}${rand}`;
}

export function getAllCustomers(): CustomerProfile[] {
  return db.prepare(`SELECT * FROM customers ORDER BY customer_id ASC`).all() as CustomerProfile[];
}

export function getCustomerById(customerId: string): CustomerProfile | undefined {
  return db
    .prepare(`SELECT * FROM customers WHERE customer_id = ?`)
    .get(customerId) as CustomerProfile | undefined;
}

export function ingestAndScoreTransaction(input: CreateTransactionInput): {
  transaction: TransactionRecord;
  alert: FraudAlertRecord | null;
} {
  const customers = getAllCustomers();
  const customer =
    (input.customerId ? getCustomerById(input.customerId) : undefined) ??
    customers[Math.floor(Math.random() * customers.length)];

  const txTime = input.txTimestamp ? new Date(input.txTimestamp) : new Date();
  const txTimestampIso = Number.isNaN(txTime.getTime())
    ? new Date().toISOString()
    : txTime.toISOString();

  // Compute trailing 1-hour transaction frequency for this customer from SQLite
  const oneHourAgoIso = new Date(new Date(txTimestampIso).getTime() - 3600 * 1000).toISOString();
  const freqRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM transactions WHERE customer_id = ? AND tx_timestamp >= ? AND tx_timestamp <= ?`
    )
    .get(customer.customer_id, oneHourAgoIso, txTimestampIso) as { cnt: number };

  const txFrequency1h = input.txFrequency1hOverride ?? Math.max(1, freqRow.cnt + 1);

  // Resolve location coordinates & distance from customer home
  const matchedGeo = GEO_LOCATIONS.find(
    (g) => g.city.toLowerCase() === input.location.trim().toLowerCase()
  );
  const distanceKm = matchedGeo
    ? haversineDistanceKm(customer.lat, customer.lng, matchedGeo.lat, matchedGeo.lng)
    : input.location.trim().toLowerCase() === customer.home_city.toLowerCase()
      ? 6
      : 3200;

  const countryCode =
    input.countryCode ??
    matchedGeo?.countryCode ??
    (input.location.includes(',') ? input.location.split(',')[1].trim().slice(0, 2).toUpperCase() : 'INTL');

  const isForeign = countryCode !== customer.country_code ? 1 : 0;

  // Lookup merchant risk index if not explicitly supplied
  const knownMerchant = [...NORMAL_MERCHANTS, ...HIGH_RISK_MERCHANTS].find(
    (m) => m.name.toLowerCase() === input.merchantName.trim().toLowerCase()
  );
  const merchantRiskIndex =
    input.merchantRiskIndex ?? knownMerchant?.riskIndex ?? (isForeign ? 0.45 : 0.18);

  // Run authentic Isolation Forest ML inference
  const prediction = isolationForest.predict({
    amount: input.amount,
    txFrequency1h,
    distanceKm,
    avgCustomerSpend: customer.avg_spend,
    merchantRiskIndex,
    merchantCategory: input.merchantCategory,
    location: input.location,
    homeLocation: customer.home_city,
  });

  const txId = generateId('TXN');
  const nowIso = new Date().toISOString();
  const spendDeviationRatio = Number((input.amount / Math.max(customer.avg_spend, 15)).toFixed(2));

  const txRecord: TransactionRecord = {
    id: txId,
    customer_id: customer.customer_id,
    customer_name: customer.full_name,
    amount: Number(input.amount.toFixed(2)),
    merchant_name: input.merchantName.trim(),
    merchant_category: input.merchantCategory.trim(),
    location: input.location.trim(),
    country_code: countryCode,
    is_foreign: isForeign,
    tx_timestamp: txTimestampIso,
    tx_frequency_1h: txFrequency1h,
    avg_customer_spend: customer.avg_spend,
    spend_deviation_ratio: spendDeviationRatio,
    merchant_risk_index: Number(merchantRiskIndex.toFixed(2)),
    distance_km: Math.round(distanceKm),
    isolation_score: prediction.isolationScore,
    avg_path_length: prediction.avgPathLength,
    risk_score: prediction.riskScore,
    risk_level: prediction.riskLevel,
    status: prediction.recommendedStatus,
    anomaly_reasons: prediction.anomalyReasons,
    feature_contributions: prediction.featureContributions,
    created_at: nowIso,
  };

  let createdAlert: FraudAlertRecord | null = null;

  const insertTransactionStmt = db.prepare(`
    INSERT INTO transactions (
      id, customer_id, customer_name, amount, merchant_name, merchant_category,
      location, country_code, is_foreign, tx_timestamp, tx_frequency_1h,
      avg_customer_spend, spend_deviation_ratio, merchant_risk_index, distance_km,
      isolation_score, avg_path_length, risk_score, risk_level, status,
      anomaly_reasons, feature_contributions, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAlertStmt = db.prepare(`
    INSERT INTO fraud_alerts (
      id, transaction_id, customer_id, customer_name, amount, merchant_name,
      merchant_category, location, tx_timestamp, risk_score, risk_level,
      reasons, review_status, reviewer_note, reviewed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const persistTx = db.transaction(() => {
    insertTransactionStmt.run(
      txRecord.id,
      txRecord.customer_id,
      txRecord.customer_name,
      txRecord.amount,
      txRecord.merchant_name,
      txRecord.merchant_category,
      txRecord.location,
      txRecord.country_code,
      txRecord.is_foreign,
      txRecord.tx_timestamp,
      txRecord.tx_frequency_1h,
      txRecord.avg_customer_spend,
      txRecord.spend_deviation_ratio,
      txRecord.merchant_risk_index,
      txRecord.distance_km,
      txRecord.isolation_score,
      txRecord.avg_path_length,
      txRecord.risk_score,
      txRecord.risk_level,
      txRecord.status,
      JSON.stringify(txRecord.anomaly_reasons),
      JSON.stringify(txRecord.feature_contributions),
      txRecord.created_at
    );

    if (txRecord.risk_level !== 'Low Risk') {
      const alertId = generateId('ALT');
      const reviewStatus: AlertReviewStatus = input.reviewStatusSeed ?? 'Pending';
      const reviewedAt = reviewStatus !== 'Pending' ? nowIso : null;
      const reviewerNote =
        reviewStatus !== 'Pending' ? 'Reviewed during historical triage batch.' : '';

      createdAlert = {
        id: alertId,
        transaction_id: txRecord.id,
        customer_id: txRecord.customer_id,
        customer_name: txRecord.customer_name,
        amount: txRecord.amount,
        merchant_name: txRecord.merchant_name,
        merchant_category: txRecord.merchant_category,
        location: txRecord.location,
        tx_timestamp: txRecord.tx_timestamp,
        risk_score: txRecord.risk_score,
        risk_level: txRecord.risk_level,
        reasons: txRecord.anomaly_reasons,
        review_status: reviewStatus,
        reviewer_note: reviewerNote,
        reviewed_at: reviewedAt,
        created_at: nowIso,
      };

      insertAlertStmt.run(
        createdAlert.id,
        createdAlert.transaction_id,
        createdAlert.customer_id,
        createdAlert.customer_name,
        createdAlert.amount,
        createdAlert.merchant_name,
        createdAlert.merchant_category,
        createdAlert.location,
        createdAlert.tx_timestamp,
        createdAlert.risk_score,
        createdAlert.risk_level,
        JSON.stringify(createdAlert.reasons),
        createdAlert.review_status,
        createdAlert.reviewer_note,
        createdAlert.reviewed_at,
        createdAlert.created_at
      );

      if (reviewStatus !== 'Pending') {
        db.prepare(`UPDATE transactions SET status = 'Reviewed' WHERE id = ?`).run(txRecord.id);
        txRecord.status = 'Reviewed';
      }
    }
  });

  persistTx();
  return { transaction: txRecord, alert: createdAlert };
}

export function generateSyntheticTransaction(
  mode: 'auto' | 'normal' | 'suspicious' | 'high_risk' = 'auto'
): { transaction: TransactionRecord; alert: FraudAlertRecord | null } {
  const customers = getAllCustomers();
  const customer = customers[Math.floor(Math.random() * customers.length)];

  let targetMode = mode;
  if (mode === 'auto') {
    const r = Math.random();
    if (r < 0.72) targetMode = 'normal';
    else if (r < 0.89) targetMode = 'suspicious';
    else targetMode = 'high_risk';
  }

  if (targetMode === 'normal') {
    const merchant = NORMAL_MERCHANTS[Math.floor(Math.random() * NORMAL_MERCHANTS.length)];
    const multiplier = 0.35 + Math.random() * 1.25;
    const amount = Math.max(8, Number((customer.avg_spend * multiplier).toFixed(2)));
    return ingestAndScoreTransaction({
      customerId: customer.customer_id,
      amount,
      merchantName: merchant.name,
      merchantCategory: merchant.category,
      merchantRiskIndex: merchant.riskIndex,
      location: customer.home_city,
      countryCode: customer.country_code,
      txFrequency1hOverride: Math.random() < 0.85 ? 1 : 2,
    });
  }

  if (targetMode === 'suspicious') {
    const merchant = NORMAL_MERCHANTS[3 + (Math.floor(Math.random() * 4))]; // Travel / Consumer Tech / Hospitality
    const sameCountryCities = GEO_LOCATIONS.filter(
      (g) => g.countryCode === customer.country_code && g.city !== customer.home_city
    );
    const geo =
      sameCountryCities[Math.floor(Math.random() * sameCountryCities.length)] ??
      GEO_LOCATIONS[0];
    const amount = Number((customer.avg_spend * (3.6 + Math.random() * 1.4)).toFixed(2));
    return ingestAndScoreTransaction({
      customerId: customer.customer_id,
      amount,
      merchantName: merchant.name,
      merchantCategory: merchant.category,
      merchantRiskIndex: Math.max(0.32, merchant.riskIndex),
      location: geo.city,
      countryCode: geo.countryCode,
      txFrequency1hOverride: 2 + Math.floor(Math.random() * 2),
    });
  }

  // high_risk scenario: large spike + high velocity + foreign location + high-risk merchant
  const merchant = HIGH_RISK_MERCHANTS[Math.floor(Math.random() * HIGH_RISK_MERCHANTS.length)];
  const distantCities = GEO_LOCATIONS.filter((g) =>
    ['NG', 'RO', 'ID', 'BR', 'SG'].includes(g.countryCode) && g.countryCode !== customer.country_code
  );
  const geo = distantCities[Math.floor(Math.random() * distantCities.length)] ?? GEO_LOCATIONS[10];
  const amount = Number((customer.avg_spend * (12 + Math.random() * 18)).toFixed(2));

  return ingestAndScoreTransaction({
    customerId: customer.customer_id,
    amount,
    merchantName: merchant.name,
    merchantCategory: merchant.category,
    merchantRiskIndex: merchant.riskIndex,
    location: geo.city,
    countryCode: geo.countryCode,
    txFrequency1hOverride: 5 + Math.floor(Math.random() * 5),
  });
}

export function seedInitialTransactions(forceReset = false): void {
  if (forceReset) {
    db.exec(`DELETE FROM fraud_alerts; DELETE FROM transactions;`);
  }

  const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM transactions`).get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const customers = getAllCustomers();
  const now = Date.now();

  // Seed 40 historical transactions spanning the last 16 hours
  for (let i = 39; i >= 0; i--) {
    const ts = new Date(now - i * 24 * 60 * 1000).toISOString();
    const customer = customers[i % customers.length];

    if (i === 28 || i === 14 || i === 6 || i === 2) {
      // High-risk anomaly
      const merchant = HIGH_RISK_MERCHANTS[i % HIGH_RISK_MERCHANTS.length];
      const geo = GEO_LOCATIONS[10 + (i % 4)];
      ingestAndScoreTransaction({
        customerId: customer.customer_id,
        amount: Number((customer.avg_spend * (14 + (i % 7))).toFixed(2)),
        merchantName: merchant.name,
        merchantCategory: merchant.category,
        merchantRiskIndex: merchant.riskIndex,
        location: geo.city,
        countryCode: geo.countryCode,
        txFrequency1hOverride: 6 + (i % 3),
        txTimestamp: ts,
        reviewStatusSeed: i === 28 ? 'Confirmed Fraud' : 'Pending',
      });
    } else if (i === 33 || i === 21 || i === 11 || i === 4) {
      // Medium-risk suspicious transaction (moderate spend spike + domestic travel)
      const merchant = NORMAL_MERCHANTS[3 + (i % 3)];
      const geo = GEO_LOCATIONS[(i + 1) % 6];
      ingestAndScoreTransaction({
        customerId: customer.customer_id,
        amount: Number((customer.avg_spend * 4.2).toFixed(2)),
        merchantName: merchant.name,
        merchantCategory: merchant.category,
        merchantRiskIndex: 0.34,
        location: geo.city,
        countryCode: geo.countryCode,
        txFrequency1hOverride: 3,
        txTimestamp: ts,
        reviewStatusSeed: i === 33 ? 'Cleared' : 'Pending',
      });
    } else {
      // Normal transaction
      const merchant = NORMAL_MERCHANTS[i % NORMAL_MERCHANTS.length];
      const amount = Number((customer.avg_spend * (0.45 + ((i * 7) % 11) * 0.1)).toFixed(2));
      ingestAndScoreTransaction({
        customerId: customer.customer_id,
        amount,
        merchantName: merchant.name,
        merchantCategory: merchant.category,
        merchantRiskIndex: merchant.riskIndex,
        location: customer.home_city,
        countryCode: customer.country_code,
        txFrequency1hOverride: 1,
        txTimestamp: ts,
      });
    }
  }
}

seedInitialTransactions(false);

function hydrateTransactionRow(row: Record<string, unknown>): TransactionRecord {
  return {
    ...(row as unknown as Omit<TransactionRecord, 'anomaly_reasons' | 'feature_contributions'>),
    anomaly_reasons: JSON.parse(String(row.anomaly_reasons || '[]')) as string[],
    feature_contributions: JSON.parse(
      String(row.feature_contributions || '[]')
    ) as FeatureContribution[],
  };
}

function hydrateAlertRow(row: Record<string, unknown>): FraudAlertRecord {
  return {
    ...(row as unknown as Omit<FraudAlertRecord, 'reasons'>),
    reasons: JSON.parse(String(row.reasons || '[]')) as string[],
  };
}

export function queryTransactions(params: {
  search?: string;
  riskLevel?: string;
  status?: string;
  limit?: number;
}): TransactionRecord[] {
  const conditions: string[] = [];
  const args: unknown[] = [];

  if (params.search && params.search.trim().length > 0) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      `(id LIKE ? OR customer_id LIKE ? OR customer_name LIKE ? OR merchant_name LIKE ? OR location LIKE ?)`
    );
    args.push(q, q, q, q, q);
  }

  if (params.riskLevel && params.riskLevel !== 'All') {
    conditions.push(`risk_level = ?`);
    args.push(params.riskLevel);
  }

  if (params.status && params.status !== 'All') {
    conditions.push(`status = ?`);
    args.push(params.status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(250, Math.max(1, params.limit ?? 100));
  args.push(limit);

  const rows = db
    .prepare(`SELECT * FROM transactions ${whereClause} ORDER BY tx_timestamp DESC LIMIT ?`)
    .all(...args) as Array<Record<string, unknown>>;

  return rows.map(hydrateTransactionRow);
}

export function getTransactionById(id: string): {
  transaction: TransactionRecord | null;
  alert: FraudAlertRecord | null;
} {
  const txRow = db.prepare(`SELECT * FROM transactions WHERE id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;
  if (!txRow) return { transaction: null, alert: null };

  const alertRow = db.prepare(`SELECT * FROM fraud_alerts WHERE transaction_id = ?`).get(id) as
    | Record<string, unknown>
    | undefined;

  return {
    transaction: hydrateTransactionRow(txRow),
    alert: alertRow ? hydrateAlertRow(alertRow) : null,
  };
}

export function queryAlerts(params: {
  reviewStatus?: string;
  riskLevel?: string;
  limit?: number;
}): FraudAlertRecord[] {
  const conditions: string[] = [];
  const args: unknown[] = [];

  if (params.reviewStatus && params.reviewStatus !== 'All') {
    conditions.push(`review_status = ?`);
    args.push(params.reviewStatus);
  }

  if (params.riskLevel && params.riskLevel !== 'All') {
    conditions.push(`risk_level = ?`);
    args.push(params.riskLevel);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(200, Math.max(1, params.limit ?? 100));
  args.push(limit);

  const rows = db
    .prepare(`SELECT * FROM fraud_alerts ${whereClause} ORDER BY tx_timestamp DESC LIMIT ?`)
    .all(...args) as Array<Record<string, unknown>>;

  return rows.map(hydrateAlertRow);
}

export function updateAlertReview(
  alertId: string,
  reviewStatus: AlertReviewStatus,
  reviewerNote = ''
): FraudAlertRecord | null {
  const existing = db.prepare(`SELECT * FROM fraud_alerts WHERE id = ?`).get(alertId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const txStatus: TransactionStatus =
    reviewStatus === 'Cleared'
      ? 'Approved'
      : reviewStatus === 'Confirmed Fraud'
        ? 'Blocked'
        : 'Reviewed';

  const applyReview = db.transaction(() => {
    db.prepare(
      `UPDATE fraud_alerts SET review_status = ?, reviewer_note = ?, reviewed_at = ? WHERE id = ?`
    ).run(reviewStatus, reviewerNote.trim(), nowIso, alertId);

    db.prepare(`UPDATE transactions SET status = ? WHERE id = ?`).run(
      txStatus,
      String(existing.transaction_id)
    );
  });

  applyReview();

  const updated = db.prepare(`SELECT * FROM fraud_alerts WHERE id = ?`).get(alertId) as Record<
    string,
    unknown
  >;
  return hydrateAlertRow(updated);
}

export function getDashboardSnapshot() {
  const summary = db
    .prepare(
      `
      SELECT
        COUNT(*) as totalTransactions,
        SUM(CASE WHEN risk_level = 'Low Risk' THEN 1 ELSE 0 END) as normalTransactions,
        SUM(CASE WHEN risk_level IN ('Medium Risk', 'High Risk') THEN 1 ELSE 0 END) as suspiciousTransactions,
        SUM(CASE WHEN risk_level = 'High Risk' THEN 1 ELSE 0 END) as highRiskTransactions,
        SUM(CASE WHEN risk_level = 'Medium Risk' THEN 1 ELSE 0 END) as mediumRiskTransactions,
        COALESCE(SUM(amount), 0) as totalVolume,
        COALESCE(SUM(CASE WHEN risk_level != 'Low Risk' THEN amount ELSE 0 END), 0) as flaggedVolume,
        COALESCE(AVG(risk_score), 0) as avgRiskScore
      FROM transactions
    `
    )
    .get() as {
    totalTransactions: number;
    normalTransactions: number;
    suspiciousTransactions: number;
    highRiskTransactions: number;
    mediumRiskTransactions: number;
    totalVolume: number;
    flaggedVolume: number;
    avgRiskScore: number;
  };

  const pendingAlertsRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM fraud_alerts WHERE review_status = 'Pending'`)
    .get() as { cnt: number };

  const allTxs = queryTransactions({ limit: 250 });
  const recentTransactions = allTxs.slice(0, 12);

  // Build time-series buckets (ordered oldest -> newest for charts)
  const chronological = [...allTxs].reverse();
  const timeline = chronological.map((tx) => ({
    id: tx.id,
    timestamp: tx.tx_timestamp,
    amount: tx.amount,
    riskScore: tx.risk_score,
    riskLevel: tx.risk_level,
    location: tx.location,
    merchant: tx.merchant_name,
  }));

  // Hourly / interval aggregation for Normal vs Suspicious volume chart
  const bucketMap = new Map<
    string,
    { label: string; normal: number; suspicious: number; volume: number }
  >();
  for (const tx of chronological) {
    const dt = new Date(tx.tx_timestamp);
    const label = `${String(dt.getHours()).padStart(2, '0')}:00`;
    const cur = bucketMap.get(label) ?? { label, normal: 0, suspicious: 0, volume: 0 };
    if (tx.risk_level === 'Low Risk') cur.normal += 1;
    else cur.suspicious += 1;
    cur.volume = Number((cur.volume + tx.amount).toFixed(2));
    bucketMap.set(label, cur);
  }

  // Location aggregation
  const locationMap = new Map<
    string,
    { location: string; total: number; suspicious: number; volume: number; avgRisk: number }
  >();
  for (const tx of allTxs) {
    const cur = locationMap.get(tx.location) ?? {
      location: tx.location,
      total: 0,
      suspicious: 0,
      volume: 0,
      avgRisk: 0,
    };
    cur.total += 1;
    if (tx.risk_level !== 'Low Risk') cur.suspicious += 1;
    cur.volume = Number((cur.volume + tx.amount).toFixed(2));
    cur.avgRisk += tx.risk_score;
    locationMap.set(tx.location, cur);
  }

  const locationStats = Array.from(locationMap.values())
    .map((loc) => ({
      ...loc,
      avgRisk: Math.round(loc.avgRisk / loc.total),
    }))
    .sort((a, b) => b.total - a.total);

  const anomalyRate =
    summary.totalTransactions > 0
      ? Number(((summary.suspiciousTransactions / summary.totalTransactions) * 100).toFixed(1))
      : 0;

  return {
    kpis: {
      totalTransactions: summary.totalTransactions,
      normalTransactions: summary.normalTransactions ?? 0,
      suspiciousTransactions: summary.suspiciousTransactions ?? 0,
      highRiskTransactions: summary.highRiskTransactions ?? 0,
      mediumRiskTransactions: summary.mediumRiskTransactions ?? 0,
      anomalyRate,
      pendingAlerts: pendingAlertsRow.cnt,
      totalVolume: Number(summary.totalVolume.toFixed(2)),
      flaggedVolume: Number(summary.flaggedVolume.toFixed(2)),
      avgRiskScore: Number(summary.avgRiskScore.toFixed(1)),
    },
    modelInfo: {
      algorithm: 'Isolation Forest',
      nEstimators: isolationForest.nEstimators,
      maxSamples: isolationForest.maxSamples,
      trainingSamples: isolationForest.trainingSampleCount,
      features: [
        'log_amount',
        'tx_frequency_1h',
        'distance_km',
        'spend_deviation',
        'merchant_risk_index',
      ],
    },
    recentTransactions,
    timeline,
    hourlyActivity: Array.from(bucketMap.values()),
    locationStats,
  };
}
