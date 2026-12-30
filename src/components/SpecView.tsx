import React, { useState, useEffect, useCallback } from "react";
import {
  Settings,
  Compass,
  ArrowRight,
  GitMerge,
  Database,
  Search,
  Plus,
  X,
  Lock
} from "lucide-react";
import type {
  MemorySearchResults,
  Repository,
  Severity,
  SeverityWeights,
  UserProfile
} from "../types";

interface SpecViewProps {
  severityWeights: SeverityWeights;
  repositories: Repository[];
  currentUser: UserProfile | null;
  onUpdateWeights: (weights: SeverityWeights) => Promise<void>;
  onNotify: (text: string, type?: "success" | "error" | "info") => void;
  darkMode?: boolean;
}

export default function SpecView({
  severityWeights,
  repositories,
  currentUser,
  onUpdateWeights,
  onNotify,
  darkMode = false
}: SpecViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<"all" | "adr" | "incident" | "ownership">("all");
  const [results, setResults] = useState<MemorySearchResults>({
    matchedPRs: [],
    matchedIncidents: [],
    matchedAdrs: [],
    matchedOwnerships: []
  });
  const [loading, setLoading] = useState(false);

  // Dynamic weights state
  const [lowWeight, setLowWeight] = useState(severityWeights.LOW);
  const [mediumWeight, setMediumWeight] = useState(severityWeights.MEDIUM);
  const [highWeight, setHighWeight] = useState(severityWeights.HIGH);
  const [criticalWeight, setCriticalWeight] = useState(severityWeights.CRITICAL);
  const [isSaving, setIsSaving] = useState(false);

  // Quick-add memory form state
  const [addMode, setAddMode] = useState<"none" | "adr" | "incident">("none");
  const [formRepo, setFormRepo] = useState(repositories[0]?.id || "auth-service");
  const [formTitle, setFormTitle] = useState("");
  const [formDetail, setFormDetail] = useState("");
  const [formRationale, setFormRationale] = useState("");
  const [formSeverity, setFormSeverity] = useState<Severity>("HIGH");
  const [submittingMemory, setSubmittingMemory] = useState(false);

  const canModifyWeights = currentUser?.permissions.includes("modify_weights") ?? false;
  const canManageMemory = currentUser?.permissions.includes("manage_memory") ?? false;

  useEffect(() => {
    setLowWeight(severityWeights.LOW);
    setMediumWeight(severityWeights.MEDIUM);
    setHighWeight(severityWeights.HIGH);
    setCriticalWeight(severityWeights.CRITICAL);
  }, [severityWeights]);

  const fetchMemory = useCallback(async (q: string) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/memory/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as MemorySearchResults;
        setResults(data);
      }
    } catch (err) {
      console.error("Failed to query memory:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchMemory(searchQuery);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery, fetchMemory]);

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    await onUpdateWeights({
      LOW: lowWeight,
      MEDIUM: mediumWeight,
      HIGH: highWeight,
      CRITICAL: criticalWeight
    });
    setIsSaving(false);
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDetail.trim()) {
      onNotify("Title and decision/description are required.", "error");
      return;
    }
    setSubmittingMemory(true);
    try {
      const endpoint = addMode === "adr" ? "/api/memory/adrs" : "/api/memory/incidents";
      const payload =
        addMode === "adr"
          ? { repo: formRepo, title: formTitle, decision: formDetail, rationale: formRationale }
          : { repo: formRepo, title: formTitle, severity: formSeverity, description: formDetail, resolution: formRationale };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Failed to save memory record.", "error");
        return;
      }
      onNotify(addMode === "adr" ? `Created ${data.adr.id}` : `Logged ${data.incident.id}`, "success");
      setFormTitle("");
      setFormDetail("");
      setFormRationale("");
      setAddMode("none");
      await fetchMemory(searchQuery);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify(msg, "error");
    } finally {
      setSubmittingMemory(false);
    }
  };

  const cardCls = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-100 text-slate-900";
  const inputCls = darkMode
    ? "bg-slate-950 border-slate-800 text-slate-100 placeholder-slate-500"
    : "bg-white border-slate-200 text-slate-900 placeholder-slate-400";

  return (
    <div className="space-y-6" id="spec-reference-container">
      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-2xl p-5 relative overflow-hidden shadow-md" id="spec-hero">
        <div className="absolute top-0 right-0 w-36 h-36 bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="flex items-center space-x-2 text-indigo-300 mb-1">
          <Compass className="h-4 w-4" />
          <span className="text-xs font-bold font-mono tracking-wider uppercase">Open Spec v0.2.0</span>
        </div>
        <h3 className="text-xl font-bold tracking-tight mb-1">AEML Design & Governance Framework</h3>
        <p className="text-xs text-slate-300">
          Configure severity multipliers, manage live ADRs and post-mortems, and inspect decision rules.
        </p>
      </div>

      {/* Dynamic Weight Configuration */}
      <div className={`${cardCls} rounded-xl p-4 border shadow-3xs space-y-3`} id="severity-weights-config">
        <div className={`flex items-center justify-between border-b pb-2 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
          <h4 className="text-xs font-bold uppercase tracking-wide flex items-center space-x-1.5 font-sans">
            <Settings className="h-4 w-4 text-indigo-500" />
            <span>Risk Assessment Weight Policy</span>
          </h4>
          {!canModifyWeights ? (
            <span className="text-[9px] font-mono text-amber-500 flex items-center space-x-1 font-bold">
              <Lock className="h-3 w-3" />
              <span>READ-ONLY</span>
            </span>
          ) : (
            <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400">
              RBAC OK
            </span>
          )}
        </div>

        <p className={`text-[11px] leading-relaxed font-sans ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
          Tune severity multipliers (1–100) used to normalize pull request risk scores:
        </p>

        <form onSubmit={handleSaveWeights} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "LOW Severity", value: lowWeight, set: setLowWeight },
              { label: "MEDIUM Severity", value: mediumWeight, set: setMediumWeight },
              { label: "HIGH Severity", value: highWeight, set: setHighWeight },
              { label: "CRITICAL Severity", value: criticalWeight, set: setCriticalWeight }
            ].map(item => (
              <div key={item.label}>
                <label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                  {item.label}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  disabled={!canModifyWeights}
                  value={item.value}
                  onChange={e => item.set(parseInt(e.target.value, 10) || 1)}
                  className={`w-full text-xs p-1.5 border rounded-lg focus:outline-none focus:border-indigo-500 font-mono disabled:opacity-50 ${inputCls}`}
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={isSaving || !canModifyWeights}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold py-2 rounded-xl transition-all shadow-xs cursor-pointer"
          >
            {isSaving ? "Saving Policy..." : canModifyWeights ? "Update Metric Weights" : "Requires VP or Security Lead Role"}
          </button>
        </form>
      </div>

      {/* Live Engineering Memory */}
      <div className={`${cardCls} rounded-xl p-4 border shadow-3xs space-y-4`} id="engineering-memory-section">
        <div className={`flex items-center justify-between border-b pb-2 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
          <h4 className="text-xs font-bold uppercase tracking-wide flex items-center space-x-1.5 font-sans">
            <Database className="h-4 w-4 text-emerald-500" />
            <span>Engineering Memory</span>
          </h4>
          {canManageMemory && (
            <div className="flex items-center space-x-1">
              <button
                onClick={() => setAddMode(addMode === "adr" ? "none" : "adr")}
                className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border flex items-center space-x-0.5 cursor-pointer ${
                  darkMode ? "border-indigo-500/40 text-indigo-300 bg-indigo-950/40" : "border-indigo-200 text-indigo-700 bg-indigo-50"
                }`}
              >
                <Plus className="h-2.5 w-2.5" />
                <span>ADR</span>
              </button>
              <button
                onClick={() => setAddMode(addMode === "incident" ? "none" : "incident")}
                className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border flex items-center space-x-0.5 cursor-pointer ${
                  darkMode ? "border-rose-500/40 text-rose-300 bg-rose-950/40" : "border-rose-200 text-rose-700 bg-rose-50"
                }`}
              >
                <Plus className="h-2.5 w-2.5" />
                <span>Incident</span>
              </button>
            </div>
          )}
        </div>

        {/* Inline ADR / Incident creation form */}
        {addMode !== "none" && (
          <form
            onSubmit={handleCreateMemory}
            className={`p-3 rounded-xl border space-y-2.5 ${
              darkMode ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase text-indigo-500">
                {addMode === "adr" ? "New Architectural Decision (ADR)" : "Log Post-Mortem Incident"}
              </span>
              <button type="button" onClick={() => setAddMode("none")} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={formRepo}
                onChange={e => setFormRepo(e.target.value)}
                className={`text-xs p-1.5 border rounded-lg font-mono ${inputCls}`}
              >
                {repositories.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.id}
                  </option>
                ))}
              </select>
              {addMode === "incident" && (
                <select
                  value={formSeverity}
                  onChange={e => setFormSeverity(e.target.value as Severity)}
                  className={`text-xs p-1.5 border rounded-lg font-mono ${inputCls}`}
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              )}
            </div>

            <input
              type="text"
              placeholder={addMode === "adr" ? "ADR title..." : "Incident title..."}
              value={formTitle}
              onChange={e => setFormTitle(e.target.value)}
              className={`w-full text-xs p-1.5 border rounded-lg ${inputCls}`}
            />
            <textarea
              rows={2}
              placeholder={addMode === "adr" ? "Decision rule..." : "What happened?"}
              value={formDetail}
              onChange={e => setFormDetail(e.target.value)}
              className={`w-full text-xs p-1.5 border rounded-lg ${inputCls}`}
            />
            <input
              type="text"
              placeholder={addMode === "adr" ? "Rationale (optional)" : "Resolution / prevention (optional)"}
              value={formRationale}
              onChange={e => setFormRationale(e.target.value)}
              className={`w-full text-xs p-1.5 border rounded-lg ${inputCls}`}
            />
            <button
              type="submit"
              disabled={submittingMemory}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold py-1.5 rounded-lg cursor-pointer"
            >
              {submittingMemory ? "Saving..." : addMode === "adr" ? "Save ADR" : "Record Incident"}
            </button>
          </form>
        )}

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search ADRs, incidents, owners, or PRs..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className={`w-full text-xs pl-9 pr-4 py-2 border rounded-lg focus:outline-none focus:border-indigo-500 transition-all font-sans ${inputCls}`}
          />
        </div>

        {/* Category Filters */}
        <div className="flex space-x-1">
          {[
            { id: "all", label: "All" },
            { id: "adr", label: "ADRs" },
            { id: "incident", label: "Incidents" },
            { id: "ownership", label: "Owners" }
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedFilter(cat.id as typeof selectedFilter)}
              className={`px-2.5 py-1 text-[10px] rounded-lg font-mono font-medium transition-all cursor-pointer ${
                selectedFilter === cat.id
                  ? darkMode
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-900 text-white"
                  : darkMode
                    ? "bg-slate-950 text-slate-400 hover:bg-slate-800 border border-slate-800"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Memory Results */}
        {loading ? (
          <div className="text-center py-6 text-slate-400 text-xs font-mono">Loading memory index...</div>
        ) : (
          <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1" id="memory-search-results">
            {(selectedFilter === "all" || selectedFilter === "ownership") && results.matchedOwnerships.length > 0 && (
              <div className="space-y-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  Service Ownership & Dependencies
                </span>
                {results.matchedOwnerships.map(s => (
                  <div
                    key={s.repo}
                    className={`p-3 border rounded-lg space-y-1 ${
                      darkMode ? "bg-slate-950 border-slate-800" : "bg-slate-50/60 border-slate-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`font-mono text-xs font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>
                        {s.repo}
                      </span>
                      <span
                        className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          s.criticality === "CRITICAL"
                            ? "bg-rose-500/15 text-rose-400"
                            : s.criticality === "HIGH"
                              ? "bg-amber-500/15 text-amber-400"
                              : "bg-blue-500/15 text-blue-400"
                        }`}
                      >
                        {s.criticality}
                      </span>
                    </div>
                    <span className={`text-[10px] block ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                      Owner: {s.teamOwner}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono block">
                      Deps: {s.dependencies.join(", ") || "None"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {(selectedFilter === "all" || selectedFilter === "adr") && results.matchedAdrs.length > 0 && (
              <div className="space-y-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  Architectural Decisions (ADRs)
                </span>
                {results.matchedAdrs.map(adr => (
                  <div
                    key={adr.id}
                    className={`p-3 border rounded-lg space-y-1 ${
                      darkMode ? "bg-indigo-950/20 border-indigo-900/40" : "bg-indigo-50/40 border-indigo-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="bg-indigo-500/20 text-indigo-400 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded">
                        {adr.id}
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono">{adr.repo}</span>
                    </div>
                    <h5 className={`text-xs font-bold font-sans ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {adr.title}
                    </h5>
                    <p className={`text-[10px] leading-normal ${darkMode ? "text-slate-300" : "text-slate-700"}`}>
                      {adr.decision}
                    </p>
                    <p className="text-[9px] text-slate-400 italic">Rationale: {adr.rationale}</p>
                  </div>
                ))}
              </div>
            )}

            {(selectedFilter === "all" || selectedFilter === "incident") && results.matchedIncidents.length > 0 && (
              <div className="space-y-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  Post-Mortem Incident Log
                </span>
                {results.matchedIncidents.map(inc => (
                  <div
                    key={inc.id}
                    className={`p-3 border rounded-lg space-y-1 ${
                      darkMode ? "bg-rose-950/20 border-rose-900/40" : "bg-rose-50/40 border-rose-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="bg-rose-500/20 text-rose-400 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded">
                        {inc.id}
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono">{inc.repo}</span>
                    </div>
                    <h5 className={`text-xs font-bold font-sans ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {inc.title}
                    </h5>
                    <p className={`text-[10px] font-sans leading-normal ${darkMode ? "text-rose-300" : "text-rose-700"}`}>
                      {inc.description}
                    </p>
                    <p
                      className={`text-[9px] border p-1.5 rounded font-mono ${
                        darkMode ? "bg-slate-950 border-slate-800 text-slate-300" : "bg-white/80 border-slate-100 text-slate-600"
                      }`}
                    >
                      Fix: {inc.resolution}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {searchQuery.trim() !== "" && results.matchedPRs.length > 0 && (
              <div className="space-y-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  Precedent PR Reviews
                </span>
                {results.matchedPRs.map(pr => (
                  <div
                    key={pr.id}
                    className={`p-3 border rounded-lg space-y-1 ${
                      darkMode ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          pr.verdict === "APPROVE"
                            ? "bg-emerald-500/20 text-emerald-400"
                            : pr.verdict === "HOLD"
                              ? "bg-amber-500/20 text-amber-400"
                              : "bg-rose-500/20 text-rose-400"
                        }`}
                      >
                        {pr.verdict}
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono">{pr.repo}</span>
                    </div>
                    <h5 className={`text-xs font-bold font-sans ${darkMode ? "text-white" : "text-slate-900"}`}>
                      {pr.title}
                    </h5>
                    <p className="text-[10px] text-slate-400">{pr.executiveSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Decision Synthesis Flow */}
      <div className={`${cardCls} rounded-xl p-4 border shadow-3xs space-y-3`} id="spec-synthesis-flow">
        <h4 className="text-xs font-bold uppercase tracking-wide flex items-center space-x-1.5">
          <GitMerge className="h-4 w-4 text-indigo-500" />
          <span>Synthesis Decision Hierarchy</span>
        </h4>
        <div className="space-y-2 pt-1 font-mono text-[10px]" id="synthesis-priority-tree">
          <div className={`border rounded-lg p-2 flex items-center justify-between ${darkMode ? "bg-rose-950/20 border-rose-900/40" : "bg-rose-50 border-rose-100"}`}>
            <span className={`font-semibold ${darkMode ? "text-rose-300" : "text-rose-800"}`}>1. ANY Role = BLOCK</span>
            <ArrowRight className="h-3 w-3 text-rose-400" />
            <span className="bg-rose-500 text-white font-bold px-2 py-0.5 rounded uppercase">BLOCK</span>
          </div>
          <div className={`border rounded-lg p-2 flex items-center justify-between ${darkMode ? "bg-amber-950/20 border-amber-900/40" : "bg-amber-50 border-amber-100"}`}>
            <span className={`font-semibold ${darkMode ? "text-amber-300" : "text-amber-800"}`}>2. ANY Role = HOLD</span>
            <ArrowRight className="h-3 w-3 text-amber-400" />
            <span className="bg-amber-500 text-white font-bold px-2 py-0.5 rounded uppercase">HOLD</span>
          </div>
          <div className={`border rounded-lg p-2 flex items-center justify-between ${darkMode ? "bg-emerald-950/20 border-emerald-900/40" : "bg-emerald-50 border-emerald-100"}`}>
            <span className={`font-semibold ${darkMode ? "text-emerald-300" : "text-emerald-800"}`}>3. ALL Roles = APPROVE</span>
            <ArrowRight className="h-3 w-3 text-emerald-400" />
            <span className="bg-emerald-500 text-white font-bold px-2 py-0.5 rounded uppercase">APPROVE</span>
          </div>
        </div>
      </div>

      {/* Synced Roadmap Summary */}
      <div className="space-y-3" id="spec-roadmap">
        <h4 className={`text-xs font-bold uppercase tracking-widest border-b pb-1 ${darkMode ? "text-slate-400 border-slate-800" : "text-slate-400 border-slate-200"}`}>
          Roadmap Milestones
        </h4>
        <div className={`space-y-4 pl-2 border-l-2 ${darkMode ? "border-slate-800" : "border-slate-200"}`} id="spec-timeline">
          <div className="relative pl-4">
            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
            <span className="text-[10px] text-emerald-500 font-mono font-bold uppercase block">P0–P1 • Completed</span>
            <h5 className={`text-xs font-bold mt-0.5 ${darkMode ? "text-white" : "text-slate-900"}`}>
              Atomic Store, Diff Parser, Blast Radius & RBAC
            </h5>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              Live ADR/incident correlation, audited overrides, dynamic alerts, and Gemini/offline council reviews.
            </p>
          </div>
          <div className="relative pl-4">
            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
            <span className="text-[10px] text-emerald-500 font-mono font-bold uppercase block">P2 • Core Complete</span>
            <h5 className={`text-xs font-bold mt-0.5 ${darkMode ? "text-white" : "text-slate-900"}`}>
              Unit Tests & Hardened CI/CD Gatekeeper
            </h5>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              Automated `node:test` suite wired into CI and least-privilege GitHub Action comments.
            </p>
          </div>
          <div className="relative pl-4">
            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-indigo-500 border-2 border-white animate-pulse" />
            <span className="text-[10px] text-indigo-400 font-mono font-bold uppercase block">P3 • Next Up</span>
            <h5 className={`text-xs font-bold mt-0.5 ${darkMode ? "text-white" : "text-slate-900"}`}>
              Live Webhooks, Cloud DB & Plugin Council
            </h5>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              See ROADMAP.md for GitHub/GitLab webhook ingestion, Firestore/Postgres adapter, and Playwright E2E plans.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
