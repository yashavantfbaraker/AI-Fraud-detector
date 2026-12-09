import { useState } from 'react';
import { CheckCircle2, ShieldAlert, AlertTriangle } from 'lucide-react';
import type { AlertReviewStatus, FraudAlertRecord } from '../types';
import {
  formatCurrency,
  formatTimestamp,
  reviewStatusTextColor,
  riskTextColor,
} from '../utils/format';

interface AlertsViewProps {
  alerts: FraudAlertRecord[];
  onReviewAlert: (
    alertId: string,
    reviewStatus: AlertReviewStatus,
    note: string
  ) => Promise<void>;
  onInspectTransactionId: (transactionId: string) => void;
}

export default function AlertsView({
  alerts,
  onReviewAlert,
  onInspectTransactionId,
}: AlertsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | AlertReviewStatus>('All');
  const [riskFilter, setRiskFilter] = useState<'All' | 'High Risk' | 'Medium Risk'>('All');
  const [notesByAlert, setNotesByAlert] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = alerts.filter((a) => {
    if (statusFilter !== 'All' && a.review_status !== statusFilter) return false;
    if (riskFilter !== 'All' && a.risk_level !== riskFilter) return false;
    return true;
  });

  const pendingCount = alerts.filter((a) => a.review_status === 'Pending').length;

  const handleAction = async (alertId: string, status: AlertReviewStatus) => {
    setBusyId(alertId);
    try {
      await onReviewAlert(alertId, status, notesByAlert[alertId] ?? '');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#0B1221] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-white">Fraud Alert Triage</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            <span className="font-mono text-amber-400 tabular-nums">{pendingCount}</span> pending review
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{alerts.length}</span> total flagged events
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Review Status Segmented Filter */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#060B16] p-1">
            {(['All', 'Pending', 'Reviewed', 'Confirmed Fraud', 'Cleared'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Risk Tier Filter */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#060B16] p-1">
            {(['All', 'High Risk', 'Medium Risk'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setRiskFilter(tier)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  riskFilter === tier
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Alert List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-12 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
          <h3 className="mt-3 text-sm font-semibold text-white">No alerts match the current filter</h3>
          <p className="mt-1 text-xs text-slate-400">
            Adjust the status or risk filters above, or simulate a suspicious transaction in Live Monitoring.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-[#0B1221]">
          {filtered.map((alert) => {
            const isBusy = busyId === alert.id;
            return (
              <article key={alert.id} className="p-5 transition-colors hover:bg-slate-900/30">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      {alert.risk_level === 'High Risk' ? (
                        <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                      )}
                      <span className={`font-semibold ${riskTextColor(alert.risk_level)}`}>
                        {alert.risk_level}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        Score {alert.risk_score} / 100
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{alert.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTimestamp(alert.tx_timestamp)}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h3 className="text-base font-semibold text-white">
                        {alert.merchant_name} —{' '}
                        <span className="font-mono tabular-nums">{formatCurrency(alert.amount)}</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => onInspectTransactionId(alert.transaction_id)}
                        className="font-mono text-xs text-blue-400 hover:underline tabular-nums"
                      >
                        {alert.transaction_id}
                      </button>
                    </div>

                    <p className="mt-1 text-xs text-slate-400">
                      <span>{alert.customer_name}</span>
                      <span className="mx-1.5 font-mono">({alert.customer_id})</span>
                      <span aria-hidden="true">·</span>
                      <span className="mx-1.5">{alert.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="ml-1.5">{alert.merchant_category}</span>
                    </p>

                    {/* Flagged Reasons */}
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
                      {alert.reasons.map((reason, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Right Review Controls */}
                  <div className="flex w-full flex-col gap-2.5 sm:w-80">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Review Status</span>
                      <span className={`font-semibold ${reviewStatusTextColor(alert.review_status)}`}>
                        {alert.review_status}
                      </span>
                    </div>

                    {alert.reviewer_note && (
                      <p className="text-xs text-slate-400">
                        Note: <span className="text-slate-300">{alert.reviewer_note}</span>
                      </p>
                    )}

                    <input
                      type="text"
                      value={notesByAlert[alert.id] ?? ''}
                      onChange={(e) =>
                        setNotesByAlert((prev) => ({ ...prev, [alert.id]: e.target.value }))
                      }
                      placeholder="Add analyst note..."
                      maxLength={280}
                      className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(alert.id, 'Reviewed')}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Mark Reviewed
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(alert.id, 'Confirmed Fraud')}
                        className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Confirm Fraud
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(alert.id, 'Cleared')}
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
