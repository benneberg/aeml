import { useState } from "react";
import {
  History,
  Search,
  Database,
  Cpu,
  Shield,
  X,
  Download
} from "lucide-react";
import type { PullRequestDecision } from "../types";

interface HistoryViewProps {
  history: PullRequestDecision[];
  pagination?: { page: number; limit: number; total: number; totalPages: number };
  searchTerm: string;
  verdictFilter: "ALL" | "APPROVE" | "HOLD" | "BLOCK";
  onSearchChange: (q: string) => void;
  onVerdictFilterChange: (v: "ALL" | "APPROVE" | "HOLD" | "BLOCK") => void;
  onPageChange?: (page: number) => void;
  darkMode?: boolean;
}

export default function HistoryView({
  history,
  pagination,
  searchTerm,
  verdictFilter,
  onSearchChange,
  onVerdictFilterChange,
  onPageChange,
  darkMode = false
}: HistoryViewProps) {
  const [selectedAudit, setSelectedAudit] = useState<PullRequestDecision | null>(null);

  const getVerdictStyle = (verdict: string) => {
    switch (verdict?.toUpperCase()) {
      case "APPROVE":
      case "APPROVED":
        return darkMode
          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
          : "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "HOLD":
        return darkMode
          ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
          : "bg-amber-50 text-amber-700 border-amber-200";
      case "BLOCK":
      case "BLOCKED":
        return darkMode
          ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
          : "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return darkMode
          ? "bg-slate-800 text-slate-300 border-slate-700"
          : "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  const getSeverityStyle = (severity: string) => {
    switch (severity?.toUpperCase()) {
      case "CRITICAL":
        return darkMode ? "text-rose-400 bg-rose-500/15 border-rose-500/30" : "text-rose-700 bg-rose-50 border-rose-200";
      case "HIGH":
        return darkMode ? "text-orange-400 bg-orange-500/15 border-orange-500/30" : "text-orange-700 bg-orange-50 border-orange-200";
      case "MEDIUM":
        return darkMode ? "text-amber-400 bg-amber-500/15 border-amber-500/30" : "text-amber-700 bg-amber-50 border-amber-200";
      default:
        return darkMode ? "text-slate-300 bg-slate-800 border-slate-700" : "text-slate-700 bg-slate-50 border-slate-200";
    }
  };

  return (
    <div className="space-y-4" id="history-container">
      {/* Search Bar */}
      <div className="relative" id="history-search-bar">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search full ledger by repo, author, or title..."
          value={searchTerm}
          onChange={e => onSearchChange(e.target.value)}
          className={`w-full border rounded-xl py-2 pl-9 pr-4 text-xs font-sans focus:outline-none focus:border-indigo-500 ${
            darkMode
              ? "bg-slate-900 border-slate-800 text-slate-100 placeholder-slate-500"
              : "bg-white border-slate-200 text-slate-800 placeholder-slate-400"
          }`}
        />
      </div>

      {/* Verdict Filters + Export Actions */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex space-x-1" id="history-verdict-filters">
          {(["ALL", "APPROVE", "HOLD", "BLOCK"] as const).map(filter => {
            const isActive = verdictFilter === filter;
            let activeClass = darkMode
              ? "bg-indigo-600 text-white border-indigo-600"
              : "bg-slate-800 text-white border-slate-800";
            if (filter === "APPROVE") activeClass = "bg-emerald-600 text-white border-emerald-600";
            else if (filter === "HOLD") activeClass = "bg-amber-500 text-white border-amber-500";
            else if (filter === "BLOCK") activeClass = "bg-rose-600 text-white border-rose-600";

            return (
              <button
                key={filter}
                onClick={() => onVerdictFilterChange(filter)}
                className={`text-[9px] font-bold font-mono px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                  isActive
                    ? activeClass
                    : darkMode
                      ? "bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {filter === "ALL" ? "ALL" : filter === "APPROVE" ? "APPROVED" : filter === "HOLD" ? "HOLD" : "BLOCKED"}
              </button>
            );
          })}
        </div>

        <div className="flex items-center space-x-1">
          <a
            href="/api/reviews/export?format=json"
            download="aeml-audit-ledger.json"
            className={`text-[9px] font-mono font-bold px-2 py-1.5 rounded-lg border flex items-center space-x-1 ${
              darkMode
                ? "bg-slate-900 border-slate-800 text-slate-300 hover:border-indigo-500"
                : "bg-white border-slate-200 text-slate-600 hover:border-indigo-400"
            }`}
          >
            <Download className="h-3 w-3" />
            <span>JSON</span>
          </a>
          <a
            href="/api/reviews/export?format=csv"
            download="aeml-audit-ledger.csv"
            className={`text-[9px] font-mono font-bold px-2 py-1.5 rounded-lg border flex items-center space-x-1 ${
              darkMode
                ? "bg-slate-900 border-slate-800 text-slate-300 hover:border-indigo-500"
                : "bg-white border-slate-200 text-slate-600 hover:border-indigo-400"
            }`}
          >
            <Download className="h-3 w-3" />
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* History Stream */}
      <div className="space-y-3" id="history-scans-feed">
        <div className={`flex items-center justify-between pb-1 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
          <span className="flex items-center space-x-1.5">
            <History className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-wider">AEML Audit Ledger</span>
          </span>
          {pagination && (
            <span className="text-[10px] font-mono">{pagination.total} records</span>
          )}
        </div>

        {history.length === 0 ? (
          <div
            className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"} rounded-xl p-8 text-center border`}
            id="empty-history"
          >
            <p className="text-xs text-slate-400 font-sans">No code audits match your current filters.</p>
          </div>
        ) : (
          history.map(audit => (
            <div
              key={audit.id}
              onClick={() => setSelectedAudit(audit)}
              className={`${
                darkMode
                  ? "bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900"
                  : "bg-white border-slate-100 hover:border-slate-200"
              } rounded-xl p-4 border shadow-2xs transition-all cursor-pointer flex items-center justify-between`}
            >
              <div className="space-y-1.5 flex-1 pr-3">
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] font-mono font-bold text-slate-400">
                    {new Date(audit.timestamp).toLocaleDateString()}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded uppercase ${
                      darkMode ? "bg-slate-800 text-indigo-300" : "bg-indigo-50 text-indigo-600"
                    }`}
                  >
                    {audit.repo}
                  </span>
                </div>
                <h4 className={`text-sm font-bold leading-tight ${darkMode ? "text-white" : "text-slate-900"}`}>
                  {audit.title}
                </h4>
                <div className="flex items-center space-x-3 text-[10px] text-slate-400 font-sans">
                  <span>Author: {audit.author}</span>
                  <span>•</span>
                  <span>{audit.issues.length} Issues</span>
                </div>
              </div>

              <div className="flex flex-col items-end space-y-1 shrink-0">
                <span className={`text-[9px] font-bold font-mono px-2 py-0.5 rounded-full border uppercase ${getVerdictStyle(audit.verdict)}`}>
                  {audit.verdict}
                </span>
                <span className={`text-[10px] font-bold font-mono ${darkMode ? "text-slate-300" : "text-slate-700"}`}>
                  RISK: {audit.riskScore}/100
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination Controls */}
      {pagination && pagination.totalPages > 1 && onPageChange && (
        <div
          className={`flex items-center justify-between pt-4 border-t font-mono text-[11px] ${
            darkMode ? "border-slate-800" : "border-slate-200/70"
          }`}
          id="ledger-pagination-controls"
        >
          <button
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className={`px-3 py-1.5 border rounded-lg hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed transition-all font-semibold cursor-pointer ${
              darkMode
                ? "bg-slate-900 border-slate-800 text-slate-300"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Prev
          </button>
          <span className={darkMode ? "text-slate-400" : "text-slate-500"}>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            className={`px-3 py-1.5 border rounded-lg hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed transition-all font-semibold cursor-pointer ${
              darkMode
                ? "bg-slate-900 border-slate-800 text-slate-300"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Next
          </button>
        </div>
      )}

      {/* Detailed Audit Modal */}
      {selectedAudit && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-2xl w-full max-w-lg h-[85vh] flex flex-col overflow-hidden shadow-2xl border ${
              darkMode ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="bg-slate-950 text-white p-4 flex items-start justify-between border-b border-slate-800">
              <div className="space-y-0.5">
                <span className="text-[9px] font-mono text-indigo-400 font-bold uppercase tracking-wider">
                  Audit Record ID: {selectedAudit.id}
                </span>
                <h3 className="text-sm font-bold tracking-tight">{selectedAudit.title}</h3>
                <p className="text-[10px] text-slate-400 font-sans font-medium">
                  {selectedAudit.repo} • {new Date(selectedAudit.timestamp).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedAudit(null)}
                className="p-1 hover:bg-slate-800 text-slate-400 rounded-lg hover:text-white transition-all cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className={`p-4 space-y-4 overflow-y-auto flex-1 ${darkMode ? "bg-slate-900" : "bg-slate-50"}`}>
              <div
                className={`rounded-xl p-4 border shadow-3xs space-y-2 ${
                  darkMode ? "bg-slate-950 border-slate-800" : "bg-white border-slate-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-slate-400 font-mono uppercase tracking-wider font-bold">
                    Consensus Verdict
                  </span>
                  <span className={`text-xs font-bold font-mono ${darkMode ? "text-white" : "text-slate-700"}`}>
                    Risk: {selectedAudit.riskScore}/100
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded border uppercase ${getVerdictStyle(selectedAudit.verdict)}`}>
                    {selectedAudit.verdict}
                  </span>
                  {selectedAudit.analysisMode && (
                    <span className="text-[9px] font-mono text-slate-400 uppercase">{selectedAudit.analysisMode}</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 italic">"{selectedAudit.executiveSummary}"</p>
              </div>

              {(selectedAudit.violatedAdrs?.length || selectedAudit.incidentRegressions?.length || selectedAudit.blastRadius?.impactedRepos?.length) ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedAudit.violatedAdrs?.map(adr => (
                    <span key={adr} className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                      {adr}
                    </span>
                  ))}
                  {selectedAudit.incidentRegressions?.map(inc => (
                    <span key={inc} className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      {inc}
                    </span>
                  ))}
                  {selectedAudit.blastRadius?.impactedRepos?.map(dep => (
                    <span key={dep} className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      Impact: {dep}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="space-y-2.5">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">CTO Review Verdicts</h4>
                {[
                  { label: "Backend CTO", icon: Database, color: "text-blue-500", data: selectedAudit.backendCTO },
                  { label: "Security CTO", icon: Shield, color: "text-rose-500", data: selectedAudit.securityCTO },
                  { label: "Infrastructure CTO", icon: Cpu, color: "text-amber-500", data: selectedAudit.infrastructureCTO }
                ].map(role => {
                  const Icon = role.icon;
                  return (
                    <div
                      key={role.label}
                      className={`p-3 rounded-lg border space-y-1.5 ${
                        darkMode ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold flex items-center space-x-1.5 ${darkMode ? "text-slate-200" : "text-slate-800"}`}>
                          <Icon className={`h-3.5 w-3.5 ${role.color}`} />
                          <span>{role.label}</span>
                        </span>
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded border ${getVerdictStyle(role.data.verdict)}`}>
                          {role.data.verdict}
                        </span>
                      </div>
                      <p className={`text-[11px] font-sans ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                        {role.data.reasoning}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Static Analysis Findings</h4>
                <div className="space-y-2">
                  {selectedAudit.issues.map((issue, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border ${
                        darkMode ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-500 font-mono font-bold">
                          {issue.file}:{issue.line}
                        </span>
                        <span className={`text-[9px] font-bold font-mono px-1.5 py-0.2 rounded border ${getSeverityStyle(issue.severity)}`}>
                          {issue.severity}
                        </span>
                      </div>
                      <p className={`text-[11px] font-sans font-medium ${darkMode ? "text-slate-200" : "text-slate-800"}`}>
                        {issue.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div
              className={`p-3 border-t flex justify-end ${
                darkMode ? "bg-slate-950 border-slate-800" : "bg-slate-100 border-slate-200"
              }`}
            >
              <button
                onClick={() => setSelectedAudit(null)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-1.5 px-4 rounded-xl font-sans cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
