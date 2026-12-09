import { useState } from 'react';
import { X, CheckCircle2, ShieldAlert, AlertTriangle } from 'lucide-react';
import type { AlertReviewStatus, FraudAlertRecord, TransactionRecord } from '../types';
import {
  formatCurrency,
  formatTimestamp,
  reviewStatusTextColor,
  riskBarColor,
  riskTextColor,
  statusTextColor,
} from '../utils/format';

interface TransactionDetailDrawerProps {
  transaction: TransactionRecord | null;
  alert: FraudAlertRecord | null;
  onClose: () => void;
  onReviewAlert: (
    alertId: string,
    status: AlertReviewStatus,
    note: string
  ) => Promise<void>;
}

export default function TransactionDetailDrawer({
  transaction,
  alert,
  onClose,
  onReviewAlert,
}: TransactionDetailDrawerProps) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!transaction) return null;

  const handleReview = async (status: AlertReviewStatus) => {
    if (!alert) return;
    setSubmitting(true);
    try {
      await onReviewAlert(alert.id, status, note);
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-drawer-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-800 bg-[#0B1221] text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="tx-drawer-title"
              className="font-mono text-base font-semibold tracking-tight text-white tabular-nums"
            >
              {transaction.id}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              <span>{transaction.customer_id}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{transaction.customer_name}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatTimestamp(transaction.tx_timestamp)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 transition-colors hover:border-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-blue-500"
            aria-label="Close transaction detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Primary Summary Grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-slate-800/80 pb-5 sm:grid-cols-3">
            <div>
              <div className="text-xs text-slate-400">Amount</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {formatCurrency(transaction.amount)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Risk Score</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className={`font-mono text-lg font-semibold tabular-nums ${riskTextColor(transaction.risk_level)}`}>
                  {transaction.risk_score} / 100
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Classification & Status</div>
              <div className="mt-1 text-sm font-medium">
                <span className={riskTextColor(transaction.risk_level)}>{transaction.risk_level}</span>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">/</span>
                <span className={statusTextColor(transaction.status)}>{transaction.status}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Merchant</div>
              <div className="mt-1 text-sm font-medium text-slate-100">{transaction.merchant_name}</div>
              <div className="text-xs text-slate-400">{transaction.merchant_category}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Location</div>
              <div className="mt-1 text-sm font-medium text-slate-100">{transaction.location}</div>
              <div className="font-mono text-xs text-slate-400 tabular-nums">
                {transaction.distance_km.toLocaleString()} km from home
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Isolation Forest Score</div>
              <div className="mt-1 font-mono text-sm font-medium text-slate-100 tabular-nums">
                s(x) = {transaction.isolation_score.toFixed(4)}
              </div>
              <div className="font-mono text-xs text-slate-400 tabular-nums">
                Avg tree depth: {transaction.avg_path_length.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Anomaly Explanations */}
          <div>
            <h3 className="text-sm font-semibold text-white">Detection Explanation</h3>
            {transaction.anomaly_reasons.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {transaction.anomaly_reasons.map((reason, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0F182B] p-3 text-sm text-slate-200"
                  >
                    {transaction.risk_level === 'High Risk' ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    )}
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0F182B] p-3 text-sm text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Transaction falls within expected customer spend, velocity, and geographic baselines.
                </span>
              </div>
            )}
          </div>

          {/* Feature Attribution Breakdown */}
          <div>
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-white">Isolation Forest Feature Signals</h3>
              <span className="text-xs text-slate-400">Relative anomaly contribution</span>
            </div>
            <div className="mt-3 divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0F182B]">
              {transaction.feature_contributions.map((feat) => (
                <div key={feat.feature} className="px-4 py-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{feat.label}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      Observed {feat.observed} · Baseline {feat.baseline}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-300 ${riskBarColor(feat.impact)}`}
                        style={{ width: `${feat.impact}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-xs text-slate-300 tabular-nums">
                      {feat.impact}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Linked Alert Review Workflow */}
          {alert && (
            <div className="border-t border-slate-800 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Alert Triage ({alert.id})</h3>
                <span className={`text-xs font-medium ${reviewStatusTextColor(alert.review_status)}`}>
                  {alert.review_status}
                </span>
              </div>
              {alert.reviewer_note && (
                <p className="mt-2 text-xs text-slate-400">
                  Last note: <span className="text-slate-300">{alert.reviewer_note}</span>
                </p>
              )}
              <div className="mt-3">
                <label htmlFor="drawer-reviewer-note" className="block text-xs text-slate-400">
                  Analyst Review Note
                </label>
                <input
                  id="drawer-reviewer-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional investigation note (e.g., customer verified by phone)"
                  maxLength={280}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleReview('Reviewed')}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Mark Reviewed
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleReview('Confirmed Fraud')}
                  className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Confirm Fraud
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleReview('Cleared')}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Clear as Legitimate
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
