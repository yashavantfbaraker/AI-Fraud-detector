import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { DashboardSnapshot } from '../types';

interface SetupDocsViewProps {
  snapshot: DashboardSnapshot | null;
}

export default function SetupDocsView({ snapshot }: SetupDocsViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyBlock = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const nodeSetup = `npm install\nnpm run dev`;
  const pythonSetup = `cd backend\npython -m venv .venv\nsource .venv/bin/activate  # Windows: .venv\\Scripts\\activate\npip install -r requirements.txt\nuvicorn main:app --reload --port 8000`;

  return (
    <div className="space-y-6">
      {/* Live ML Model Specification */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-6">
        <h2 className="text-base font-semibold text-white">Isolation Forest Anomaly Detection Engine</h2>
        <p className="mt-1 text-xs text-slate-400">
          Every transaction submitted via the dashboard or API is scored in real time against customer baselines and persisted to SQLite.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-[#060B16] p-4">
            <div className="text-xs text-slate-400">Algorithm</div>
            <div className="mt-1 font-mono text-sm font-semibold text-white">
              {snapshot?.modelInfo.algorithm ?? 'Isolation Forest'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060B16] p-4">
            <div className="text-xs text-slate-400">Ensemble Trees</div>
            <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
              {snapshot?.modelInfo.nEstimators ?? 128} iTrees
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060B16] p-4">
            <div className="text-xs text-slate-400">Subsample Size</div>
            <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
              {snapshot?.modelInfo.maxSamples ?? 256} / tree
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060B16] p-4">
            <div className="text-xs text-slate-400">Persistence</div>
            <div className="mt-1 font-mono text-sm font-semibold text-emerald-400">
              SQLite (WAL Mode)
            </div>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-800/80 pt-4">
          <h3 className="text-xs font-semibold text-slate-300">Engineered Feature Vector (5 Dimensions)</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-5">
            {[
              { name: 'log_amount', desc: 'ln(1 + USD amount) for heavy-tailed ticket spikes' },
              { name: 'tx_frequency_1h', desc: 'Customer transaction velocity in trailing 60 minutes' },
              { name: 'distance_km', desc: 'Haversine distance from customer home city' },
              { name: 'spend_deviation', desc: 'Ratio of amount to customer baseline average' },
              { name: 'merchant_risk_index', desc: 'Category chargeback and fraud risk weight (0.0–1.0)' },
            ].map((f) => (
              <div key={f.name} className="rounded-lg border border-slate-800/80 bg-[#060B16] p-3">
                <div className="font-mono text-xs font-semibold text-blue-400">{f.name}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* VS Code Run Instructions */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Run Full-Stack App in VS Code</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Single-command React + Express + SQLite + Isolation Forest server on port 3000
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyBlock('node', nodeSetup)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500 whitespace-nowrap shrink-0"
            >
              {copiedKey === 'node' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'node' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-[#060B16] p-4 font-mono text-xs leading-relaxed text-slate-200">
            {nodeSetup}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Run Python FastAPI + Scikit-Learn Backend</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Located in <span className="font-mono text-slate-300">/backend/main.py</span> using Scikit-learn, Pandas & NumPy
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyBlock('python', pythonSetup)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500 whitespace-nowrap shrink-0"
            >
              {copiedKey === 'python' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'python' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-[#060B16] p-4 font-mono text-xs leading-relaxed text-slate-200">
            {pythonSetup}
          </pre>
        </div>
      </section>

      {/* REST API Endpoints Table */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221]">
        <div className="border-b border-slate-800/80 px-6 py-4">
          <h3 className="text-sm font-semibold text-white">Active REST API Endpoints</h3>
        </div>
        <div className="divide-y divide-slate-800/70">
          {[
            { method: 'GET', path: '/api/dashboard', desc: 'Aggregated KPIs, hourly activity, location breakdown, and ML model metadata' },
            { method: 'POST', path: '/api/transactions', desc: 'Validates payload, runs Isolation Forest scoring, persists to SQLite, creates alerts' },
            { method: 'POST', path: '/api/transactions/generate', desc: 'Generates and scores a synthetic transaction (auto, normal, suspicious, or high_risk)' },
            { method: 'GET', path: '/api/transactions', desc: 'Retrieves searchable & filterable transaction history from SQLite' },
            { method: 'GET', path: '/api/alerts', desc: 'Retrieves flagged Medium/High Risk alerts with anomaly explanations' },
            { method: 'PATCH', path: '/api/alerts/:id/review', desc: 'Updates alert review status (Reviewed, Confirmed Fraud, Cleared) and notes' },
          ].map((ep) => (
            <div key={ep.path + ep.method} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs">
              <div className="flex items-center gap-3 font-mono">
                <span className="w-12 font-semibold text-blue-400">{ep.method}</span>
                <span className="text-slate-100">{ep.path}</span>
              </div>
              <span className="text-slate-400">{ep.desc}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
