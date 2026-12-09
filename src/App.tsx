import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  History,
  LayoutDashboard,
  Menu,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  fetchAlerts,
  fetchCatalog,
  fetchDashboard,
  fetchTransactionDetail,
  fetchTransactions,
  generateTransaction,
  resetDemoDataset,
  reviewAlert,
  submitManualTransaction,
} from './api';
import AlertsView from './components/AlertsView';
import AnalyticsView from './components/AnalyticsView';
import HistoryView from './components/HistoryView';
import MonitoringView from './components/MonitoringView';
import OverviewView from './components/OverviewView';
import SetupDocsView from './components/SetupDocsView';
import TransactionDetailDrawer from './components/TransactionDetailDrawer';
import type {
  AlertReviewStatus,
  CatalogResponse,
  DashboardSnapshot,
  FraudAlertRecord,
  TransactionRecord,
} from './types';
import { formatCurrency } from './utils/format';

type NavTab = 'overview' | 'monitoring' | 'alerts' | 'analytics' | 'history' | 'docs';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Live Monitoring', icon: Activity },
  { id: 'alerts', label: 'Fraud Alerts', icon: ShieldAlert },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'history', label: 'Transaction History', icon: History },
  { id: 'docs', label: 'Setup & ML Docs', icon: BookOpen },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [alerts, setAlerts] = useState<FraudAlertRecord[]>([]);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<{
    transaction: TransactionRecord | null;
    alert: FraudAlertRecord | null;
  }>({ transaction: null, alert: null });

  const [liveToastAlert, setLiveToastAlert] = useState<FraudAlertRecord | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const loadAllData = useCallback(async () => {
    try {
      const [dashData, txData, alertData] = await Promise.all([
        fetchDashboard(),
        fetchTransactions({ limit: 200 }),
        fetchAlerts(),
      ]);
      setSnapshot(dashData);
      setTransactions(txData.transactions);
      setAlerts(alertData.alerts);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach FraudGuard API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllData();
    void fetchCatalog()
      .then((c) => setCatalog(c))
      .catch(() => {
        // Catalog fallback handled gracefully
      });
  }, [loadAllData]);

  const showAlertToast = useCallback((alert: FraudAlertRecord) => {
    setLiveToastAlert(alert);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setLiveToastAlert(null);
    }, 6500);
  }, []);

  const handleGenerateTransaction = useCallback(
    async (mode: 'auto' | 'normal' | 'suspicious' | 'high_risk' = 'auto') => {
      setIsGenerating(true);
      try {
        const res = await generateTransaction(mode);
        await loadAllData();
        if (res.alert) {
          showAlertToast(res.alert);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to generate transaction.');
      } finally {
        setIsGenerating(false);
      }
    },
    [loadAllData, showAlertToast]
  );

  // Continuous Demo Mode stream
  useEffect(() => {
    if (!demoRunning) return;
    const interval = window.setInterval(() => {
      void handleGenerateTransaction('auto');
    }, 2800);
    return () => window.clearInterval(interval);
  }, [demoRunning, handleGenerateTransaction]);

  const handleSubmitCustomTransaction = async (payload: {
    customerId: string;
    amount: number;
    merchantName: string;
    merchantCategory: string;
    merchantRiskIndex: number;
    location: string;
    txFrequency1h: number;
  }) => {
    const res = await submitManualTransaction(payload);
    await loadAllData();
    setSelectedDetail({ transaction: res.transaction, alert: res.alert });
    if (res.alert) {
      showAlertToast(res.alert);
    }
  };

  const handleSelectTransaction = async (tx: TransactionRecord) => {
    const linkedAlert = alerts.find((a) => a.transaction_id === tx.id) ?? null;
    setSelectedDetail({ transaction: tx, alert: linkedAlert });
    try {
      const fresh = await fetchTransactionDetail(tx.id);
      if (fresh.transaction) {
        setSelectedDetail({ transaction: fresh.transaction, alert: fresh.alert });
      }
    } catch {
      // Retain immediate drawer state if refresh fails
    }
  };

  const handleInspectTransactionId = async (txId: string) => {
    try {
      const fresh = await fetchTransactionDetail(txId);
      if (fresh.transaction) {
        setSelectedDetail({ transaction: fresh.transaction, alert: fresh.alert });
      }
    } catch {
      // Ignored cleanly
    }
  };

  const handleReviewAlert = async (
    alertId: string,
    status: AlertReviewStatus,
    note: string
  ) => {
    const updated = await reviewAlert(alertId, status, note);
    await loadAllData();
    setSelectedDetail((prev) => {
      if (prev.alert?.id === alertId) {
        return { ...prev, alert: updated.alert };
      }
      return prev;
    });
    if (liveToastAlert?.id === alertId) {
      setLiveToastAlert(null);
    }
  };

  const handleResetDemo = async () => {
    setDemoRunning(false);
    const res = await resetDemoDataset();
    setSnapshot(res.snapshot);
    await loadAllData();
    setLiveToastAlert(null);
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const pendingAlertsCount = snapshot?.kpis.pendingAlerts ?? 0;

  return (
    <div className="min-h-screen bg-[#060B16] text-slate-100 lg:flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/75 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-[#080F1E] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-500 shrink-0" />
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              FraudGuard AI
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-400'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && pendingAlertsCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                    {pendingAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 px-5 py-4 text-xs text-slate-400">
          <div>Fictional Customer Sandbox</div>
          <div className="mt-1 text-slate-500">Isolation Forest · SQLite</div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#060B16]/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:text-white lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">
                FraudGuard AI
              </span>
              <span className="hidden text-slate-600 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm font-semibold text-white sm:text-base">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleGenerateTransaction('auto')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Generate Transaction</span>
            </button>

            <button
              type="button"
              onClick={() => setDemoRunning((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                demoRunning
                  ? 'border-blue-500/60 bg-blue-500/15 text-blue-300 hover:bg-blue-500/25'
                  : 'border-slate-700 text-slate-200 hover:border-slate-500 hover:text-white'
              }`}
            >
              {demoRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Stop Stream</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Demo Stream</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Error Banner if API unavailable */}
        {errorMsg && (
          <div className="mx-4 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300 sm:mx-6">
            {errorMsg}
          </div>
        )}

        {/* Active View Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
          {activeTab === 'overview' && (
            <OverviewView
              snapshot={snapshot}
              loading={loading}
              onSelectTransaction={(tx) => void handleSelectTransaction(tx)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'monitoring' && (
            <MonitoringView
              transactions={transactions}
              catalog={catalog}
              demoRunning={demoRunning}
              isGenerating={isGenerating}
              onGenerateTransaction={handleGenerateTransaction}
              onSubmitCustomTransaction={handleSubmitCustomTransaction}
              onToggleDemo={() => setDemoRunning((prev) => !prev)}
              onResetDemo={handleResetDemo}
              onSelectTransaction={(tx) => void handleSelectTransaction(tx)}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsView
              alerts={alerts}
              onReviewAlert={handleReviewAlert}
              onInspectTransactionId={(txId) => void handleInspectTransactionId(txId)}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView snapshot={snapshot} transactions={transactions} />
          )}

          {activeTab === 'history' && (
            <HistoryView
              transactions={transactions}
              onSelectTransaction={(tx) => void handleSelectTransaction(tx)}
            />
          )}

          {activeTab === 'docs' && <SetupDocsView snapshot={snapshot} />}
        </main>
      </div>

      {/* Instant Fraud Alert Toast Notification */}
      {liveToastAlert && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-40 w-full max-w-sm rounded-xl border border-slate-700 bg-[#0F182B] p-4 shadow-xl sm:right-6 sm:bottom-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  liveToastAlert.risk_level === 'High Risk' ? 'text-red-400' : 'text-amber-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  {liveToastAlert.risk_level} Detected · Score {liveToastAlert.risk_score}
                </div>
                <div className="mt-0.5 text-xs text-slate-300">
                  {liveToastAlert.merchant_name} ({formatCurrency(liveToastAlert.amount)})
                </div>
                <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                  {liveToastAlert.reasons[0] ?? 'Anomalous behavioral pattern detected.'}
                </p>
                <div className="mt-2.5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void handleInspectTransactionId(liveToastAlert.transaction_id);
                      setLiveToastAlert(null);
                    }}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Inspect Alert
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('alerts');
                      setLiveToastAlert(null);
                    }}
                    className="text-xs font-medium text-slate-400 hover:text-slate-200"
                  >
                    Open Queue
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveToastAlert(null)}
              className="rounded p-1 text-slate-400 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Transaction Detail Slide-Over Drawer */}
      <TransactionDetailDrawer
        transaction={selectedDetail.transaction}
        alert={selectedDetail.alert}
        onClose={() => setSelectedDetail({ transaction: null, alert: null })}
        onReviewAlert={handleReviewAlert}
      />
    </div>
  );
}
