import type { DashboardSnapshot, TransactionRecord } from '../types';
import { formatCurrency } from '../utils/format';
import PlotlyChart from './PlotlyChart';

interface AnalyticsViewProps {
  snapshot: DashboardSnapshot | null;
  transactions: TransactionRecord[];
}

export default function AnalyticsView({ snapshot, transactions }: AnalyticsViewProps) {
  if (!snapshot) return null;

  const { timeline, hourlyActivity, locationStats } = snapshot;

  // 1. Transactions over time
  const timeX = timeline.map((t) => new Date(t.timestamp).toISOString());
  const timeRiskY = timeline.map((t) => t.riskScore);
  const timeColors = timeline.map((t) =>
    t.riskLevel === 'High Risk' ? '#ef4444' : t.riskLevel === 'Medium Risk' ? '#f59e0b' : '#3b82f6'
  );

  // 2. Normal vs Suspicious by time bucket
  const hourLabels = hourlyActivity.map((h) => h.label);
  const normalCounts = hourlyActivity.map((h) => h.normal);
  const suspiciousCounts = hourlyActivity.map((h) => h.suspicious);

  // 3. Risk distribution buckets
  const riskBuckets = ['0–19', '20–39', '40–59', '60–79', '80–100'];
  const bucketCounts = [0, 0, 0, 0, 0];
  for (const tx of transactions) {
    const idx = Math.min(4, Math.floor(tx.risk_score / 20));
    bucketCounts[idx] += 1;
  }

  // 4. Amount vs Risk scatter split by Risk Level
  const lowTxs = transactions.filter((t) => t.risk_level === 'Low Risk');
  const medTxs = transactions.filter((t) => t.risk_level === 'Medium Risk');
  const highTxs = transactions.filter((t) => t.risk_level === 'High Risk');

  // 5. Location-based activity (top 10 locations)
  const topLocations = locationStats.slice(0, 10).reverse();

  return (
    <div className="space-y-6">
      {/* Row 1: Transactions Over Time + Normal vs Suspicious */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-white">Transactions & Risk Over Time</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Chronological Isolation Forest risk score trajectory across recent volume
          </p>
          <div className="mt-3">
            <PlotlyChart
              height={290}
              data={[
                {
                  type: 'scatter',
                  mode: 'lines+markers',
                  name: 'Risk Score',
                  x: timeX,
                  y: timeRiskY,
                  line: { color: '#2563eb', width: 2 },
                  marker: { color: timeColors, size: 7 },
                  hovertemplate: 'Risk Score: %{y}<br>Time: %{x}<extra></extra>',
                },
              ]}
              layout={{
                yaxis: { range: [0, 105], title: { text: 'Risk Score', font: { size: 11 } } },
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
                ],
              }}
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-white">Normal vs. Suspicious Activity</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Hourly comparison of cleared transactions against flagged anomalies
          </p>
          <div className="mt-3">
            <PlotlyChart
              height={290}
              data={[
                {
                  type: 'bar',
                  name: 'Normal (Low Risk)',
                  x: hourLabels,
                  y: normalCounts,
                  marker: { color: '#10b981' },
                },
                {
                  type: 'bar',
                  name: 'Suspicious / High Risk',
                  x: hourLabels,
                  y: suspiciousCounts,
                  marker: { color: '#ef4444' },
                },
              ]}
              layout={{
                barmode: 'stack',
                showlegend: true,
                legend: { orientation: 'h', y: 1.14, x: 0, font: { size: 11, color: '#94a3b8' } },
                yaxis: { title: { text: 'Transactions', font: { size: 11 } } },
              }}
            />
          </div>
        </section>
      </div>

      {/* Row 2: Risk Distribution + Transaction Amount Patterns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-white">Risk Score Distribution</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Frequency distribution across 20-point Isolation Forest risk tiers
          </p>
          <div className="mt-3">
            <PlotlyChart
              height={290}
              data={[
                {
                  type: 'bar',
                  x: riskBuckets,
                  y: bucketCounts,
                  marker: {
                    color: ['#10b981', '#3b82f6', '#f59e0b', '#f97316', '#ef4444'],
                  },
                  hovertemplate: 'Range %{x}: %{y} transactions<extra></extra>',
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Risk Score Band', font: { size: 11 } } },
                yaxis: { title: { text: 'Count', font: { size: 11 } } },
              }}
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-white">Transaction Amount Patterns</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Correlation between transaction value (USD) and assigned ML risk score
          </p>
          <div className="mt-3">
            <PlotlyChart
              height={290}
              data={[
                {
                  type: 'scatter',
                  mode: 'markers',
                  name: 'Low Risk',
                  x: lowTxs.map((t) => t.amount),
                  y: lowTxs.map((t) => t.risk_score),
                  text: lowTxs.map((t) => `${t.id} · ${t.merchant_name} (${formatCurrency(t.amount)})`),
                  hovertemplate: '%{text}<br>Risk: %{y}<extra></extra>',
                  marker: { color: '#10b981', size: 8, opacity: 0.85 },
                },
                {
                  type: 'scatter',
                  mode: 'markers',
                  name: 'Medium Risk',
                  x: medTxs.map((t) => t.amount),
                  y: medTxs.map((t) => t.risk_score),
                  text: medTxs.map((t) => `${t.id} · ${t.merchant_name} (${formatCurrency(t.amount)})`),
                  hovertemplate: '%{text}<br>Risk: %{y}<extra></extra>',
                  marker: { color: '#f59e0b', size: 9, opacity: 0.9 },
                },
                {
                  type: 'scatter',
                  mode: 'markers',
                  name: 'High Risk',
                  x: highTxs.map((t) => t.amount),
                  y: highTxs.map((t) => t.risk_score),
                  text: highTxs.map((t) => `${t.id} · ${t.merchant_name} (${formatCurrency(t.amount)})`),
                  hovertemplate: '%{text}<br>Risk: %{y}<extra></extra>',
                  marker: { color: '#ef4444', size: 10, symbol: 'diamond' },
                },
              ]}
              layout={{
                showlegend: true,
                legend: { orientation: 'h', y: 1.14, x: 0, font: { size: 11, color: '#94a3b8' } },
                xaxis: { title: { text: 'Amount (USD)', font: { size: 11 } } },
                yaxis: { range: [0, 105], title: { text: 'Risk Score', font: { size: 11 } } },
              }}
            />
          </div>
        </section>
      </div>

      {/* Row 3: Location-Based Activity */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Location-Based Transaction Activity</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Volume of normal vs. anomalous transactions grouped by merchant city
            </p>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {locationStats.length} active regions
          </span>
        </div>

        <div className="mt-3">
          <PlotlyChart
            height={320}
            data={[
              {
                type: 'bar',
                orientation: 'h',
                name: 'Normal',
                y: topLocations.map((l) => l.location),
                x: topLocations.map((l) => l.total - l.suspicious),
                marker: { color: '#2563eb' },
              },
              {
                type: 'bar',
                orientation: 'h',
                name: 'Suspicious / High Risk',
                y: topLocations.map((l) => l.location),
                x: topLocations.map((l) => l.suspicious),
                marker: { color: '#ef4444' },
              },
            ]}
            layout={{
              barmode: 'stack',
              margin: { t: 24, r: 24, b: 36, l: 120 },
              showlegend: true,
              legend: { orientation: 'h', y: 1.12, x: 0, font: { size: 11, color: '#94a3b8' } },
              xaxis: { title: { text: 'Transactions', font: { size: 11 } } },
            }}
          />
        </div>
      </section>
    </div>
  );
}
