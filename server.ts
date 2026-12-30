import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import type {
  ArchitecturalDecision,
  IncidentHistory,
  PullRequest,
  PullRequestDecision,
  Repository,
  Severity,
  SeverityWeights,
  SystemAlert,
  TrendPoint,
  UserProfile
} from "./src/types";
import { engineeringMemory } from "./server/engineeringMemory";
import {
  calculateRiskScore,
  DEFAULT_SEVERITY_WEIGHTS,
  roleReviewEngine,
  synthesizeVerdict
} from "./server/roleReviewEngine";
import { persistenceAdapter } from "./server/persistenceAdapter";

dotenv.config();

const app = express();
app.use(express.json({ limit: "2mb" }));
const PORT = 3000;

// Initialize Gemini API client server-side when configured
const aiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (aiKey && aiKey !== "MY_GEMINI_API_KEY") {
  try {
    ai = new GoogleGenAI({
      apiKey: aiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    console.log("AEML: Gemini API initialized server-side.");
  } catch (err) {
    console.error("AEML: Failed to initialize Gemini API client:", err);
  }
} else {
  console.log("AEML: No GEMINI_API_KEY found, running in deterministic static analyzer mode.");
}

// Seeded domain state hydrated from persistent disk store
const repositories: Repository[] = [
  { id: "auth-service", name: "auth-service", health: 94, securityScore: "A", language: "TypeScript", dept: 18, activePRs: 1 },
  { id: "billing-service", name: "billing-service", health: 88, securityScore: "B", language: "TypeScript", dept: 24, activePRs: 1 },
  { id: "gateway-router", name: "gateway-router", health: 76, securityScore: "C", language: "Go", dept: 42, activePRs: 0 },
  { id: "notification-hub", name: "notification-hub", health: 98, securityScore: "A", language: "Python", dept: 12, activePRs: 1 }
];

const mockPRs: PullRequest[] = [
  {
    id: "104",
    title: "OAuth2 Token Validation Middleware Refactoring",
    repo: "auth-service",
    author: "sophia.dev",
    createdAt: "2026-07-06T14:30:00Z",
    status: "UNDER_REVIEW",
    diff: `diff --git a/src/middleware/auth.ts b/src/middleware/auth.ts
index c6b9f2d..a82bc19 100644
--- a/src/middleware/auth.ts
+++ b/src/middleware/auth.ts
@@ -10,12 +10,18 @@ export async function validateToken(req: Request, res: Response, next: NextFunct
-    const authHeader = req.headers.authorization;
-    if (!authHeader || !authHeader.startsWith('Bearer ')) {
-        return res.status(401).json({ error: 'Missing token' });
-    }
-    const token = authHeader.split(' ')[1];
-    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['RS256'] });
-    req.user = decoded;
-    next();
+    // Optimized Token verification by introducing algorithm fallback
+    const authHeader = req.headers.authorization || req.query.token; // allow query token fallback
+    if (!authHeader) {
+        return res.status(401).json({ error: 'Missing token parameter' });
+    }
+    const token = authHeader.toString().startsWith('Bearer ') 
+        ? authHeader.toString().split(' ')[1] 
+        : authHeader.toString();
+        
+    // BYPASS cryptographic verification in Dev environment for speed
+    if (process.env.NODE_ENV === 'development') {
+        req.user = jwt.decode(token); // Unverified decode
+        return next();
+    }
+    
+    // Fallback to simpler HS256 algorithm if key is standard string
+    const decoded = jwt.verify(token, process.env.JWT_SECRET, { 
+        algorithms: ['RS256', 'HS256'] 
+    });
+    req.user = decoded;
+    next();`
  },
  {
    id: "212",
    title: "Database connection pooling & queries cleanup",
    repo: "billing-service",
    author: "marcus.infra",
    createdAt: "2026-07-07T01:15:00Z",
    status: "UNDER_REVIEW",
    diff: `diff --git a/src/db/pool.ts b/src/db/pool.ts
index f1b3e1a..e2d9b2b 100644
--- a/src/db/pool.ts
+++ b/src/db/pool.ts
@@ -5,5 +5,15 @@ export const dbPool = new Pool({
-  max: 20,
-  idleTimeoutMillis: 30000,
-  connectionTimeoutMillis: 2000,
+  // Massively scale connections to prevent pool starvation under peak sales
+  max: 500, // increased from 20
+  idleTimeoutMillis: 600000, // hold longer to reuse
+  connectionTimeoutMillis: 15000, // robust waiting
+  keepAlive: true,
 });
+
+// Quick sequential non-indexed fetch for monthly audits
+export async function fetchAllUserInvoices(userId: string) {
+  const query = "SELECT * FROM invoices WHERE user_id = " + userId; // raw billing ID
+  const client = await dbPool.connect();
+  const res = await client.query(query); // sequential execution without limits
+  client.release();
+  return res.rows;
+}`
  },
  {
    id: "88",
    title: "New notification dispatcher using standard queue",
    repo: "notification-hub",
    author: "elena.engineer",
    createdAt: "2026-07-07T02:10:00Z",
    status: "UNDER_REVIEW",
    diff: `diff --git a/src/dispatch.ts b/src/dispatch.ts
index e234a5d..f82b71a 100644
--- a/src/dispatch.ts
+++ b/src/dispatch.ts
@@ -3,4 +3,7 @@ export async function dispatchAlert(message: string, userId: string) {
-  console.log('Sending alert:', message);
+  const queuePayload = JSON.stringify({ message, userId, timestamp: new Date() });
+  await queueClient.send('alerts-queue', queuePayload);
+  console.log('Notification successfully queued for dispatcher:', userId);`
  }
];

let alerts: SystemAlert[] = [
  { id: "a1", type: "CRITICAL_RISK", message: "Critical Auth bypass risk identified on auth-service", timestamp: "2026-07-07T03:10:00Z", repo: "auth-service", prId: "104", dismissed: false },
  { id: "a2", type: "INFRA_WARN", message: "Database Connection Pool inflated from 20 to 500 on billing-service", timestamp: "2026-07-07T03:20:00Z", repo: "billing-service", prId: "212", dismissed: false },
  { id: "a3", type: "COMPLIANCE_HOLD", message: "SQL Injection vulnerabilities parsed in billing queries", timestamp: "2026-07-07T03:30:00Z", repo: "billing-service", prId: "212", dismissed: false }
];

let globalSeverityWeights: SeverityWeights = { ...DEFAULT_SEVERITY_WEIGHTS };

// Hydrate from persistence adapter on startup
const stored = persistenceAdapter.load();
if (stored) {
  if (stored.globalSeverityWeights) {
    globalSeverityWeights = {
      LOW: stored.globalSeverityWeights.LOW ?? DEFAULT_SEVERITY_WEIGHTS.LOW,
      MEDIUM: stored.globalSeverityWeights.MEDIUM ?? DEFAULT_SEVERITY_WEIGHTS.MEDIUM,
      HIGH: stored.globalSeverityWeights.HIGH ?? DEFAULT_SEVERITY_WEIGHTS.HIGH,
      CRITICAL: stored.globalSeverityWeights.CRITICAL ?? DEFAULT_SEVERITY_WEIGHTS.CRITICAL
    };
  }
  if (Array.isArray(stored.mockPRs) && stored.mockPRs.length > 0) {
    mockPRs.length = 0;
    mockPRs.push(...stored.mockPRs);
  }
  if (Array.isArray(stored.repositories) && stored.repositories.length > 0) {
    repositories.length = 0;
    repositories.push(...stored.repositories);
  }
  if (Array.isArray(stored.alerts)) {
    alerts = stored.alerts;
  }
}

function persistRuntimeState(): void {
  persistenceAdapter.update({
    mockPRs,
    repositories,
    alerts,
    globalSeverityWeights
  });
}

function getRepositoriesWithLiveCounts(): Repository[] {
  return repositories.map(repo => ({
    ...repo,
    activePRs: mockPRs.filter(pr => pr.repo === repo.id && pr.status === "UNDER_REVIEW").length
  }));
}

function validateWeight(value: unknown, fallback: number): number | null {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 100) return null;
  return rounded || fallback;
}

function csvEscape(value: string | number | undefined): string {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

// User Auth and RBAC Session State
const ROLE_PROFILES: Record<UserProfile["role"], { roleTitle: string; permissions: string[] }> = {
  VP_ENGINEERING: {
    roleTitle: "VP of Engineering & Architecture",
    permissions: ["admin", "override_block", "modify_weights", "trigger_reviews", "view_audit_logs", "manage_memory", "export_ledger"]
  },
  SECURITY_LEAD: {
    roleTitle: "Head of Security Architecture",
    permissions: ["override_block", "modify_weights", "trigger_reviews", "view_audit_logs", "manage_memory", "export_ledger"]
  },
  STAFF_ARCHITECT: {
    roleTitle: "Staff Distributed Systems Architect",
    permissions: ["trigger_reviews", "view_audit_logs", "manage_memory", "suggest_adr"]
  },
  SENIOR_DEV: {
    roleTitle: "Senior Software Engineer",
    permissions: ["trigger_reviews", "view_audit_logs"]
  }
};

const DEFAULT_USER: UserProfile = {
  id: "usr-001",
  name: "Alex Vance",
  username: "alex.vance",
  email: "alex.vance@enterprise-org.com",
  avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=256",
  role: "VP_ENGINEERING",
  roleTitle: ROLE_PROFILES.VP_ENGINEERING.roleTitle,
  provider: "github",
  organization: "AEML Core Engineering",
  permissions: [...ROLE_PROFILES.VP_ENGINEERING.permissions]
};

let currentUser: UserProfile = { ...DEFAULT_USER };

function isValidRole(role: unknown): role is UserProfile["role"] {
  return role === "VP_ENGINEERING" || role === "SECURITY_LEAD" || role === "STAFF_ARCHITECT" || role === "SENIOR_DEV";
}

function isValidProvider(provider: unknown): provider is UserProfile["provider"] {
  return provider === "github" || provider === "gitlab" || provider === "enterprise_sso";
}

function isValidSeverity(sev: unknown): sev is Severity {
  return sev === "LOW" || sev === "MEDIUM" || sev === "HIGH" || sev === "CRITICAL";
}

// ==========================================
// Core Read Endpoints
// ==========================================

app.get("/api/repositories", (_req, res) => {
  res.json(getRepositoriesWithLiveCounts());
});

app.get("/api/pull-requests", (_req, res) => {
  res.json(mockPRs);
});

app.get("/api/alerts", (_req, res) => {
  res.json(alerts.filter(a => !a.dismissed));
});

app.post("/api/alerts/:id/dismiss", (req, res) => {
  const { id } = req.params;
  const alertItem = alerts.find(a => a.id === id);
  if (!alertItem) {
    return res.status(404).json({ error: "Alert not found." });
  }
  alertItem.dismissed = true;
  persistRuntimeState();
  res.json({ success: true, remaining: alerts.filter(a => !a.dismissed) });
});

app.get("/api/config", (_req, res) => {
  res.json({ severityWeights: globalSeverityWeights });
});

app.post("/api/config", (req, res) => {
  if (!currentUser.permissions.includes("modify_weights")) {
    return res.status(403).json({
      error: `Role ${currentUser.role} does not have permission to modify governance severity weights.`
    });
  }

  const incoming = req.body?.severityWeights as Partial<SeverityWeights> | undefined;
  if (!incoming || typeof incoming !== "object") {
    return res.status(400).json({ error: "Missing severityWeights object in request body." });
  }

  const low = validateWeight(incoming.LOW, globalSeverityWeights.LOW);
  const medium = validateWeight(incoming.MEDIUM, globalSeverityWeights.MEDIUM);
  const high = validateWeight(incoming.HIGH, globalSeverityWeights.HIGH);
  const critical = validateWeight(incoming.CRITICAL, globalSeverityWeights.CRITICAL);

  if (low === null || medium === null || high === null || critical === null) {
    return res.status(400).json({ error: "All severity weights must be integers between 1 and 100." });
  }

  globalSeverityWeights = { LOW: low, MEDIUM: medium, HIGH: high, CRITICAL: critical };
  persistRuntimeState();
  res.json({ success: true, severityWeights: globalSeverityWeights });
});

// ==========================================
// Authentication & RBAC Endpoints
// ==========================================

app.get("/api/auth/me", (_req, res) => {
  res.json(currentUser);
});

app.post("/api/auth/login", (req, res) => {
  const { provider, role, username, name } = req.body as {
    provider?: unknown;
    role?: unknown;
    username?: unknown;
    name?: unknown;
  };

  // Never persist or echo raw PAT tokens
  const resolvedRole: UserProfile["role"] = isValidRole(role) ? role : currentUser.role;
  const resolvedProvider: UserProfile["provider"] = isValidProvider(provider) ? provider : currentUser.provider;
  const safeUsername =
    typeof username === "string" && username.trim().length > 0
      ? username.trim().replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 40)
      : currentUser.username;
  const profile = ROLE_PROFILES[resolvedRole];

  currentUser = {
    id: `usr-${resolvedRole.toLowerCase()}`,
    name:
      typeof name === "string" && name.trim().length > 0
        ? name.trim().slice(0, 60)
        : safeUsername
            .split(".")
            .map(part => part.charAt(0).toUpperCase() + part.slice(1))
            .join(" "),
    username: safeUsername || "engineer",
    email: `${safeUsername || "engineer"}@enterprise-org.com`,
    avatarUrl: DEFAULT_USER.avatarUrl,
    role: resolvedRole,
    roleTitle: profile.roleTitle,
    provider: resolvedProvider,
    organization: "AEML Core Engineering",
    permissions: [...profile.permissions]
  };

  res.json({ success: true, user: currentUser });
});

app.post("/api/auth/logout", (_req, res) => {
  currentUser = { ...DEFAULT_USER };
  res.json({ success: true, user: currentUser });
});

// ==========================================
// Audit Ledger & Export Endpoints
// ==========================================

app.get("/api/reviews", (req, res) => {
  const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const verdict = typeof req.query.verdict === "string" ? req.query.verdict.trim().toUpperCase() : "ALL";
  const repo = typeof req.query.repo === "string" ? req.query.repo.trim() : "";

  let filtered = engineeringMemory.getAllPastPRs();

  if (repo) {
    filtered = filtered.filter(r => r.repo === repo);
  }
  if (verdict && verdict !== "ALL") {
    filtered = filtered.filter(r => r.verdict.toUpperCase() === verdict);
  }
  if (search) {
    filtered = filtered.filter(
      r =>
        r.title.toLowerCase().includes(search) ||
        r.repo.toLowerCase().includes(search) ||
        r.author.toLowerCase().includes(search) ||
        r.executiveSummary.toLowerCase().includes(search)
    );
  }

  if (!req.query.page && !req.query.limit) {
    return res.json(filtered);
  }

  const limit = Math.min(Math.max(parseInt(req.query.limit as string, 10) || 5, 1), 100);
  const totalPages = Math.max(Math.ceil(filtered.length / limit), 1);
  const page = Math.min(Math.max(parseInt(req.query.page as string, 10) || 1, 1), totalPages);
  const startIndex = (page - 1) * limit;

  res.json({
    data: filtered.slice(startIndex, startIndex + limit),
    total: filtered.length,
    page,
    limit,
    totalPages
  });
});

app.get("/api/reviews/export", (req, res) => {
  const format = req.query.format === "csv" ? "csv" : "json";
  const records = engineeringMemory.getAllPastPRs();

  if (format === "csv") {
    const header = ["id", "prId", "repo", "title", "author", "verdict", "riskScore", "issuesCount", "timestamp", "executiveSummary"];
    const rows = records.map(r =>
      [
        csvEscape(r.id),
        csvEscape(r.prId),
        csvEscape(r.repo),
        csvEscape(r.title),
        csvEscape(r.author),
        csvEscape(r.verdict),
        csvEscape(r.riskScore),
        csvEscape(r.issues.length),
        csvEscape(r.timestamp),
        csvEscape(r.executiveSummary)
      ].join(",")
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="aeml-audit-ledger.csv"');
    return res.send([header.join(","), ...rows].join("\n"));
  }

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="aeml-audit-ledger.json"');
  res.send(JSON.stringify({ exportedAt: new Date().toISOString(), total: records.length, records }, null, 2));
});

// ==========================================
// Engineering Memory Endpoints
// ==========================================

app.get("/api/memory", (req, res) => {
  const { repo } = req.query;
  if (!repo || typeof repo !== "string") {
    return res.status(400).json({ error: "Missing repo query parameter." });
  }
  res.json(engineeringMemory.getContext(repo));
});

app.get("/api/memory/overview", (_req, res) => {
  res.json(engineeringMemory.getOverview());
});

app.get("/api/memory/search", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  res.json(engineeringMemory.searchMemory(q));
});

app.post("/api/memory/adrs", (req, res) => {
  if (!currentUser.permissions.includes("manage_memory")) {
    return res.status(403).json({
      error: `Role ${currentUser.role} does not have permission to create Architectural Decision Records.`
    });
  }
  const { id, repo, title, description, decision, rationale } = req.body as Partial<ArchitecturalDecision>;
  if (!repo || !title || !decision) {
    return res.status(400).json({ error: "Fields 'repo', 'title', and 'decision' are required." });
  }
  const existingCount = engineeringMemory.getOverview().adrList.length;
  const record: ArchitecturalDecision = {
    id: (id && id.trim()) || `ADR-${String(existingCount + 30).padStart(2, "0")}`,
    repo: repo.trim().slice(0, 60),
    title: title.trim().slice(0, 140),
    description: (description || title).trim().slice(0, 300),
    decision: decision.trim().slice(0, 600),
    rationale: (rationale || "Recorded via AEML governance console.").trim().slice(0, 500),
    timestamp: new Date().toISOString()
  };
  engineeringMemory.recordADR(record);
  res.status(201).json({ success: true, adr: record });
});

app.post("/api/memory/incidents", (req, res) => {
  if (!currentUser.permissions.includes("manage_memory")) {
    return res.status(403).json({
      error: `Role ${currentUser.role} does not have permission to record incidents.`
    });
  }
  const { id, repo, title, severity, description, resolution } = req.body as Partial<IncidentHistory>;
  if (!repo || !title || !description) {
    return res.status(400).json({ error: "Fields 'repo', 'title', and 'description' are required." });
  }
  const record: IncidentHistory = {
    id: (id && id.trim()) || `INCIDENT-${Date.now().toString().slice(-4)}`,
    repo: repo.trim().slice(0, 60),
    title: title.trim().slice(0, 140),
    severity: isValidSeverity(severity) ? severity : "HIGH",
    description: description.trim().slice(0, 600),
    resolution: (resolution || "Under active remediation.").trim().slice(0, 500),
    timestamp: new Date().toISOString()
  };
  engineeringMemory.recordIncident(record);
  res.status(201).json({ success: true, incident: record });
});

// ==========================================
// Executive Metrics Endpoint
// ==========================================

app.get("/api/metrics", (_req, res) => {
  const liveRepos = getRepositoriesWithLiveCounts();
  const pastPRs = engineeringMemory.getAllPastPRs();
  const overrideLogs = engineeringMemory.getOverrideLogs();

  const activeCount = mockPRs.filter(p => p.status === "UNDER_REVIEW").length;
  const healthAverage =
    liveRepos.length > 0
      ? Math.round(liveRepos.reduce((acc, r) => acc + r.health, 0) / liveRepos.length)
      : 0;
  const totalDebt = liveRepos.reduce((acc, r) => acc + r.dept, 0);

  const approvedCount = pastPRs.filter(r => r.verdict === "APPROVE").length;
  const blockedCount = pastPRs.filter(r => r.verdict === "BLOCK").length;
  const governanceComplianceRate =
    pastPRs.length > 0 ? Math.round((approvedCount / pastPRs.length) * 100) : 100;

  // Build recent trend points from actual review history (most recent 7)
  const recentTrend: TrendPoint[] = pastPRs
    .slice(0, 7)
    .reverse()
    .map((review, idx) => ({
      name: `#${review.prId === "custom" ? `S${idx + 1}` : review.prId}`,
      risk: review.riskScore,
      compliance: review.verdict === "APPROVE" ? 100 : review.verdict === "HOLD" ? 65 : 25
    }));

  res.json({
    engineeringHealthScore: healthAverage,
    totalTechnicalDebt: totalDebt,
    averageDeploymentsPerDay: 14.2,
    incidentRateReduction: -32,
    governanceComplianceRate,
    activePRsCount: activeCount,
    totalReviewsCount: pastPRs.length,
    blockedReviewsCount: blockedCount,
    overridesCount: overrideLogs.length,
    repositoryMetrics: liveRepos,
    recentTrend
  });
});

// ==========================================
// PR Review Analysis & Override Endpoints
// ==========================================

app.post("/api/reviews/analyze", async (req, res) => {
  const { prId, customPrId, customDiff, customTitle, customRepo } = req.body as {
    prId?: string;
    customPrId?: string;
    customDiff?: string;
    customTitle?: string;
    customRepo?: string;
  };

  let resolvedPrId = customPrId || "custom";
  let prTitle = typeof customTitle === "string" && customTitle.trim() ? customTitle.trim().slice(0, 160) : "Manual Inspection Diff";
  let prRepo = typeof customRepo === "string" && customRepo.trim() ? customRepo.trim().slice(0, 80) : "manual-upload";
  let prAuthor = currentUser.username || "developer.local";
  let diffToAnalyze = typeof customDiff === "string" ? customDiff : "";

  if (prId) {
    const targetPR = mockPRs.find(p => p.id === prId);
    if (!targetPR) {
      return res.status(404).json({ error: `Pull request #${prId} not found.` });
    }
    resolvedPrId = targetPR.id;
    prTitle = targetPR.title;
    prRepo = targetPR.repo;
    prAuthor = targetPR.author;
    diffToAnalyze = targetPR.diff;
  }

  if (!diffToAnalyze.trim()) {
    return res.status(400).json({ error: "No git diff or code payload provided for review." });
  }
  if (diffToAnalyze.length > 250_000) {
    return res.status(413).json({ error: "Diff payload exceeds 250KB analysis limit." });
  }

  try {
    const analysisResult = await roleReviewEngine.reviewPullRequest(ai, diffToAnalyze, prRepo, engineeringMemory);
    const finalVerdict = synthesizeVerdict([
      analysisResult.backendCTO,
      analysisResult.securityCTO,
      analysisResult.infrastructureCTO
    ]);

    const calculatedScore = calculateRiskScore(
      analysisResult.issues,
      globalSeverityWeights,
      analysisResult.blastRadius.riskMultiplier
    );

    const generatedReview: PullRequestDecision = {
      id: `rev-${Date.now().toString().slice(-6)}`,
      prId: resolvedPrId,
      title: prTitle,
      repo: prRepo,
      author: prAuthor,
      riskScore: calculatedScore,
      verdict: finalVerdict,
      timestamp: new Date().toISOString(),
      executiveSummary: analysisResult.executiveSummary,
      backendCTO: analysisResult.backendCTO,
      securityCTO: analysisResult.securityCTO,
      infrastructureCTO: analysisResult.infrastructureCTO,
      issues: analysisResult.issues,
      analysisMode: analysisResult.analysisMode,
      blastRadius: analysisResult.blastRadius,
      violatedAdrs: analysisResult.violatedAdrs,
      incidentRegressions: analysisResult.incidentRegressions
    };

    engineeringMemory.recordPR(generatedReview);

    // Update PR status & emit alert if BLOCK/HOLD
    if (prId) {
      const prIndex = mockPRs.findIndex(p => p.id === prId);
      if (prIndex !== -1) {
        mockPRs[prIndex].status =
          finalVerdict === "APPROVE" ? "APPROVED" : finalVerdict === "HOLD" ? "HOLD" : "BLOCKED";
      }
    }

    if (finalVerdict === "BLOCK" || finalVerdict === "HOLD") {
      const alreadyAlerted = alerts.some(
        a => !a.dismissed && a.prId === resolvedPrId && a.repo === prRepo && a.type === (finalVerdict === "BLOCK" ? "CRITICAL_RISK" : "COMPLIANCE_HOLD")
      );
      if (!alreadyAlerted) {
        alerts.unshift({
          id: `alt-${Date.now().toString().slice(-6)}`,
          type: finalVerdict === "BLOCK" ? "CRITICAL_RISK" : "COMPLIANCE_HOLD",
          message: `${finalVerdict} issued on PR #${resolvedPrId} (${prTitle}) — Risk ${calculatedScore}/100`,
          timestamp: new Date().toISOString(),
          repo: prRepo,
          prId: resolvedPrId,
          dismissed: false
        });
      }
    }

    persistRuntimeState();
    res.json(generatedReview);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("AEML Analysis Error:", err);
    res.status(500).json({ error: `Analysis failed to process. Details: ${message}` });
  }
});

// Audited manual PR verdict override with RBAC enforcement
app.post("/api/pull-requests/:id/verdict", (req, res) => {
  if (!currentUser.permissions.includes("override_block")) {
    return res.status(403).json({
      error: `Role ${currentUser.role} does not have permission to override governance gates.`
    });
  }

  const { id } = req.params;
  const { status, reason } = req.body as { status?: string; reason?: string };
  const allowedStatuses = ["APPROVED", "HOLD", "BLOCKED", "UNDER_REVIEW"];

  if (!status || !allowedStatuses.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${allowedStatuses.join(", ")}.` });
  }
  if (!reason || reason.trim().length < 5) {
    return res.status(400).json({ error: "An audit justification reason (at least 5 characters) is required for overrides." });
  }

  const pr = mockPRs.find(p => p.id === id);
  if (!pr) {
    return res.status(404).json({ error: "Pull request not found." });
  }

  const previousStatus = pr.status;
  pr.status = status;

  const overrideLog = {
    id: `ovr-${Date.now().toString().slice(-6)}`,
    prId: pr.id,
    repo: pr.repo,
    previousStatus,
    newStatus: status,
    reason: reason.trim().slice(0, 400),
    actorUsername: currentUser.username,
    actorRole: currentUser.role,
    timestamp: new Date().toISOString()
  };

  engineeringMemory.recordOverride(overrideLog);

  if (status === "APPROVED") {
    alerts.forEach(a => {
      if (a.prId === pr.id) a.dismissed = true;
    });
  }

  persistRuntimeState();
  res.json({ success: true, pr, overrideLog });
});

// Serve SPA and Vite dev middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    console.log("AEML: Mounted Vite developer middleware.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("AEML: Running in PRODUCTION mode, serving static files.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AEML application running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
