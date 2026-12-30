import { useState, useEffect, useCallback } from "react";
import {
  Layers,
  GitPullRequest,
  History as HistoryIcon,
  FileText,
  Bell,
  Activity,
  Sun,
  Moon,
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight
} from "lucide-react";
import DashboardView from "./components/DashboardView";
import PullRequestView from "./components/PullRequestView";
import HistoryView from "./components/HistoryView";
import SpecView from "./components/SpecView";
import AuthModal from "./components/AuthModal";
import type {
  Repository,
  PullRequest,
  PullRequestDecision,
  SystemAlert,
  ExecutiveMetrics,
  UserProfile,
  SeverityWeights
} from "./types";
// @ts-ignore
import aemlLogo from "./assets/images/aeml_logo_1783466577231.jpg";

interface ToastMessage {
  id: number;
  type: "success" | "error" | "info";
  text: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "reviews" | "history" | "spec">("dashboard");
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // User Auth & RBAC State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Alerts Drawer State
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);

  // Core domain states
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [reviewHistory, setReviewHistory] = useState<PullRequestDecision[]>([]);
  const [metrics, setMetrics] = useState<ExecutiveMetrics | null>(null);
  const [severityWeights, setSeverityWeights] = useState<SeverityWeights>({
    LOW: 3,
    MEDIUM: 10,
    HIGH: 20,
    CRITICAL: 40
  });

  // Server-side pagination & filter states for HistoryView
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit] = useState(5);
  const [historySearch, setHistorySearch] = useState("");
  const [historyVerdict, setHistoryVerdict] = useState<"ALL" | "APPROVE" | "HOLD" | "BLOCK">("ALL");
  const [historyPagination, setHistoryPagination] = useState<
    { page: number; limit: number; total: number; totalPages: number } | undefined
  >(undefined);

  // Loading & active analysis states
  const [loading, setLoading] = useState(true);
  const [loadingPrId, setLoadingPrId] = useState<string | null>(null);
  const [activeAnalysis, setActiveAnalysis] = useState<PullRequestDecision | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage["type"] = "info") => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast(prev => (prev?.id === id ? null : prev));
    }, 4000);
  }, []);

  const fetchPaginatedHistory = useCallback(
    async (page: number, q: string = historySearch, verdict: string = historyVerdict) => {
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(historyLimit)
        });
        if (q.trim()) params.set("q", q.trim());
        if (verdict && verdict !== "ALL") params.set("verdict", verdict);

        const res = await fetch(`/api/reviews?${params.toString()}`);
        if (res.ok) {
          const payload = await res.json();
          if (payload && Array.isArray(payload.data)) {
            setReviewHistory(payload.data);
            setHistoryPagination({
              page: payload.page,
              limit: payload.limit,
              total: payload.total,
              totalPages: payload.totalPages
            });
            setHistoryPage(payload.page);
          }
        }
      } catch (err) {
        console.error("AEML: Failed to fetch paginated reviews:", err);
      }
    },
    [historyLimit, historySearch, historyVerdict]
  );

  const refreshDynamicState = useCallback(async () => {
    const [reposRes, prsRes, alertsRes, metricsRes] = await Promise.all([
      fetch("/api/repositories"),
      fetch("/api/pull-requests"),
      fetch("/api/alerts"),
      fetch("/api/metrics")
    ]);
    if (reposRes.ok) setRepositories(await reposRes.json());
    if (prsRes.ok) setPrs(await prsRes.json());
    if (alertsRes.ok) setAlerts(await alertsRes.json());
    if (metricsRes.ok) setMetrics(await metricsRes.json());
  }, []);

  const fetchAllContext = useCallback(async () => {
    try {
      setLoading(true);
      const [reposRes, prsRes, alertsRes, metricsRes, configRes, authRes] = await Promise.all([
        fetch("/api/repositories"),
        fetch("/api/pull-requests"),
        fetch("/api/alerts"),
        fetch("/api/metrics"),
        fetch("/api/config"),
        fetch("/api/auth/me")
      ]);

      const repos = await reposRes.json();
      const prList = await prsRes.json();
      const alertList = await alertsRes.json();
      const metricList = await metricsRes.json();
      const configData = await configRes.json();
      const authData = await authRes.json();

      setRepositories(repos);
      setPrs(prList);
      setAlerts(alertList);
      setMetrics(metricList);
      if (authData && authData.id) {
        setCurrentUser(authData);
      }
      if (configData && configData.severityWeights) {
        setSeverityWeights(configData.severityWeights);
      }

      await fetchPaginatedHistory(1, "", "ALL");
      setErrorMessage(null);
    } catch (err) {
      console.error("AEML: Failed to retrieve contextual APIs:", err);
      setErrorMessage("Network sync failed. Verify the backend server is online.");
    } finally {
      setLoading(false);
    }
  }, [fetchPaginatedHistory]);

  useEffect(() => {
    fetchAllContext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-query ledger whenever server-side search or verdict filter changes
  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => {
      fetchPaginatedHistory(1, historySearch, historyVerdict);
    }, 200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historySearch, historyVerdict]);

  const handleLogin = async (credentials: { role?: string; provider?: string; username?: string }) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials)
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to update role session.", "error");
      throw new Error(data.error || "Login failed");
    }
    if (data.user) {
      setCurrentUser(data.user);
      showToast(`Active role: ${data.user.roleTitle}`, "success");
    }
  };

  const handleLogout = async () => {
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) setCurrentUser(data.user);
        showToast("Session reset to default profile.", "info");
      }
    } catch (err) {
      console.error("AEML: Logout error:", err);
      showToast("Could not reset session.", "error");
    }
  };

  const handleUpdateWeights = async (newWeights: SeverityWeights) => {
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ severityWeights: newWeights })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save weights");
      }
      if (data.severityWeights) {
        setSeverityWeights(data.severityWeights);
      }
      await refreshDynamicState();
      showToast("Severity weights updated and persisted.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(msg, "error");
    }
  };

  const handleDismissAlert = async (alertId: string) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}/dismiss`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setAlerts(data.remaining ?? []);
        showToast("Alert dismissed.", "info");
      }
    } catch (err) {
      console.error("AEML: Alert dismiss failed:", err);
      showToast("Failed to dismiss alert.", "error");
    }
  };

  const handleTriggerAnalysis = async (prId: string) => {
    try {
      setLoadingPrId(prId);
      const res = await fetch("/api/reviews/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prId })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Analysis request failed");
      }
      setActiveAnalysis(data);
      await Promise.all([refreshDynamicState(), fetchPaginatedHistory(1, historySearch, historyVerdict)]);
      showToast(`PR #${prId} reviewed: ${data.verdict} (Risk ${data.riskScore}/100)`, data.verdict === "APPROVE" ? "success" : "info");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Review failed: ${msg}`, "error");
    } finally {
      setLoadingPrId(null);
    }
  };

  const handleTriggerCustomAnalysis = async (customPrId: string, title: string, repo: string, diff: string) => {
    try {
      setLoadingPrId(customPrId);
      const res = await fetch("/api/reviews/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customPrId, customTitle: title, customRepo: repo, customDiff: diff })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Custom diff analysis failed");
      }
      setActiveAnalysis(data);
      await Promise.all([refreshDynamicState(), fetchPaginatedHistory(1, historySearch, historyVerdict)]);
      showToast(`Sandbox scan complete: ${data.verdict} (Risk ${data.riskScore}/100)`, data.verdict === "APPROVE" ? "success" : "info");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Sandbox scan failed: ${msg}`, "error");
    } finally {
      setLoadingPrId(null);
    }
  };

  const handleOverrideVerdict = async (prId: string, status: string, reason: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/pull-requests/${prId}/verdict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Override rejected.", "error");
        return false;
      }
      await refreshDynamicState();
      showToast(`Override logged: PR #${prId} set to ${status}.`, "success");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Override failed: ${msg}`, "error");
      return false;
    }
  };

  return (
    <div
      className={`min-h-screen ${darkMode ? "bg-slate-950" : "bg-slate-900/10"} flex items-center justify-center font-sans py-0 md:py-8 transition-colors duration-300`}
      id="root-viewport"
    >
      {/* Mobile-First Shell Container */}
      <div
        className={`w-full max-w-[440px] h-[100vh] md:h-[840px] ${
          darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
        } md:rounded-[40px] md:shadow-2xl border-0 md:border-[10px] border-slate-900 overflow-hidden flex flex-col relative`}
        id="mobile-shell"
      >
        {/* iOS Dynamic Status Notch Accent */}
        <div className="hidden md:flex bg-slate-900 h-6 items-center justify-center relative shrink-0 z-50">
          <div className="w-24 h-4 bg-black rounded-b-xl absolute top-0" />
        </div>

        {/* Top Navigation Bar */}
        <header
          className={`${
            darkMode ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-slate-100"
          } px-5 py-3.5 border-b flex items-center justify-between shrink-0 z-20`}
          id="app-header"
        >
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-lg overflow-hidden border border-slate-200/40 shadow-xs flex items-center justify-center bg-slate-50 relative shrink-0">
              <img
                src={aemlLogo}
                alt="AEML Governance Logo"
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h1 className={`text-sm font-extrabold ${darkMode ? "text-white" : "text-slate-900"} tracking-tight leading-none uppercase`}>
                AEML Governance
              </h1>
              <span className={`text-[9px] ${darkMode ? "text-slate-500" : "text-slate-400"} font-mono`}>
                Simulated Org Manager
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => setIsAuthModalOpen(true)}
              title={currentUser ? `${currentUser.name} (${currentUser.roleTitle})` : "Team Access"}
              className={`flex items-center space-x-1.5 pl-1.5 pr-2 py-1 rounded-full border transition-all cursor-pointer ${
                darkMode
                  ? "bg-slate-900 border-slate-800 text-slate-200 hover:border-indigo-500"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-400"
              }`}
            >
              {currentUser?.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  className="h-4 w-4 rounded-full object-cover border border-indigo-500 shrink-0"
                />
              ) : (
                <div className="h-4 w-4 rounded-full bg-indigo-600 text-[9px] text-white flex items-center justify-center font-bold">
                  A
                </div>
              )}
              <span className="text-[10px] font-mono font-bold truncate max-w-[60px]">
                {currentUser ? currentUser.username.split(".")[0] : "Auth"}
              </span>
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                darkMode ? "hover:bg-slate-800 text-amber-400" : "hover:bg-slate-100 text-slate-500"
              }`}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={fetchAllContext}
              title="Synchronize Governance APIs"
              className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                darkMode ? "hover:bg-slate-800 text-indigo-400" : "hover:bg-slate-100 text-slate-500"
              }`}
            >
              <Activity className="h-4 w-4" />
            </button>
            <button
              onClick={() => setIsAlertsOpen(!isAlertsOpen)}
              title="View Governance Alerts"
              className={`relative p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                darkMode ? "hover:bg-slate-800 text-slate-300" : "hover:bg-slate-100 text-slate-500"
              }`}
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {alerts.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Inline Toast Notification */}
        {toast && (
          <div className="px-4 pt-2 shrink-0 z-30">
            <div
              className={`rounded-xl px-3 py-2 text-[11px] font-medium flex items-center justify-between border shadow-sm ${
                toast.type === "error"
                  ? darkMode
                    ? "bg-rose-950 border-rose-800 text-rose-200"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                  : toast.type === "success"
                    ? darkMode
                      ? "bg-emerald-950 border-emerald-800 text-emerald-200"
                      : "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : darkMode
                      ? "bg-indigo-950 border-indigo-800 text-indigo-200"
                      : "bg-indigo-50 border-indigo-200 text-indigo-800"
              }`}
            >
              <span className="flex items-center space-x-1.5 pr-2">
                {toast.type === "error" ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{toast.text}</span>
              </span>
              <button onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Interactive Alerts Drawer Overlay */}
        {isAlertsOpen && (
          <div className="absolute inset-0 top-[58px] md:top-[82px] z-40 bg-slate-900/50 backdrop-blur-xs flex flex-col">
            <div
              className={`mx-4 mt-2 rounded-2xl border shadow-2xl overflow-hidden max-h-[70%] flex flex-col ${
                darkMode ? "bg-slate-900 border-slate-700 text-slate-100" : "bg-white border-slate-200 text-slate-900"
              }`}
            >
              <div className={`px-4 py-3 border-b flex items-center justify-between ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
                <span className="text-xs font-bold uppercase tracking-wider flex items-center space-x-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                  <span>Active Alerts ({alerts.length})</span>
                </span>
                <button
                  onClick={() => setIsAlertsOpen(false)}
                  className={`p-1 rounded-lg cursor-pointer ${darkMode ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-100 text-slate-500"}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-3 space-y-2 overflow-y-auto flex-1">
                {alerts.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No active governance alerts.</p>
                ) : (
                  alerts.map(alert => (
                    <div
                      key={alert.id}
                      className={`p-3 rounded-xl border text-xs space-y-2 ${
                        darkMode ? "bg-slate-950 border-slate-800" : "bg-rose-50/40 border-rose-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[9px] font-mono font-bold uppercase text-rose-500 block">
                            {alert.repo} • {alert.type}
                          </span>
                          <p className="text-[11px] leading-snug mt-0.5">{alert.message}</p>
                        </div>
                        <button
                          onClick={() => handleDismissAlert(alert.id)}
                          className={`text-[9px] font-mono px-2 py-0.5 rounded border shrink-0 cursor-pointer ${
                            darkMode
                              ? "border-slate-700 text-slate-400 hover:text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          Dismiss
                        </button>
                      </div>
                      {alert.prId && (
                        <button
                          onClick={() => {
                            setIsAlertsOpen(false);
                            setActiveTab("reviews");
                          }}
                          className="text-[10px] font-semibold text-indigo-500 hover:underline flex items-center space-x-1 cursor-pointer"
                        >
                          <span>Inspect PR #{alert.prId}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="flex-1" onClick={() => setIsAlertsOpen(false)} />
          </div>
        )}

        {/* Primary Content Container */}
        <main
          className={`flex-1 overflow-y-auto px-5 py-4 ${darkMode ? "bg-slate-950" : "bg-slate-50/50"} relative scroll-smooth`}
          id="app-content"
        >
          {errorMessage && (
            <div
              className={`border rounded-xl p-3 text-xs font-medium mb-4 ${
                darkMode
                  ? "bg-amber-950/40 border-amber-800 text-amber-200"
                  : "bg-amber-50 border-amber-200 text-amber-800"
              }`}
              id="global-error"
            >
              {errorMessage}
            </div>
          )}

          {loading && !metrics ? (
            <div className="h-full flex flex-col items-center justify-center space-y-3" id="global-loader">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-600 border-t-transparent" />
              <p className="text-xs text-slate-500 font-medium font-sans">Synthesizing organization metadata...</p>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && metrics && (
                <DashboardView
                  metrics={metrics}
                  alerts={alerts}
                  onSelectPR={() => setActiveTab("reviews")}
                  darkMode={darkMode}
                />
              )}

              {activeTab === "reviews" && (
                <PullRequestView
                  prs={prs}
                  repositories={repositories}
                  currentUser={currentUser}
                  onTriggerAnalysis={handleTriggerAnalysis}
                  onTriggerCustomAnalysis={handleTriggerCustomAnalysis}
                  onOverrideVerdict={handleOverrideVerdict}
                  onNotify={showToast}
                  analysisResult={activeAnalysis}
                  loadingPrId={loadingPrId}
                  onBackToDashboard={() => setActiveTab("dashboard")}
                  darkMode={darkMode}
                />
              )}

              {activeTab === "history" && (
                <HistoryView
                  history={reviewHistory}
                  pagination={historyPagination}
                  searchTerm={historySearch}
                  verdictFilter={historyVerdict}
                  onSearchChange={setHistorySearch}
                  onVerdictFilterChange={setHistoryVerdict}
                  onPageChange={page => fetchPaginatedHistory(page, historySearch, historyVerdict)}
                  darkMode={darkMode}
                />
              )}

              {activeTab === "spec" && (
                <SpecView
                  severityWeights={severityWeights}
                  repositories={repositories}
                  currentUser={currentUser}
                  onUpdateWeights={handleUpdateWeights}
                  onNotify={showToast}
                  darkMode={darkMode}
                />
              )}
            </>
          )}
        </main>

        {/* Bottom Navigation Tab Bar */}
        <nav
          className={`${
            darkMode ? "bg-slate-950 border-slate-800" : "bg-white border-slate-100"
          } border-t px-4 py-2 flex justify-between items-center shrink-0 pb-4 md:pb-3`}
          id="app-navigation"
        >
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`flex flex-col items-center space-y-0.5 flex-1 py-1 transition-all cursor-pointer ${
              activeTab === "dashboard"
                ? "text-indigo-500"
                : darkMode
                  ? "text-slate-500 hover:text-slate-300"
                  : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <Layers className="h-5 w-5" />
            <span className="text-[10px] font-bold font-sans tracking-tight">Dashboard</span>
          </button>

          <button
            onClick={() => setActiveTab("reviews")}
            className={`flex flex-col items-center space-y-0.5 flex-1 py-1 transition-all relative cursor-pointer ${
              activeTab === "reviews"
                ? "text-indigo-500"
                : darkMode
                  ? "text-slate-500 hover:text-slate-300"
                  : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <GitPullRequest className="h-5 w-5" />
            <span className="text-[10px] font-bold font-sans tracking-tight">Reviews</span>
            {prs.length > 0 && (
              <span className="absolute top-1 right-6 bg-indigo-600 text-white font-extrabold text-[8px] h-3.5 w-3.5 flex items-center justify-center rounded-full">
                {prs.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("history")}
            className={`flex flex-col items-center space-y-0.5 flex-1 py-1 transition-all cursor-pointer ${
              activeTab === "history"
                ? "text-indigo-500"
                : darkMode
                  ? "text-slate-500 hover:text-slate-300"
                  : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <HistoryIcon className="h-5 w-5" />
            <span className="text-[10px] font-bold font-sans tracking-tight">Ledger</span>
          </button>

          <button
            onClick={() => setActiveTab("spec")}
            className={`flex flex-col items-center space-y-0.5 flex-1 py-1 transition-all cursor-pointer ${
              activeTab === "spec"
                ? "text-indigo-500"
                : darkMode
                  ? "text-slate-500 hover:text-slate-300"
                  : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <FileText className="h-5 w-5" />
            <span className="text-[10px] font-bold font-sans tracking-tight">Spec</span>
          </button>
        </nav>

        {/* iOS Home Indicator Bar Accent */}
        <div className={`hidden md:block ${darkMode ? "bg-slate-950" : "bg-white"} h-3 pb-2 shrink-0 z-20`}>
          <div className="w-32 h-1 bg-slate-700 rounded-full mx-auto" />
        </div>

        {/* User Authentication & Access Control Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          currentUser={currentUser}
          onLogin={handleLogin}
          onLogout={handleLogout}
          darkMode={darkMode}
        />
      </div>
    </div>
  );
}
