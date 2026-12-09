export type RiskLevel = 'Low Risk' | 'Medium Risk' | 'High Risk';
export type TransactionStatus = 'Approved' | 'Flagged' | 'Blocked' | 'Reviewed';
export type AlertReviewStatus = 'Pending' | 'Confirmed Fraud' | 'Cleared' | 'Reviewed';

export interface FeatureContribution {
  feature: string;
  label: string;
  impact: number;
  observed: string;
  baseline: string;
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

export interface CustomerProfile {
  customer_id: string;
  full_name: string;
  home_city: string;
  country_code: string;
  avg_spend: number;
  account_tier: string;
}

export interface MerchantCatalogItem {
  name: string;
  category: string;
  riskIndex: number;
}

export interface CatalogResponse {
  customers: CustomerProfile[];
  normalMerchants: MerchantCatalogItem[];
  highRiskMerchants: MerchantCatalogItem[];
  locations: Array<{ city: string; countryCode: string }>;
}

export interface DashboardSnapshot {
  kpis: {
    totalTransactions: number;
    normalTransactions: number;
    suspiciousTransactions: number;
    highRiskTransactions: number;
    mediumRiskTransactions: number;
    anomalyRate: number;
    pendingAlerts: number;
    totalVolume: number;
    flaggedVolume: number;
    avgRiskScore: number;
  };
  modelInfo: {
    algorithm: string;
    nEstimators: number;
    maxSamples: number;
    trainingSamples: number;
    features: string[];
  };
  recentTransactions: TransactionRecord[];
  timeline: Array<{
    id: string;
    timestamp: string;
    amount: number;
    riskScore: number;
    riskLevel: RiskLevel;
    location: string;
    merchant: string;
  }>;
  hourlyActivity: Array<{
    label: string;
    normal: number;
    suspicious: number;
    volume: number;
  }>;
  locationStats: Array<{
    location: string;
    total: number;
    suspicious: number;
    volume: number;
    avgRisk: number;
  }>;
}
