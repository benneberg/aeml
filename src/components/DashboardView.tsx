import React from "react";
import {
  Activity,
  AlertTriangle,
  Layers,
  CheckCircle,
  Flame,
  TrendingUp,
  ArrowRight,
  GitBranch
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip
} from "recharts";
import type { SystemAlert, ExecutiveMetrics } from "../types";

interface DashboardViewProps {
  metrics: ExecutiveMetrics;
  alerts: SystemAlert[];
  onSelectPR: () => void;
  darkMode?: boolean;
}

export default function DashboardView({ metrics, alerts, onSelectPR, darkMode = false }: DashboardViewProps) {
  const [trendInterval, setTrendInterval] = React.useState<"live" | "6m">("live");

  const sixMonthTrendData = [
    { name: "Jan", risk: 65, compliance: 75 },
    { name: "Feb", risk: 52, compliance: 80 },
    { name: "Mar", risk: 48, compliance: 82 },
    { name: "Apr", risk: 38, compliance: 88 },
    { name: "May", risk: 29, compliance: 92 },
    { name: "Jun", risk: 22, compliance: metrics.governanceComplianceRate }
  ];

  const liveTrendData =
    metrics.recentTrend && metrics.recentTrend.length > 0 ? metrics.recentTrend : sixMonthTrendData;
  const activeTrendData = trendInterval === "live" ? liveTrendData : sixMonthTrendData;

  const getSecurityGradeColor = (grade: string) => {
    switch (grade) {
      case "A":
        return "text-emerald-500 bg-emerald-500/10 border-emerald-500/20";
      case "B":
        return "text-blue-500 bg-blue-500/10 border-blue-500/20";
      case "C":
        return "text-amber-500 bg-amber-500/10 border-amber-500/20";
      default:
        return "text-rose-500 bg-rose-500/10 border-rose-500/20";
    }
  };

  return (
    <div className="space-y-6" id="dashboard-container">
      {/* Top Banner */}
      <div
        className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white rounded-2xl p-5 relative overflow-hidden shadow-md"
        id="status-header"
      >
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl" />

        <div className="flex items-center justify-between mb-3 relative z-10">
          <span className="text-xs font-mono text-indigo-300 tracking-wider uppercase font-semibold">
            Engineering Governance
          </span>
          <span className="text-xs text-slate-400 font-mono">v0.2.0</span>
        </div>

        <h2 className="text-2xl font-bold tracking-tight mb-1">Engineering Leadership Dashboard</h2>
        <p className="text-sm text-slate-300">
          Multi-role PR evaluation, architectural drift checks, blast-radius scoring, and merge gates.
        </p>
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 gap-3" id="executive-metrics-grid">
        <div
          className={`${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-100 text-slate-900"} rounded-xl p-4 border shadow-xs flex flex-col justify-between`}
          id="metric-health"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Health Index</span>
            <div className="p-1.5 bg-emerald-500/10 text-emerald-500 rounded-lg">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline space-x-1">
              <span className="text-2xl font-bold tracking-tight">{metrics.engineeringHealthScore}%</span>
              <span className="text-xs font-semibold text-emerald-500 font-mono">Avg</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Across {metrics.repositoryMetrics.length} services</p>
          </div>
        </div>

        <div
          className={`${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-100 text-slate-900"} rounded-xl p-4 border shadow-xs flex flex-col justify-between`}
          id="metric-compliance"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Approval Rate</span>
            <div className="p-1.5 bg-indigo-500/10 text-indigo-500 rounded-lg">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline space-x-1">
              <span className="text-2xl font-bold tracking-tight">{metrics.governanceComplianceRate}%</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {metrics.totalReviewsCount} reviews • {metrics.blockedReviewsCount} blocked
            </p>
          </div>
        </div>

        <div
          className={`${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-100 text-slate-900"} rounded-xl p-4 border shadow-xs flex flex-col justify-between`}
          id="metric-debt"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Tech Debt</span>
            <div className="p-1.5 bg-amber-500/10 text-amber-500 rounded-lg">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline space-x-1">
              <span className="text-2xl font-bold tracking-tight">{metrics.totalTechnicalDebt}</span>
              <span className="text-[10px] text-slate-400 font-mono">Hours</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Estimated remediation effort</p>
          </div>
        </div>

        <div
          className={`${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-100 text-slate-900"} rounded-xl p-4 border shadow-xs flex flex-col justify-between`}
          id="metric-incidents"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Overrides</span>
            <div className="p-1.5 bg-rose-500/10 text-rose-500 rounded-lg">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline space-x-1">
              <span className="text-2xl font-bold tracking-tight">{metrics.overridesCount}</span>
              <span className="text-[10px] text-slate-400 font-mono">Audited</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {metrics.activePRsCount} PR{metrics.activePRsCount === 1 ? "" : "s"} awaiting review
            </p>
          </div>
        </div>
      </div>

      {/* High Risk Alerts Banner */}
      {alerts && alerts.length > 0 && (
        <div
          className={`${
            darkMode ? "bg-rose-950/20 border-rose-900/30 text-rose-200" : "bg-rose-50 border-rose-100 text-rose-700"
          } border rounded-xl p-4 space-y-2`}
          id="dashboard-alerts"
        >
          <div className="flex items-center justify-between border-b border-rose-500/10 pb-2">
            <div className="flex items-center space-x-2 text-rose-500">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider font-sans">Active Governance Alerts</span>
            </div>
            <span className="text-[10px] bg-rose-500/20 text-rose-500 font-bold px-2 py-0.5 rounded-full font-mono">
              {alerts.length} Active
            </span>
          </div>
          <div className="space-y-2 mt-2">
            {alerts.slice(0, 3).map(alert => (
              <div key={alert.id} className="text-xs flex items-start space-x-1 font-sans">
                <span className={`font-semibold tracking-tight shrink-0 ${darkMode ? "text-rose-300" : "text-rose-900"}`}>
                  [{alert.repo}]
                </span>
                <span className="flex-1 opacity-90">{alert.message}</span>
              </div>
            ))}
          </div>
          <button
            onClick={onSelectPR}
            className={`w-full mt-2 text-center text-xs font-semibold flex items-center justify-center space-x-1 hover:underline pt-2 border-t border-rose-500/10 cursor-pointer ${
              darkMode ? "text-rose-400" : "text-rose-800"
            }`}
          >
            <span>Review Pending Pull Requests</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Risk Trend Chart */}
      <div
        className={`${darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-100 text-slate-800"} rounded-xl p-4 border shadow-xs`}
        id="risk-chart-panel"
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className={`text-sm font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>
              Risk & Compliance Trend
            </h3>
            <p className="text-[10px] text-slate-400">
              {trendInterval === "live" ? "Derived from actual review ledger" : "Historical 6-month baseline"}
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <div className={`p-0.5 rounded-lg flex items-center ${darkMode ? "bg-slate-950" : "bg-slate-100"}`}>
              <button
                onClick={() => setTrendInterval("live")}
                className={`px-1.5 py-0.5 text-[9px] rounded font-mono font-semibold transition-all cursor-pointer ${
                  trendInterval === "live"
                    ? darkMode
                      ? "bg-slate-800 text-white"
                      : "bg-white text-slate-900 shadow-xs"
                    : "text-slate-400 hover:text-slate-500"
                }`}
              >
                LIVE
              </button>
              <button
                onClick={() => setTrendInterval("6m")}
                className={`px-1.5 py-0.5 text-[9px] rounded font-mono font-semibold transition-all cursor-pointer ${
                  trendInterval === "6m"
                    ? darkMode
                      ? "bg-slate-800 text-white"
                      : "bg-white text-slate-900 shadow-xs"
                    : "text-slate-400 hover:text-slate-500"
                }`}
              >
                6M
              </button>
            </div>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>
        </div>

        <div className="h-44 w-full" id="risk-trend-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={activeTrendData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  background: "#0f172a",
                  borderRadius: "8px",
                  border: "none",
                  color: "#f8fafc",
                  fontSize: "11px"
                }}
              />
              <Area
                type="monotone"
                dataKey="risk"
                stroke="#f43f5e"
                fill="rgba(244, 63, 94, 0.12)"
                strokeWidth={2}
                name="Risk Score"
              />
              <Area
                type="monotone"
                dataKey="compliance"
                stroke="#6366f1"
                fill="rgba(99, 102, 241, 0.08)"
                strokeWidth={1.5}
                name="Compliance"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monitored Repositories */}
      <div className="space-y-3" id="repository-health-list">
        <div className="flex items-center justify-between">
          <h3 className={`text-sm font-bold ${darkMode ? "text-slate-200" : "text-slate-800"}`}>
            Monitored Repositories
          </h3>
          <span className="text-xs text-indigo-500 font-semibold flex items-center space-x-1">
            <GitBranch className="h-3 w-3" />
            <span>{metrics.repositoryMetrics.length} Active Services</span>
          </span>
        </div>

        <div className="space-y-3">
          {metrics.repositoryMetrics.map(repo => (
            <div
              key={repo.id}
              className={`${
                darkMode
                  ? "bg-slate-900 border-slate-800 hover:border-slate-700"
                  : "bg-white border-slate-100 hover:border-slate-200"
              } rounded-xl p-4 border shadow-2xs transition-all`}
              id={`repo-${repo.id}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h4 className={`text-sm font-bold font-sans tracking-tight ${darkMode ? "text-white" : "text-slate-900"}`}>
                    {repo.name}
                  </h4>
                  <div className="flex items-center space-x-2 mt-1 text-slate-400 font-mono text-[10px]">
                    <span>{repo.language}</span>
                    <span>•</span>
                    <span>Debt: {repo.dept}h</span>
                    <span>•</span>
                    <span>{repo.activePRs} open</span>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${getSecurityGradeColor(repo.securityScore)}`}>
                    SEC: {repo.securityScore}
                  </span>
                  <div className="text-right">
                    <span className={`text-xs font-mono font-bold block ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {repo.health}%
                    </span>
                    <span className="text-[9px] text-slate-400 block uppercase tracking-wider font-semibold">Health</span>
                  </div>
                </div>
              </div>

              <div className={`w-full ${darkMode ? "bg-slate-950" : "bg-slate-100"} h-1.5 rounded-full overflow-hidden`}>
                <div
                  className={`h-full rounded-full ${
                    repo.health > 90 ? "bg-emerald-500" : repo.health > 80 ? "bg-indigo-500" : "bg-amber-500"
                  }`}
                  style={{ width: `${repo.health}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
