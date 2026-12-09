import type {
  AlertReviewStatus,
  CatalogResponse,
  DashboardSnapshot,
  FraudAlertRecord,
  TransactionRecord,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
    ...init,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string; detail?: string };
      message = errBody.error ?? errBody.detail ?? message;
    } catch {
      // Ignore parse error on non-JSON failure responses
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function fetchDashboard(): Promise<DashboardSnapshot> {
  return requestJson<DashboardSnapshot>('/api/dashboard');
}

export function fetchCatalog(): Promise<CatalogResponse> {
  return requestJson<CatalogResponse>('/api/catalog');
}

export function fetchTransactions(params?: {
  search?: string;
  riskLevel?: string;
  status?: string;
  limit?: number;
}): Promise<{ transactions: TransactionRecord[]; count: number }> {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.riskLevel && params.riskLevel !== 'All') query.set('riskLevel', params.riskLevel);
  if (params?.status && params.status !== 'All') query.set('status', params.status);
  if (params?.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return requestJson(`/api/transactions${qs ? `?${qs}` : ''}`);
}

export function fetchTransactionDetail(
  id: string
): Promise<{ transaction: TransactionRecord | null; alert: FraudAlertRecord | null }> {
  return requestJson(`/api/transactions/${encodeURIComponent(id)}`);
}

export function generateTransaction(
  mode: 'auto' | 'normal' | 'suspicious' | 'high_risk' = 'auto'
): Promise<{ transaction: TransactionRecord; alert: FraudAlertRecord | null }> {
  return requestJson('/api/transactions/generate', {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export function submitManualTransaction(payload: {
  customerId: string;
  amount: number;
  merchantName: string;
  merchantCategory: string;
  merchantRiskIndex: number;
  location: string;
  txFrequency1h: number;
}): Promise<{ transaction: TransactionRecord; alert: FraudAlertRecord | null }> {
  return requestJson('/api/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchAlerts(params?: {
  reviewStatus?: string;
  riskLevel?: string;
}): Promise<{ alerts: FraudAlertRecord[]; count: number }> {
  const query = new URLSearchParams();
  if (params?.reviewStatus && params.reviewStatus !== 'All') {
    query.set('reviewStatus', params.reviewStatus);
  }
  if (params?.riskLevel && params.riskLevel !== 'All') {
    query.set('riskLevel', params.riskLevel);
  }
  const qs = query.toString();
  return requestJson(`/api/alerts${qs ? `?${qs}` : ''}`);
}

export function reviewAlert(
  alertId: string,
  reviewStatus: AlertReviewStatus,
  reviewerNote = ''
): Promise<{ alert: FraudAlertRecord }> {
  return requestJson(`/api/alerts/${encodeURIComponent(alertId)}/review`, {
    method: 'PATCH',
    body: JSON.stringify({ reviewStatus, reviewerNote }),
  });
}

export function resetDemoDataset(): Promise<{ ok: boolean; snapshot: DashboardSnapshot }> {
  return requestJson('/api/demo/reset', {
    method: 'POST',
  });
}
