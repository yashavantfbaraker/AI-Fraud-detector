import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { RiskLevel, TransactionRecord, TransactionStatus } from '../types';
import {
  formatCurrency,
  formatTimestamp,
  riskBarColor,
  riskTextColor,
  statusTextColor,
} from '../utils/format';

interface HistoryViewProps {
  transactions: TransactionRecord[];
  onSelectTransaction: (tx: TransactionRecord) => void;
}

export default function HistoryView({ transactions, onSelectTransaction }: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TransactionStatus>('All');

  const query = search.trim().toLowerCase();
  const filtered = transactions.filter((tx) => {
    if (riskFilter !== 'All' && tx.risk_level !== riskFilter) return false;
    if (statusFilter !== 'All' && tx.status !== statusFilter) return false;
    if (!query) return true;
    return (
      tx.id.toLowerCase().includes(query) ||
      tx.customer_id.toLowerCase().includes(query) ||
      tx.customer_name.toLowerCase().includes(query) ||
      tx.merchant_name.toLowerCase().includes(query) ||
      tx.location.toLowerCase().includes(query)
    );
  });

  const handleExportCsv = () => {
    const header = [
      'Transaction ID',
      'Customer ID',
      'Customer Name',
      'Amount (USD)',
      'Merchant',
      'Category',
      'Location',
      'Timestamp',
      'Risk Score',
      'Risk Level',
      'Status',
    ];
    const rows = filtered.map((t) => [
      t.id,
      t.customer_id,
      t.customer_name,
      t.amount.toFixed(2),
      t.merchant_name,
      t.merchant_category,
      t.location,
      t.tx_timestamp,
      String(t.risk_score),
      t.risk_level,
      t.status,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fraudguard-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, customer, merchant, or city..."
              aria-label="Search transactions"
              className="w-full rounded-lg border border-slate-800 bg-[#060B16] py-2 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Risk Level Filter */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#060B16] p-1">
              {(['All', 'Low Risk', 'Medium Risk', 'High Risk'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setRiskFilter(level)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    riskFilter === level
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | TransactionStatus)}
              aria-label="Filter by transaction status"
              className="rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Approved">Approved</option>
              <option value="Flagged">Flagged</option>
              <option value="Blocked">Blocked</option>
              <option value="Reviewed">Reviewed</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="mt-3 text-xs text-slate-400">
          Showing <span className="font-mono text-slate-200 tabular-nums">{filtered.length}</span> of{' '}
          <span className="font-mono text-slate-200 tabular-nums">{transactions.length}</span> stored
          transactions
        </div>
      </section>

      {/* Full History Table */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0B1221]">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-sm font-semibold text-white">No matching transactions found</h3>
            <p className="mt-1 text-xs text-slate-400">
              Try clearing your search query or switching risk and status filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                  <th className="px-5 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Merchant</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">1h Freq</th>
                  <th className="px-4 py-3 text-right">Risk Score</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filtered.map((tx) => (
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
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums whitespace-nowrap">
                      {formatCurrency(tx.amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                      {tx.tx_frequency_1h} tx/hr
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
                      {formatTimestamp(tx.tx_timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
