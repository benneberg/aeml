import React, { useState } from "react";
import {
  GitPullRequest,
  User,
  Calendar,
  Terminal,
  CheckCircle2,
  AlertOctagon,
  ArrowLeft,
  Clock,
  FileCode,
  ChevronRight,
  Sparkles,
  Database,
  Cpu,
  Shield,
  Lock
} from "lucide-react";
import type { PullRequest, PullRequestDecision, Repository, UserProfile } from "../types";

interface PullRequestViewProps {
  prs: PullRequest[];
  repositories: Repository[];
  currentUser: UserProfile | null;
  onTriggerAnalysis: (prId: string) => Promise<void>;
  onTriggerCustomAnalysis: (customPrId: string, title: string, repo: string, diff: string) => Promise<void>;
  onOverrideVerdict: (prId: string, status: string, reason: string) => Promise<boolean>;
  onNotify: (text: string, type?: "success" | "error" | "info") => void;
  analysisResult: PullRequestDecision | null;
  loadingPrId: string | null;
  onBackToDashboard: () => void;
  darkMode?: boolean;
}

export default function PullRequestView({
  prs,
  repositories,
  currentUser,
  onTriggerAnalysis,
  onTriggerCustomAnalysis,
  onOverrideVerdict,
  onNotify,
  analysisResult,
  loadingPrId,
  onBackToDashboard,
  darkMode = false
}: PullRequestViewProps) {
  const [selectedPrId, setSelectedPrId] = useState<string | null>(null);
  const [virtualPr, setVirtualPr] = useState<PullRequest | null>(null);
  const [activeRoleTab, setActiveRoleTab] = useState<"backend" | "security" | "infrastructure">("backend");
  const [showFullDiff, setShowFullDiff] = useState(false);

  // Override panel state
  const [showOverrideForm, setShowOverrideForm] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [isOverriding, setIsOverriding] = useState(false);

  // Custom scanner form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [customRepo, setCustomRepo] = useState(repositories[0]?.id || "auth-service");
  const [customTitle, setCustomTitle] = useState("OAuth2 cryptographic validation middleware");
  const [customDiff, setCustomDiff] = useState("");

  const canOverride = currentUser?.permissions.includes("override_block") ?? false;

  const selectedPr =
    selectedPrId === virtualPr?.id
      ? virtualPr
      : prs.find(p => p.id === selectedPrId) || null;

  // Vulnerability templates
  const jwtBypassDiff = `diff --git a/src/middleware/auth.ts b/src/middleware/auth.ts
index c6b9f2d..a82bc19 100644
--- a/src/middleware/auth.ts
+++ b/src/middleware/auth.ts
@@ -12,4 +12,7 @@ export async function validateToken(req: Request, res: Response, next: NextFunct
+    if (process.env.NODE_ENV === 'development') {
+        req.user = jwt.decode(token);
+        return next();
+    }`;

  const sqlInjectionDiff = `diff --git a/src/db/pool.ts b/src/db/pool.ts
index f1b3e1a..e2d9b2b 100644
--- a/src/db/pool.ts
+++ b/src/db/pool.ts
@@ -8,2 +8,9 @@ export const dbPool = new Pool({
+  max: 500,
 });
+export async function fetchAllUserInvoices(userId: string) {
+  const query = "SELECT * FROM invoices WHERE user_id = " + userId;
+  const client = await dbPool.connect();
+  const res = await client.query(query);
+  client.release();
+  return res.rows;
+}`;

  const safeQueueDiff = `diff --git a/src/dispatch.ts b/src/dispatch.ts
index e234a5d..f82b71a 100644
--- a/src/dispatch.ts
+++ b/src/dispatch.ts
@@ -3,2 +3,4 @@ export async function dispatchAlert(message: string, userId: string) {
+  const queuePayload = JSON.stringify({ message, userId, timestamp: new Date() });
+  await queueClient.send('alerts-queue', queuePayload);`;

  const handlePrClick = async (pr: PullRequest) => {
    setVirtualPr(null);
    setSelectedPrId(pr.id);
    setShowFullDiff(false);
    setShowOverrideForm(false);
    setOverrideReason("");
    if (!analysisResult || analysisResult.prId !== pr.id) {
      await onTriggerAnalysis(pr.id);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDiff.trim()) {
      onNotify("Paste a git diff or code snippet to analyze.", "error");
      return;
    }
    const newId = "custom-" + Date.now().toString().slice(-4);
    const createdVirtual: PullRequest = {
      id: newId,
      title: customTitle.trim() || "Sandbox Inspection Diff",
      repo: customRepo,
      author: currentUser?.username || "developer.local",
      createdAt: new Date().toISOString(),
      status: "UNDER_REVIEW",
      diff: customDiff
    };
    setVirtualPr(createdVirtual);
    setSelectedPrId(newId);
    setIsFormOpen(false);
    setShowOverrideForm(false);
    await onTriggerCustomAnalysis(newId, createdVirtual.title, customRepo, customDiff);
  };

  const handleConfirmOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPr || virtualPr?.id === selectedPr.id) return;
    if (overrideReason.trim().length < 5) {
      onNotify("Enter a justification (at least 5 characters) for the audit log.", "error");
      return;
    }
    setIsOverriding(true);
    const ok = await onOverrideVerdict(selectedPr.id, "APPROVED", overrideReason.trim());
    setIsOverriding(false);
    if (ok) {
      setShowOverrideForm(false);
      setOverrideReason("");
    }
  };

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

  const cardCls = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-100 text-slate-900";
  const inputCls = darkMode
    ? "bg-slate-950 border-slate-800 text-slate-100 placeholder-slate-500"
    : "bg-white border-slate-200 text-slate-900 placeholder-slate-400";

  if (selectedPr) {
    const isCurrentPrLoading = loadingPrId === selectedPr.id;
    const report = !isCurrentPrLoading && analysisResult?.prId === selectedPr.id ? analysisResult : null;
    const isSandboxPr = virtualPr?.id === selectedPr.id;

    const activeRoleData = report
      ? activeRoleTab === "backend"
        ? { title: "Backend CTO Verdict", icon: Database, color: "text-blue-500 bg-blue-500/10", data: report.backendCTO }
        : activeRoleTab === "security"
          ? { title: "Security CTO Verdict", icon: Shield, color: "text-rose-500 bg-rose-500/10", data: report.securityCTO }
          : { title: "Infrastructure CTO Verdict", icon: Cpu, color: "text-amber-500 bg-amber-500/10", data: report.infrastructureCTO }
      : null;

    return (
      <div className="space-y-5" id="pr-detail-view">
        {/* Nav Header */}
        <div className={`flex items-center space-x-3 pb-3 border-b ${darkMode ? "border-slate-800" : "border-slate-100"}`} id="pr-nav-header">
          <button
            onClick={() => {
              setSelectedPrId(null);
              setVirtualPr(null);
            }}
            className={`p-1.5 rounded-lg transition-all cursor-pointer ${
              darkMode ? "hover:bg-slate-800 text-slate-300" : "hover:bg-slate-100 text-slate-500"
            }`}
            title="Back to PR Queue"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase font-semibold">
              {isSandboxPr ? "Sandbox Scan" : `Pull Request #${selectedPr.id}`}
            </span>
            <h3 className={`text-base font-bold leading-tight truncate ${darkMode ? "text-white" : "text-slate-900"}`}>
              {selectedPr.repo}
            </h3>
          </div>
          <button
            onClick={onBackToDashboard}
            className="text-[10px] font-mono text-indigo-500 hover:underline cursor-pointer shrink-0"
          >
            Dashboard
          </button>
        </div>

        {/* Metadata Card */}
        <div className={`${cardCls} rounded-xl p-4 border shadow-3xs`} id="pr-meta-card">
          <div className="flex items-start space-x-2">
            <span className="p-1.5 bg-indigo-500/10 text-indigo-500 rounded-md shrink-0">
              <GitPullRequest className="h-4 w-4" />
            </span>
            <div className="space-y-1.5 flex-1 min-w-0">
              <h4 className={`text-sm font-bold leading-tight font-sans ${darkMode ? "text-white" : "text-slate-900"}`}>
                {selectedPr.title}
              </h4>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-400 text-[11px] font-sans">
                <span className="flex items-center space-x-1">
                  <User className="h-3 w-3" />
                  <span className={`font-medium ${darkMode ? "text-slate-200" : "text-slate-700"}`}>{selectedPr.author}</span>
                </span>
                <span>•</span>
                <span className="flex items-center space-x-1">
                  <Calendar className="h-3 w-3" />
                  <span>{new Date(selectedPr.createdAt).toLocaleDateString()}</span>
                </span>
                <span className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded border ${getVerdictStyle(selectedPr.status)}`}>
                  {selectedPr.status}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {isCurrentPrLoading && (
          <div
            className="bg-slate-900 text-slate-300 rounded-xl p-6 border border-slate-800 text-center space-y-4 shadow-lg"
            id="aeml-evaluator-loader"
          >
            <div className="flex justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-400 border-t-transparent" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-mono text-indigo-400 font-bold uppercase tracking-widest">
                AEML Review Pipeline Active
              </p>
              <h4 className="text-sm font-bold text-white">Consulting CTO Review Council...</h4>
              <p className="text-[10px] text-slate-400 italic">
                Parsing unified diff, correlating ADRs & incidents, calculating blast radius
              </p>
            </div>
          </div>
        )}

        {/* Evaluation Report */}
        {report && (
          <div className="space-y-5" id="aeml-report-outcome">
            {/* Consolidated Verdict & Risk Gauge */}
            <div className={`${cardCls} rounded-xl p-5 border shadow-md flex items-center justify-between space-x-4`} id="verdict-score-card">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase font-semibold">
                    Governance Verdict
                  </span>
                  {report.analysisMode && (
                    <span className="text-[9px] font-mono text-slate-400 uppercase">{report.analysisMode}</span>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  <span className={`text-base font-bold font-mono px-3 py-1 rounded-lg border-2 uppercase ${getVerdictStyle(report.verdict)}`}>
                    {report.verdict}
                  </span>
                  {report.verdict === "BLOCK" && (
                    <span className="text-xs font-bold text-rose-500 flex items-center space-x-1">
                      <AlertOctagon className="h-4 w-4" />
                      <span>Merge Blocked</span>
                    </span>
                  )}
                  {report.verdict === "HOLD" && (
                    <span className="text-xs font-bold text-amber-500 flex items-center space-x-1">
                      <Clock className="h-4 w-4" />
                      <span>Release Hold</span>
                    </span>
                  )}
                  {report.verdict === "APPROVE" && (
                    <span className="text-xs font-bold text-emerald-500 flex items-center space-x-1">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Ready</span>
                    </span>
                  )}
                </div>
                <p className={`text-xs pt-1 font-sans italic leading-relaxed ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                  "{report.executiveSummary}"
                </p>
              </div>

              <div className="flex flex-col items-center shrink-0" id="risk-score-gauge">
                <div className="relative flex items-center justify-center">
                  <svg className="w-16 h-16 transform -rotate-90">
                    <circle cx="32" cy="32" r="28" stroke={darkMode ? "#1e293b" : "#f1f5f9"} strokeWidth="6" fill="transparent" />
                    <circle
                      cx="32"
                      cy="32"
                      r="28"
                      stroke={report.riskScore > 70 ? "#ef4444" : report.riskScore > 30 ? "#f59e0b" : "#10b981"}
                      strokeWidth="6"
                      fill="transparent"
                      strokeDasharray={2 * Math.PI * 28}
                      strokeDashoffset={2 * Math.PI * 28 * (1 - report.riskScore / 100)}
                    />
                  </svg>
                  <span className={`absolute text-sm font-extrabold font-mono ${darkMode ? "text-white" : "text-slate-800"}`}>
                    {report.riskScore}
                  </span>
                </div>
                <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider mt-1">Risk</span>
              </div>
            </div>

            {/* Blast Radius, Violated ADRs, & Incident Regressions */}
            {(report.violatedAdrs?.length || report.incidentRegressions?.length || report.blastRadius?.impactedRepos?.length) ? (
              <div className={`${cardCls} rounded-xl p-3.5 border space-y-2`}>
                <span className="text-[9px] font-mono uppercase tracking-wider font-bold text-slate-400 block">
                  Memory Correlation & Blast Radius
                </span>
                {report.blastRadius && (
                  <p className={`text-[11px] ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                    {report.blastRadius.summary} ({report.blastRadius.riskMultiplier}× multiplier)
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {report.violatedAdrs?.map(adr => (
                    <span key={adr} className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                      ADR: {adr}
                    </span>
                  ))}
                  {report.incidentRegressions?.map(inc => (
                    <span key={inc} className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      Regression: {inc}
                    </span>
                  ))}
                  {report.blastRadius?.impactedRepos?.map(dep => (
                    <span key={dep} className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      Downstream: {dep}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Role Reviewer Council */}
            <div className="space-y-3" id="role-reviewer-council">
              <div className={`flex items-center justify-between border-b pb-1 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Role Reviewer Council</h4>
                <span className="text-[10px] text-indigo-500 font-semibold font-mono flex items-center space-x-1">
                  <Sparkles className="h-3 w-3" />
                  <span>3 Roles</span>
                </span>
              </div>

              <div className={`${darkMode ? "bg-slate-900 border border-slate-800" : "bg-slate-100"} p-1 rounded-xl grid grid-cols-3 gap-1`} id="role-tab-buttons">
                {[
                  { id: "backend", label: "Backend" },
                  { id: "security", label: "Security" },
                  { id: "infrastructure", label: "Infra" }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveRoleTab(tab.id as typeof activeRoleTab)}
                    className={`py-2 rounded-lg text-xs font-semibold font-sans transition-all text-center cursor-pointer ${
                      activeRoleTab === tab.id
                        ? darkMode
                          ? "bg-slate-800 text-indigo-400 shadow-xs"
                          : "bg-white text-indigo-600 shadow-xs"
                        : darkMode
                          ? "text-slate-400 hover:text-white"
                          : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeRoleData && (
                <div className={`${cardCls} rounded-xl p-4 border space-y-3`} id="role-review-details">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className={`p-1.5 rounded-lg ${activeRoleData.color}`}>
                        <activeRoleData.icon className="h-4 w-4" />
                      </span>
                      <h5 className={`text-sm font-bold ${darkMode ? "text-white" : "text-slate-800"}`}>
                        {activeRoleData.title}
                      </h5>
                    </div>
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${getVerdictStyle(activeRoleData.data.verdict)}`}>
                      {activeRoleData.data.verdict}
                    </span>
                  </div>

                  <p className={`text-xs leading-relaxed p-3 rounded-lg border ${darkMode ? "bg-slate-950 border-slate-800 text-slate-300" : "bg-slate-50 border-slate-100 text-slate-600"}`}>
                    {activeRoleData.data.reasoning}
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Concerns</span>
                      {activeRoleData.data.concerns.length === 0 ? (
                        <span className="text-xs text-slate-500 italic block">None flagged.</span>
                      ) : (
                        <ul className="space-y-1 list-disc list-inside">
                          {activeRoleData.data.concerns.map((c, idx) => (
                            <li key={idx} className={`text-[11px] font-sans ${darkMode ? "text-slate-300" : "text-slate-700"}`}>
                              {c}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Actions</span>
                      {activeRoleData.data.suggestedActions.length === 0 ? (
                        <span className="text-xs text-slate-500 italic block">None required.</span>
                      ) : (
                        <ul className="space-y-1 list-disc list-inside">
                          {activeRoleData.data.suggestedActions.map((a, idx) => (
                            <li key={idx} className={`text-[11px] font-sans font-medium ${darkMode ? "text-indigo-300" : "text-indigo-700"}`}>
                              {a}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className={`flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t font-mono ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
                    <span>Confidence</span>
                    <span className={`font-bold ${darkMode ? "text-slate-200" : "text-slate-700"}`}>
                      {activeRoleData.data.confidence}%
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Static Findings Feed */}
            <div className="space-y-3" id="ast-issues-feed">
              <div className={`flex items-center justify-between border-b pb-1 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Static Findings</h4>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700"}`}>
                  {report.issues.length} Identified
                </span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {report.issues.map((issue, idx) => (
                  <div key={idx} className={`${cardCls} rounded-lg p-3 border shadow-3xs`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] text-slate-400 font-mono font-bold">
                        {issue.file}:{issue.line}
                      </span>
                      <span className={`text-[9px] font-bold font-mono px-1.5 py-0.2 rounded-sm border ${getSeverityStyle(issue.severity)}`}>
                        {issue.severity}
                      </span>
                    </div>
                    <p className={`text-xs font-sans font-medium mb-1 ${darkMode ? "text-slate-200" : "text-slate-800"}`}>
                      {issue.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-400 font-mono">
                      <span>{issue.source}</span>
                      <span>•</span>
                      <span>{issue.category}</span>
                      {issue.adrRef && <span className="text-indigo-400 font-bold">{issue.adrRef}</span>}
                      {issue.incidentRef && <span className="text-rose-400 font-bold">{issue.incidentRef}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Code Diff Display */}
            <div className="bg-slate-950 text-white rounded-xl overflow-hidden shadow-md border border-slate-800" id="pr-diff-block">
              <div className="bg-slate-900 px-4 py-2.5 flex items-center justify-between border-b border-slate-800">
                <span className="text-xs font-mono text-slate-400 flex items-center space-x-1.5">
                  <FileCode className="h-4 w-4 text-slate-400" />
                  <span>Git Diff Viewer</span>
                </span>
                <button
                  onClick={() => setShowFullDiff(!showFullDiff)}
                  className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold uppercase tracking-wider cursor-pointer"
                >
                  {showFullDiff ? "Collapse" : "Expand Diff"}
                </button>
              </div>
              <div className={`overflow-x-auto text-xs font-mono p-4 ${showFullDiff ? "max-h-none" : "max-h-48"}`}>
                <pre className="text-slate-300 select-all leading-relaxed">
                  {selectedPr.diff.split("\n").map((line, i) => {
                    let lineClass = "text-slate-300";
                    if (line.startsWith("+") && !line.startsWith("+++")) lineClass = "text-emerald-400 bg-emerald-950/40 px-1";
                    if (line.startsWith("-") && !line.startsWith("---")) lineClass = "text-rose-400 bg-rose-950/40 px-1";
                    if (line.startsWith("@@")) lineClass = "text-cyan-400 bg-slate-900 px-1 py-0.5";
                    return (
                      <div key={i} className={lineClass}>
                        {line}
                      </div>
                    );
                  })}
                </pre>
              </div>
            </div>

            {/* Audited Enforcement Override */}
            {!isSandboxPr && (
              <div className={`${cardCls} rounded-xl p-4 border shadow-sm space-y-3`} id="pr-enforcement-panel">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className={`text-xs font-bold uppercase tracking-wide ${darkMode ? "text-white" : "text-slate-900"}`}>
                      Audited Gate Override
                    </h4>
                    <p className="text-[10px] text-slate-400">
                      Requires VP or Security Lead role and written justification
                    </p>
                  </div>
                  {!canOverride && (
                    <span className="text-[9px] font-mono text-amber-500 flex items-center space-x-1 font-bold">
                      <Lock className="h-3 w-3" />
                      <span>RESTRICTED</span>
                    </span>
                  )}
                </div>

                {showOverrideForm ? (
                  <form onSubmit={handleConfirmOverride} className="space-y-2">
                    <textarea
                      rows={2}
                      value={overrideReason}
                      onChange={e => setOverrideReason(e.target.value)}
                      placeholder="Document justification for overriding this governance decision..."
                      className={`w-full text-xs p-2 border rounded-lg font-sans focus:outline-none focus:border-indigo-500 ${inputCls}`}
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={isOverriding}
                        className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        {isOverriding ? "Logging Override..." : "Confirm Audited Override"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowOverrideForm(false)}
                        className={`border py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          darkMode ? "border-slate-700 text-slate-300" : "border-slate-200 text-slate-700"
                        }`}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex gap-2">
                    <button
                      disabled={!canOverride || selectedPr.status === "APPROVED"}
                      onClick={() => setShowOverrideForm(true)}
                      className="flex-1 bg-slate-900 dark:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed text-white py-2 px-3 rounded-lg text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
                    >
                      {selectedPr.status === "APPROVED" ? "Already Approved" : "Override to APPROVED"}
                    </button>
                    <button
                      className={`border py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        darkMode ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                      onClick={() => setSelectedPrId(null)}
                    >
                      Close
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4" id="prs-list-view">
      <div className={`flex items-center justify-between pb-2 border-b ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
        <div>
          <h3 className={`text-sm font-bold ${darkMode ? "text-slate-200" : "text-slate-800"}`}>Review Pull Requests</h3>
          <p className="text-[10px] text-slate-400">Select active branch updates or scan custom diffs</p>
        </div>
        <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${darkMode ? "bg-indigo-950 text-indigo-300" : "bg-indigo-50 text-indigo-600"}`}>
          {prs.length} Listed
        </span>
      </div>

      {/* Custom Scan Trigger Card */}
      <div className={`${cardCls} rounded-xl p-4 border space-y-3 shadow-3xs`} id="custom-scanner-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-indigo-500/10 text-indigo-500 rounded-lg">
              <Terminal className="h-4 w-4" />
            </span>
            <div>
              <h4 className={`text-xs font-bold uppercase tracking-wide ${darkMode ? "text-white" : "text-slate-900"}`}>
                Diff Sandbox Scanner
              </h4>
              <p className="text-[10px] text-slate-400 font-sans">Evaluate custom patches with the council</p>
            </div>
          </div>
          <button
            onClick={() => setIsFormOpen(!isFormOpen)}
            className="text-xs font-bold text-indigo-500 hover:underline font-sans cursor-pointer"
          >
            {isFormOpen ? "Close" : "Launch"}
          </button>
        </div>

        {isFormOpen && (
          <form
            onSubmit={handleCustomSubmit}
            className={`space-y-3 pt-2 border-t ${darkMode ? "border-slate-800" : "border-slate-200/60"}`}
            id="custom-scan-form"
          >
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mb-1">Repository</label>
                <select
                  value={customRepo}
                  onChange={e => setCustomRepo(e.target.value)}
                  className={`w-full border rounded-lg p-1.5 text-xs font-sans focus:outline-none ${inputCls}`}
                >
                  {repositories.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mb-1">Title</label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={e => setCustomTitle(e.target.value)}
                  className={`w-full border rounded-lg p-1.5 text-xs font-sans focus:outline-none ${inputCls}`}
                  placeholder="e.g. JWT refactor"
                />
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block">Templates</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCustomRepo("auth-service");
                    setCustomTitle("OAuth2 Token Validation bypass in dev");
                    setCustomDiff(jwtBypassDiff);
                  }}
                  className="bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-[10px] font-semibold px-2.5 py-1 rounded border border-rose-500/30 cursor-pointer"
                >
                  JWT Bypass
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomRepo("billing-service");
                    setCustomTitle("Pool expansion & raw SQL query");
                    setCustomDiff(sqlInjectionDiff);
                  }}
                  className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 text-[10px] font-semibold px-2.5 py-1 rounded border border-amber-500/30 cursor-pointer"
                >
                  SQLi & Pool
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomRepo("notification-hub");
                    setCustomTitle("Standard queue dispatch");
                    setCustomDiff(safeQueueDiff);
                  }}
                  className="bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 text-[10px] font-semibold px-2.5 py-1 rounded border border-emerald-500/30 cursor-pointer"
                >
                  Safe Queue
                </button>
              </div>
            </div>

            <textarea
              value={customDiff}
              onChange={e => setCustomDiff(e.target.value)}
              rows={5}
              className={`w-full border rounded-xl p-2.5 text-[11px] font-mono focus:outline-none focus:border-indigo-500 ${inputCls}`}
              placeholder="Paste unified git diff or code snippet here..."
            />

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
            >
              Submit Diff to Council
            </button>
          </form>
        )}
      </div>

      {/* PR Queue List */}
      <div className="space-y-3">
        {prs.map(pr => (
          <div
            key={pr.id}
            onClick={() => handlePrClick(pr)}
            className={`rounded-xl p-4 border transition-all cursor-pointer flex items-center justify-between ${
              darkMode
                ? "bg-slate-900 border-slate-800 hover:border-slate-700"
                : "bg-white border-slate-100 shadow-2xs hover:border-indigo-100"
            }`}
          >
            <div className="space-y-1.5 flex-1 pr-3">
              <div className="flex items-center space-x-2">
                <span className="text-xs text-indigo-500 font-mono font-bold">#{pr.id}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                    darkMode ? "bg-slate-950 border-slate-800 text-slate-400" : "bg-slate-50 border-slate-100 text-slate-500"
                  }`}
                >
                  {pr.repo}
                </span>
              </div>
              <h4 className={`text-sm font-bold leading-tight tracking-tight ${darkMode ? "text-white" : "text-slate-900"}`}>
                {pr.title}
              </h4>
              <div className="flex items-center space-x-2 text-[10px] text-slate-500">
                <span>By {pr.author}</span>
                <span>•</span>
                <span>{new Date(pr.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="flex flex-col items-end space-y-2 shrink-0">
              <span className={`text-[9px] font-bold font-mono px-2 py-0.5 rounded-full border uppercase ${getVerdictStyle(pr.status)}`}>
                {pr.status}
              </span>
              <span className="text-indigo-500 text-xs font-semibold flex items-center space-x-0.5">
                <span>Audit</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
