import type { AlertReviewStatus, RiskLevel, TransactionStatus } from '../types';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function riskTextColor(level: RiskLevel): string {
  if (level === 'High Risk') return 'text-red-400';
  if (level === 'Medium Risk') return 'text-amber-400';
  return 'text-emerald-400';
}

export function riskBarColor(score: number): string {
  if (score >= 70) return 'bg-red-500';
  if (score >= 40) return 'bg-amber-500';
  return 'bg-emerald-500';
}

export function statusTextColor(status: TransactionStatus): string {
  if (status === 'Blocked') return 'text-red-400';
  if (status === 'Flagged') return 'text-amber-400';
  if (status === 'Reviewed') return 'text-blue-400';
  return 'text-emerald-400';
}

export function reviewStatusTextColor(status: AlertReviewStatus): string {
  if (status === 'Confirmed Fraud') return 'text-red-400';
  if (status === 'Pending') return 'text-amber-400';
  if (status === 'Reviewed') return 'text-blue-400';
  return 'text-emerald-400';
}
