import { useState, type FormEvent } from 'react';
import { Play, Plus, Pause, RotateCcw } from 'lucide-react';
import type { CatalogResponse, TransactionRecord } from '../types';
import {
  formatCurrency,
  formatTimestamp,
  riskBarColor,
  riskTextColor,
  statusTextColor,
} from '../utils/format';

interface MonitoringViewProps {
  transactions: TransactionRecord[];
  catalog: CatalogResponse | null;
  demoRunning: boolean;
  isGenerating: boolean;
  onGenerateTransaction: (mode: 'auto' | 'normal' | 'suspicious' | 'high_risk') => Promise<void>;
  onSubmitCustomTransaction: (payload: {
    customerId: string;
    amount: number;
    merchantName: string;
    merchantCategory: string;
    merchantRiskIndex: number;
    location: string;
    txFrequency1h: number;
  }) => Promise<void>;
  onToggleDemo: () => void;
  onResetDemo: () => Promise<void>;
  onSelectTransaction: (tx: TransactionRecord) => void;
}

export default function MonitoringView({
  transactions,
  catalog,
  demoRunning,
  isGenerating,
  onGenerateTransaction,
  onSubmitCustomTransaction,
  onToggleDemo,
  onResetDemo,
  onSelectTransaction,
}: MonitoringViewProps) {
  const [customerId, setCustomerId] = useState('CUST-1001');
  const [amount, setAmount] = useState('185.00');
  const [merchantName, setMerchantName] = useState('Whole Foods Market');
  const [merchantCategory, setMerchantCategory] = useState('Groceries');
  const [merchantRiskIndex, setMerchantRiskIndex] = useState('0.08');
  const [location, setLocation] = useState('New York, US');
  const [txFrequency1h, setTxFrequency1h] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allMerchants = [
    ...(catalog?.normalMerchants ?? []),
    ...(catalog?.highRiskMerchants ?? []),
  ];

  const handleMerchantPreset = (name: string) => {
    setMerchantName(name);
    const match = allMerchants.find((m) => m.name === name);
    if (match) {
      setMerchantCategory(match.category);
      setMerchantRiskIndex(match.riskIndex.toFixed(2));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const numAmount = Number(amount);
    const numFreq = Number(txFrequency1h);
    const numRisk = Number(merchantRiskIndex);

    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 250000) {
      setFormError('Enter a valid amount between $0.01 and $250,000.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitCustomTransaction({
        customerId,
        amount: numAmount,
        merchantName,
        merchantCategory,
        merchantRiskIndex: Number.isFinite(numRisk) ? Math.min(1, Math.max(0, numRisk)) : 0.15,
        location,
        txFrequency1h: Number.isFinite(numFreq) ? Math.min(50, Math.max(1, numFreq)) : 1,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to score transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Strip & Demo Simulator */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Real-Time Ingestion & Demo Simulator</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Generate synthetic transactions or stream live events directly into the Isolation Forest model
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void onGenerateTransaction('auto')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Generate Transaction</span>
            </button>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void onGenerateTransaction('normal')}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/60 hover:text-emerald-300 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Simulate Normal
            </button>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void onGenerateTransaction('suspicious')}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Simulate Suspicious
            </button>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void onGenerateTransaction('high_risk')}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-red-500/60 hover:text-red-300 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Simulate High-Risk Attack
            </button>
            <button
              type="button"
              onClick={onToggleDemo}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                demoRunning
                  ? 'border-blue-500/50 bg-blue-500/15 text-blue-300 hover:bg-blue-500/25'
                  : 'border-slate-700 text-slate-200 hover:border-slate-600 hover:text-white'
              }`}
            >
              {demoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{demoRunning ? 'Stop Demo Stream' : 'Start Demo Stream'}</span>
            </button>
            <button
              type="button"
              onClick={() => void onResetDemo()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Dataset</span>
            </button>
          </div>
        </div>
      </section>

      {/* Manual Custom Transaction Scoring Form */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Submit Fictional Test Transaction</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Test how amount, velocity, location distance, and merchant risk affect the ML Risk Score
            </p>
          </div>
          <span className="text-xs text-slate-400">Fictional accounts only · No card numbers</span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="tx-customer" className="block text-xs text-slate-400">
              Customer Profile
            </label>
            <select
              id="tx-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              {(catalog?.customers ?? []).map((c) => (
                <option key={c.customer_id} value={c.customer_id}>
                  {c.customer_id} · {c.full_name} ({c.home_city})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-amount" className="block text-xs text-slate-400">
              Amount (USD)
            </label>
            <input
              id="tx-amount"
              type="number"
              step="0.01"
              min="0.01"
              max="250000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 font-mono text-xs text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label htmlFor="tx-merchant" className="block text-xs text-slate-400">
              Merchant Preset
            </label>
            <select
              id="tx-merchant"
              value={merchantName}
              onChange={(e) => handleMerchantPreset(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              {allMerchants.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name} (Risk {m.riskIndex.toFixed(2)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-location" className="block text-xs text-slate-400">
              Location
            </label>
            <select
              id="tx-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              {(catalog?.locations ?? []).map((loc) => (
                <option key={loc.city} value={loc.city}>
                  {loc.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-freq" className="block text-xs text-slate-400">
              1h Velocity (tx/hr)
            </label>
            <input
              id="tx-freq"
              type="number"
              min="1"
              max="50"
              value={txFrequency1h}
              onChange={(e) => setTxFrequency1h(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 font-mono text-xs text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Scoring...' : 'Analyze Transaction'}
            </button>
          </div>
        </form>

        {formError && (
          <p className="mt-3 text-xs text-red-400" role="alert">
            {formError}
          </p>
        )}
      </section>

      {/* Live Transaction Stream Table */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221]">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Live Scored Transaction Stream</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Showing latest {transactions.slice(0, 25).length} transactions scored by Isolation Forest
            </p>
          </div>
          {demoRunning && (
            <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
              <span className="h-2 w-2 rounded-full bg-blue-400 animate-pulse" />
              <span>Streaming active</span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="px-5 py-3">Transaction ID</th>
                <th className="px-4 py-3">Customer ID</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Merchant</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Transaction Time</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Risk Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {transactions.slice(0, 25).map((tx) => (
                <tr
                  key={tx.id}
                  onClick={() => onSelectTransaction(tx)}
                  className="cursor-pointer transition-colors hover:bg-slate-800/40"
                >
                  <td className="px-5 py-3 font-mono text-xs font-medium text-slate-200 tabular-nums whitespace-nowrap">
                    {tx.id}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-mono text-xs text-slate-200 tabular-nums">
                      {tx.customer_id}
                    </span>
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                    <span className="text-xs text-slate-400">{tx.customer_name}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums whitespace-nowrap">
                    {formatCurrency(tx.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-medium text-slate-200">{tx.merchant_name}</div>
                    <div className="text-[11px] text-slate-400">{tx.merchant_category}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
                    {tx.location}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                    {formatTimestamp(tx.tx_timestamp)}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                    <span className={statusTextColor(tx.status)}>{tx.status}</span>
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                    <span className={riskTextColor(tx.risk_level)}>{tx.risk_level}</span>
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
