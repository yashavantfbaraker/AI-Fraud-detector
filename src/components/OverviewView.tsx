import { ArrowUpRight, ShieldAlert } from 'lucide-react';
import type { DashboardSnapshot, TransactionRecord } from '../types';
import {
  formatCurrency,
  formatShortTime,
  riskBarColor,
  riskTextColor,
  statusTextColor,
} from '../utils/format';
import PlotlyChart from './PlotlyChart';

interface OverviewViewProps {
  snapshot: DashboardSnapshot | null;
  loading: boolean;
  onSelectTransaction: (tx: TransactionRecord) => void;
  onNavigate: (tab: 'monitoring' | 'alerts' | 'analytics' | 'history') => void;
}

export default function OverviewView({
  snapshot,
  loading,
  onSelectTransaction,
  onNavigate,
}: OverviewViewProps) {
  if (loading && !snapshot) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-slate-800/80 bg-[#0B1221]"
            />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-slate-800/80 bg-[#0B1221]" />
      </div>
    );
  }

  if (!snapshot) return null;

  const { kpis, timeline, recentTransactions, modelInfo } = snapshot;

  const timestamps = timeline.map((t) => new Date(t.timestamp).toISOString());
  const riskScores = timeline.map((t) => t.riskScore);
  const amounts = timeline.map((t) => t.amount);
  const pointColors = timeline.map((t) =>
    t.riskLevel === 'High Risk' ? '#ef4444' : t.riskLevel === 'Medium Risk' ? '#f59e0b' : '#3b82f6'
  );
  const hoverTexts = timeline.map(
    (t) =>
      `${t.id}<br>${t.merchant} · ${t.location}<br>Amount: ${formatCurrency(
        t.amount
      )}<br>Risk Score: ${t.riskScore} (${t.riskLevel})`
  );

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <section aria-label="Key fraud detection metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
            <div className="text-xs font-medium text-slate-400">Total Processed</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {kpis.totalTransactions.toLocaleString()}
            </div>
            <div className="mt-1.5 font-mono text-xs text-slate-400 tabular-nums">
              {formatCurrency(kpis.totalVolume)} volume
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
            <div className="text-xs font-medium text-slate-400">Normal Transactions</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
              {kpis.normalTransactions.toLocaleString()}
            </div>
            <div className="mt-1.5 text-xs text-slate-400">Low Risk · Cleared</div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
            <div className="text-xs font-medium text-slate-400">Suspicious Flagged</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
              {kpis.suspiciousTransactions.toLocaleString()}
            </div>
            <div className="mt-1.5 font-mono text-xs text-slate-400 tabular-nums">
              {formatCurrency(kpis.flaggedVolume)} exposed
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
            <div className="text-xs font-medium text-slate-400">High-Risk Blocked</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-red-400 tabular-nums">
              {kpis.highRiskTransactions.toLocaleString()}
            </div>
            <div className="mt-1.5 font-mono text-xs text-slate-400 tabular-nums">
              {kpis.pendingAlerts} pending review
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
            <div className="text-xs font-medium text-slate-400">Overall Anomaly Rate</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
              {kpis.anomalyRate.toFixed(1)}%
            </div>
            <div className="mt-1.5 font-mono text-xs text-slate-400 tabular-nums">
              Avg risk {kpis.avgRiskScore} / 100
            </div>
          </div>
        </div>
      </section>

      {/* Main Chart + Detection Breakdown Split */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Live Transaction Risk Activity</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Real-time Isolation Forest risk scores across recent ingested transactions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 transition-colors hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              <span>Full Analytics</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3">
            <PlotlyChart
              height={285}
              data={[
                {
                  type: 'scatter',
                  mode: 'lines+markers',
                  name: 'Risk Score',
                  x: timestamps,
                  y: riskScores,
                  text: hoverTexts,
                  hovertemplate: '%{text}<extra></extra>',
                  line: { color: '#3b82f6', width: 2 },
                  marker: { color: pointColors, size: 7, line: { color: '#060b16', width: 1 } },
                  fill: 'tozeroy',
                  fillcolor: 'rgba(37, 99, 235, 0.08)',
                },
                {
                  type: 'bar',
                  name: 'Amount ($)',
                  x: timestamps,
                  y: amounts,
                  yaxis: 'y2',
                  opacity: 0.2,
                  marker: { color: '#64748b' },
                  hovertemplate: 'Amount: $%{y:,.2f}<extra></extra>',
                },
              ]}
              layout={{
                showlegend: true,
                legend: {
                  orientation: 'h',
                  y: 1.12,
                  x: 0,
                  font: { size: 11, color: '#94a3b8' },
                },
                yaxis: {
                  title: { text: 'Risk Score', font: { size: 11, color: '#94a3b8' } },
                  range: [0, 105],
                },
                yaxis2: {
                  title: { text: 'Amount ($)', font: { size: 11, color: '#64748b' } },
                  overlaying: 'y',
                  side: 'right',
                  showgrid: false,
                  tickfont: { size: 10, color: '#64748b' },
                },
                shapes: [
                  {
                    type: 'line',
                    xref: 'paper',
                    x0: 0,
                    x1: 1,
                    y0: 70,
                    y1: 70,
                    line: { color: 'rgba(239, 68, 68, 0.45)', width: 1, dash: 'dot' },
                  },
                  {
                    type: 'line',
                    xref: 'paper',
                    x0: 0,
                    x1: 1,
                    y0: 40,
                    y1: 40,
                    line: { color: 'rgba(245, 158, 11, 0.35)', width: 1, dash: 'dot' },
                  },
                ],
              }}
            />
          </div>
        </div>

        {/* Fraud Detection Statistics Panel */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
          <div>
            <h2 className="text-base font-semibold text-white">Fraud Detection Statistics</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {modelInfo.algorithm} · {modelInfo.nEstimators} trees · {modelInfo.features.length} features
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Low Risk (0–39)</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {kpis.normalTransactions} tx
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{
                      width: `${
                        kpis.totalTransactions > 0
                          ? (kpis.normalTransactions / kpis.totalTransactions) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Medium Risk (40–69)</span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {kpis.mediumRiskTransactions} tx
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{
                      width: `${
                        kpis.totalTransactions > 0
                          ? (kpis.mediumRiskTransactions / kpis.totalTransactions) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">High Risk (70–100)</span>
                  <span className="font-mono text-red-400 tabular-nums">
                    {kpis.highRiskTransactions} tx
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-red-500 transition-all duration-300"
                    style={{
                      width: `${
                        kpis.totalTransactions > 0
                          ? (kpis.highRiskTransactions / kpis.totalTransactions) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-800/80 pt-4">
              <div className="text-xs font-medium text-slate-300">Active ML Features</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Transaction Amount · 1h Velocity · Geo Distance · Spend Deviation · Merchant Risk Index
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <span>{kpis.pendingAlerts} unreviewed alerts</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-blue-500 hover:text-white whitespace-nowrap shrink-0"
            >
              Review Queue
            </button>
          </div>
        </div>
      </section>

      {/* Recent Transaction History Table */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Recent Transaction History</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Select any transaction row to inspect Isolation Forest path scores and trigger signals
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 transition-colors hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            <span>View Full History</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="px-5 py-3">Transaction ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Merchant</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Risk Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {recentTransactions.map((tx) => (
                <tr
                  key={tx.id}
                  onClick={() => onSelectTransaction(tx)}
                  className="cursor-pointer transition-colors hover:bg-slate-800/40"
                >
                  <td className="px-5 py-3 font-mono text-xs font-medium text-slate-200 tabular-nums whitespace-nowrap">
                    {tx.id}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="text-xs font-medium text-slate-200">{tx.customer_name}</div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {tx.customer_id}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-medium text-slate-200">{tx.merchant_name}</div>
                    <div className="text-[11px] text-slate-400">{tx.merchant_category}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
                    {tx.location}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-medium text-white tabular-nums whitespace-nowrap">
                    {formatCurrency(tx.amount)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full ${riskBarColor(tx.risk_score)}`}
                          style={{ width: `${tx.risk_score}%` }}
                        />
                      </div>
                      <span
                        className={`w-7 text-right font-mono text-xs font-semibold tabular-nums ${riskTextColor(
                          tx.risk_level
                        )}`}
                      >
                        {tx.risk_score}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                    <span className={statusTextColor(tx.status)}>{tx.status}</span>
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                    <span className={riskTextColor(tx.risk_level)}>{tx.risk_level}</span>
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                    {formatShortTime(tx.tx_timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
