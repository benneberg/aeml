import { GoogleGenAI, Type } from "@google/genai";
import type {
  BlastRadiusImpact,
  Issue,
  RoleReview,
  Severity,
  SeverityWeights,
  Verdict
} from "../src/types";
import { engineeringMemory, EngineeringMemory } from "./engineeringMemory";

export interface ParsedDiffLine {
  file: string;
  line: number;
  content: string;
}

export interface OrchestrationResult {
  backendCTO: RoleReview;
  securityCTO: RoleReview;
  infrastructureCTO: RoleReview;
  issues: Issue[];
  executiveSummary: string;
  analysisMode: "gemini" | "static-fallback";
  blastRadius: BlastRadiusImpact;
  violatedAdrs: string[];
  incidentRegressions: string[];
}

export const DEFAULT_SEVERITY_WEIGHTS: SeverityWeights = {
  LOW: 3,
  MEDIUM: 10,
  HIGH: 20,
  CRITICAL: 40
};

/**
 * Deterministic decision synthesis rule defined in open-spec.md:
 * Any BLOCK -> BLOCK; else any HOLD -> HOLD; else APPROVE.
 */
export function synthesizeVerdict(reviews: RoleReview[]): Verdict {
  if (reviews.some(r => r.verdict === "BLOCK")) return "BLOCK";
  if (reviews.some(r => r.verdict === "HOLD")) return "HOLD";
  return "APPROVE";
}

/**
 * Computes normalized 0–100 risk score from issues, configured weights, and blast radius multiplier.
 */
export function calculateRiskScore(
  issues: Pick<Issue, "severity">[],
  weights: SeverityWeights = DEFAULT_SEVERITY_WEIGHTS,
  blastRadiusMultiplier: number = 1.0
): number {
  const totalWeight = issues.reduce((sum, issue) => {
    const sev = (issue.severity || "LOW").toUpperCase() as Severity;
    return sum + (weights[sev] !== undefined ? weights[sev] : weights.LOW);
  }, 0);

  if (totalWeight === 0) return 0;
  const scaled = totalWeight * 1.25 * blastRadiusMultiplier;
  return Math.min(Math.round(scaled), 100);
}

/**
 * Parses unified git diff payloads to recover real file paths and added line numbers.
 */
export function parseUnifiedDiffAddedLines(diff: string): ParsedDiffLine[] {
  const lines = diff.split(/\r?\n/);
  const added: ParsedDiffLine[] = [];
  let currentFile = "unknown-file";
  let currentLine = 1;
  let sawDiffMarker = false;

  for (const raw of lines) {
    if (raw.startsWith("diff --git ")) {
      const match = raw.match(/ b\/(.+)$/);
      if (match) currentFile = match[1].trim();
      sawDiffMarker = true;
      continue;
    }
    if (raw.startsWith("+++ b/")) {
      currentFile = raw.slice(6).trim();
      sawDiffMarker = true;
      continue;
    }
    if (raw.startsWith("@@ ")) {
      const match = raw.match(/\+(\d+)/);
      if (match) currentLine = parseInt(match[1], 10);
      sawDiffMarker = true;
      continue;
    }
    if (raw.startsWith("--- ") || raw.startsWith("index ")) {
      continue;
    }
    if (raw.startsWith("+") && !raw.startsWith("+++")) {
      added.push({ file: currentFile, line: currentLine, content: raw.slice(1) });
      currentLine += 1;
      sawDiffMarker = true;
      continue;
    }
    if (raw.startsWith("-")) {
      // Removed lines do not advance the new-file line counter.
      continue;
    }
    if (sawDiffMarker && raw.startsWith(" ")) {
      currentLine += 1;
    }
  }

  // Fallback for raw pasted code snippets (non-unified-diff format)
  if (!sawDiffMarker) {
    return lines.map((content, idx) => ({
      file: "snippet.ts",
      line: idx + 1,
      content
    }));
  }

  return added;
}

interface StaticRule {
  id: string;
  role: "backend" | "security" | "infrastructure";
  verdict: Verdict;
  severity: Severity;
  source: string;
  category: string;
  test: (line: string, lowerLine: string) => boolean;
  description: (line: string) => string;
  concern: string;
  action: string;
  adrHint?: string;
  incidentHint?: string;
}

const STATIC_RULES: StaticRule[] = [
  {
    id: "SEC_JWT_DECODE_BYPASS",
    role: "security",
    verdict: "BLOCK",
    severity: "CRITICAL",
    source: "Security AST",
    category: "Authentication",
    test: (_line, lower) => lower.includes("jwt.decode("),
    description: () => "Unverified JWT decode detected. Cryptographic signature verification is bypassed, allowing forged tokens.",
    concern: "JWT signature verification bypass via jwt.decode()",
    action: "Replace jwt.decode() with jwt.verify() using strict RS256 asymmetric public keys.",
    adrHint: "ADR-04",
    incidentHint: "INCIDENT-AUTH-09"
  },
  {
    id: "SEC_DEV_ENV_BYPASS",
    role: "security",
    verdict: "BLOCK",
    severity: "CRITICAL",
    source: "Security AST",
    category: "Authentication",
    test: (_line, lower) =>
      lower.includes("node_env") && (lower.includes("development") || lower.includes("'dev'")),
    description: () => "Environment-gated authentication or security bypass branch detected (risk of leaking into staging/prod).",
    concern: "Development-only code branch in critical runtime path",
    action: "Remove environment-based auth bypasses; use test fixtures or local mock signing certs.",
    adrHint: "ADR-04",
    incidentHint: "INCIDENT-AUTH-09"
  },
  {
    id: "SEC_HS256_FALLBACK",
    role: "security",
    verdict: "HOLD",
    severity: "HIGH",
    source: "Rule Engine",
    category: "Cryptography",
    test: (_line, lower) => lower.includes("hs256"),
    description: () => "Symmetric HS256 JWT algorithm enabled; violates asymmetric RS256 signing policy.",
    concern: "Algorithm confusion / deprecated symmetric HS256 fallback",
    action: "Restrict JWT algorithms strictly to ['RS256'].",
    adrHint: "ADR-04"
  },
  {
    id: "SEC_QUERY_TOKEN",
    role: "security",
    verdict: "HOLD",
    severity: "HIGH",
    source: "Static Analysis",
    category: "Authentication",
    test: (_line, lower) => lower.includes("req.query.token") || lower.includes("query.access_token"),
    description: () => "Auth token accepted via URL query parameter, risking exposure in proxy/server access logs and referrers.",
    concern: "Credential leakage risk via URL query token fallback",
    action: "Accept bearer credentials exclusively via Authorization header or HttpOnly cookies."
  },
  {
    id: "SEC_SQL_CONCAT",
    role: "security",
    verdict: "BLOCK",
    severity: "CRITICAL",
    source: "Security AST",
    category: "Injection",
    test: line =>
      /(select|insert|update|delete)\s+.*['"`]\s*\+/i.test(line) ||
      /(select|insert|update|delete)\s+.*\$\{/i.test(line),
    description: () => "SQL string concatenation or template interpolation detected (SQL injection vulnerability).",
    concern: "Unsanitized SQL query concatenation (OWASP A03 Injection)",
    action: "Use parameterized prepared statements ($1, $2 or ORM bindings).",
    adrHint: "ADR-11",
    incidentHint: "INCIDENT-BILL-44"
  },
  {
    id: "INFRA_POOL_INFLATION",
    role: "infrastructure",
    verdict: "BLOCK",
    severity: "HIGH",
    source: "Rule Engine",
    category: "Performance",
    test: line => {
      const m = line.match(/\bmax\s*:\s*(\d+)/i);
      return m !== null && parseInt(m[1], 10) > 50;
    },
    description: line => {
      const m = line.match(/\bmax\s*:\s*(\d+)/i);
      const val = m ? m[1] : ">50";
      return `Database connection pool max inflated to ${val} (exceeds 50-connection policy cap).`;
    },
    concern: "Excessive DB connection pool size risks master node thread starvation",
    action: "Cap pool max between 20–50 per container and use PgBouncer for multiplexing.",
    adrHint: "ADR-25",
    incidentHint: "INCIDENT-BILL-44"
  },
  {
    id: "INFRA_UNBOUNDED_SELECT",
    role: "infrastructure",
    verdict: "HOLD",
    severity: "MEDIUM",
    source: "Static Analysis",
    category: "Memory",
    test: (_line, lower) => lower.includes("select * from") && !lower.includes("limit "),
    description: () => "Unbounded SELECT * query without LIMIT clause risks OOM and excessive I/O under large datasets.",
    concern: "Unbounded result set query without pagination",
    action: "Select explicit columns and enforce LIMIT / cursor pagination.",
    incidentHint: "INCIDENT-BILL-44"
  },
  {
    id: "SEC_DOCKER_SOCKET",
    role: "security",
    verdict: "BLOCK",
    severity: "CRITICAL",
    source: "Security AST",
    category: "Container Security",
    test: (_line, lower) => lower.includes("docker.sock") || lower.includes("privileged: true"),
    description: () => "Privileged container mode or docker.sock host mount detected, enabling container escape.",
    concern: "Container sandbox escape path via privileged flag or host socket mount",
    action: "Remove docker.sock mounts and run containers unprivileged as a non-root user.",
    adrHint: "ADR-01"
  },
  {
    id: "SEC_CODE_EXEC",
    role: "security",
    verdict: "BLOCK",
    severity: "CRITICAL",
    source: "Security AST",
    category: "Injection",
    test: line => /\beval\s*\(|\bnew\s+Function\s*\(|\bchild_process\.exec\s*\(/.test(line),
    description: () => "Dynamic code evaluation or shell command execution detected (RCE/command injection risk).",
    concern: "Unsafe dynamic code or shell execution primitive",
    action: "Avoid eval/exec; use safe parsers or execFile with explicit argument arrays."
  },
  {
    id: "SEC_XSS_SINK",
    role: "security",
    verdict: "HOLD",
    severity: "HIGH",
    source: "Security AST",
    category: "XSS",
    test: (_line, lower) => lower.includes("dangerouslysetinnerhtml") || lower.includes(".innerhtml ="),
    description: () => "Raw HTML injection sink detected; untrusted content can trigger cross-site scripting (XSS).",
    concern: "Potential DOM XSS sink",
    action: "Use framework-escaped bindings or sanitize input strictly with DOMPurify."
  },
  {
    id: "SEC_HARDCODED_SECRET",
    role: "security",
    verdict: "BLOCK",
    severity: "CRITICAL",
    source: "Rule Engine",
    category: "Secrets",
    test: line =>
      /(api[_-]?key|secret|password|private[_-]?key)\s*[:=]\s*['"][^'"]{8,}['"]/i.test(line) &&
      !line.toLowerCase().includes("process.env") &&
      !line.toLowerCase().includes("example"),
    description: () => "Potential hardcoded credential or API secret detected in source code.",
    concern: "Hardcoded secret committed in diff",
    action: "Move secrets into environment variables or a managed secret store and rotate the exposed key."
  },
  {
    id: "SEC_TLS_BYPASS",
    role: "security",
    verdict: "BLOCK",
    severity: "HIGH",
    source: "Security AST",
    category: "Cryptography",
    test: (_line, lower) => lower.includes("rejectunauthorized: false") || lower.includes("node_tls_reject_unauthorized"),
    description: () => "TLS certificate verification disabled, exposing traffic to MITM attacks.",
    concern: "Disabled TLS certificate validation",
    action: "Keep TLS verification enabled and configure trusted CA bundles if needed."
  },
  {
    id: "SEC_WILDCARD_CORS",
    role: "backend",
    verdict: "HOLD",
    severity: "MEDIUM",
    source: "Rule Engine",
    category: "API Evolution",
    test: line => /cors\s*\(\s*\{\s*origin\s*:\s*['"]\*['"]/.test(line) || /Access-Control-Allow-Origin['"]?\s*,\s*['"]\*['"]/.test(line),
    description: () => "Wildcard CORS origin ('*') configured; verify endpoints do not expose sensitive or authenticated data.",
    concern: "Overly permissive wildcard CORS policy",
    action: "Allowlist explicit trusted origins via configuration."
  },
  {
    id: "BACK_QUEUE_SCHEMA",
    role: "backend",
    verdict: "APPROVE",
    severity: "LOW",
    source: "Static Analysis",
    category: "API Evolution",
    test: (_line, lower) => lower.includes("alerts-queue") || lower.includes("queueclient.send"),
    description: () => "Queue payload serialized directly with JSON.stringify. Consider versioning with a typed schema envelope.",
    concern: "",
    action: ""
  }
];

function escalateVerdict(current: Verdict, next: Verdict): Verdict {
  const rank: Record<Verdict, number> = { APPROVE: 0, HOLD: 1, BLOCK: 2 };
  return rank[next] > rank[current] ? next : current;
}

export class RoleReviewEngine {
  public static getBackendCTOPrompt(): string {
    return `### ROLE: Backend CTO (Architecture, Coupling, Maintainability)
Focus on software architecture quality, domain boundaries, API evolution, and ADR alignment.`;
  }

  public static getSecurityCTOPrompt(): string {
    return `### ROLE: Security CTO (Authentication, Authorization, Vulnerabilities)
Focus on cryptographic safety, injection prevention, secrets hygiene, container isolation, and OWASP Top 10.`;
  }

  public static getInfrastructureCTOPrompt(): string {
    return `### ROLE: Infrastructure CTO (Performance, Reliability, Scale)
Focus on connection pool bounds, pagination, memory usage, failure modes, and downstream blast radius.`;
  }

  public static buildOrchestrationPrompt(diff: string, repo: string, memory: EngineeringMemory = engineeringMemory): string {
    const memoryContext = memory.formatContextForLLM(repo);

    return `You are the core evaluation engine of the AI Engineering Manager Layer (AEML).
Analyze the following pull request code diff and provide three independent senior executive review verdicts (Backend CTO, Security CTO, and Infrastructure CTO) and a list of specific static issues parsed.

${this.getBackendCTOPrompt()}

${this.getSecurityCTOPrompt()}

${this.getInfrastructureCTOPrompt()}

Review Context:
${memoryContext}

Pull Request Diff to analyze:
---
${diff}
---

Respond strictly in the requested JSON format with verdicts "APPROVE", "HOLD", or "BLOCK".
If an active ADR rule is violated or an incident regression occurs, trigger a "BLOCK" verdict.`;
  }

  public static getResponseSchema() {
    const roleSchema = {
      type: Type.OBJECT,
      properties: {
        verdict: { type: Type.STRING, description: "Must be 'APPROVE', 'HOLD', or 'BLOCK'" },
        reasoning: { type: Type.STRING },
        concerns: { type: Type.ARRAY, items: { type: Type.STRING } },
        suggestedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        confidence: { type: Type.INTEGER }
      },
      required: ["verdict", "reasoning", "concerns", "suggestedActions", "confidence"]
    };

    return {
      type: Type.OBJECT,
      properties: {
        backendCTO: roleSchema,
        securityCTO: roleSchema,
        infrastructureCTO: roleSchema,
        issues: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              file: { type: Type.STRING },
              line: { type: Type.INTEGER },
              severity: { type: Type.STRING, description: "Must be 'LOW', 'MEDIUM', 'HIGH', or 'CRITICAL'" },
              source: { type: Type.STRING },
              category: { type: Type.STRING },
              description: { type: Type.STRING }
            },
            required: ["file", "line", "severity", "source", "category", "description"]
          }
        },
        executiveSummary: { type: Type.STRING }
      },
      required: ["backendCTO", "securityCTO", "infrastructureCTO", "issues", "executiveSummary"]
    };
  }

  private normalizeVerdict(raw?: string): Verdict {
    const v = (raw || "APPROVE").toUpperCase();
    if (v === "BLOCK" || v === "HOLD" || v === "APPROVE") return v;
    return "HOLD";
  }

  private normalizeRoleReview(raw?: Partial<RoleReview>): RoleReview {
    return {
      verdict: this.normalizeVerdict(raw?.verdict),
      reasoning: typeof raw?.reasoning === "string" ? raw.reasoning : "",
      concerns: Array.isArray(raw?.concerns) ? raw.concerns.map(String) : [],
      suggestedActions: Array.isArray(raw?.suggestedActions) ? raw.suggestedActions.map(String) : [],
      confidence: typeof raw?.confidence === "number" ? Math.min(Math.max(Math.round(raw.confidence), 0), 100) : 85
    };
  }

  public async reviewPullRequest(
    ai: GoogleGenAI | null,
    diff: string,
    repo: string,
    memory: EngineeringMemory = engineeringMemory
  ): Promise<OrchestrationResult> {
    const blastRadius = memory.computeBlastRadius(repo);

    if (ai) {
      try {
        const prompt = RoleReviewEngine.buildOrchestrationPrompt(diff, repo, memory);
        const response = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL || "gemini-helium",
          contents: prompt,
          config: {
            systemInstruction:
              "You are the AI Engineering Manager Layer (AEML) Core Analyzer. Be concise, objective, and grounded in concrete diff evidence and engineering memory.",
            responseMimeType: "application/json",
            responseSchema: RoleReviewEngine.getResponseSchema()
          }
        });

        const responseText = response.text || "{}";
        const parsed = JSON.parse(responseText.trim()) as Partial<OrchestrationResult>;
        const staticCrossCheck = this.runStaticSimulationFallback(diff, repo, memory);

        const issues = Array.isArray(parsed.issues) && parsed.issues.length > 0 ? parsed.issues : staticCrossCheck.issues;

        return {
          backendCTO: this.normalizeRoleReview(parsed.backendCTO),
          securityCTO: this.normalizeRoleReview(parsed.securityCTO),
          infrastructureCTO: this.normalizeRoleReview(parsed.infrastructureCTO),
          issues,
          executiveSummary: parsed.executiveSummary || staticCrossCheck.executiveSummary,
          analysisMode: "gemini",
          blastRadius,
          violatedAdrs: staticCrossCheck.violatedAdrs,
          incidentRegressions: staticCrossCheck.incidentRegressions
        };
      } catch (err) {
        console.error("AEML RoleReviewEngine: LLM Orchestration failed, using deterministic static analyzer.", err);
        return this.runStaticSimulationFallback(diff, repo, memory);
      }
    }

    return this.runStaticSimulationFallback(diff, repo, memory);
  }

  /**
   * Deterministic offline static diff analyzer with real file/line parsing,
   * ADR/incident correlation, and cross-repository blast radius awareness.
   */
  public runStaticSimulationFallback(
    diffToAnalyze: string,
    repo: string = "manual-upload",
    memory: EngineeringMemory = engineeringMemory
  ): OrchestrationResult {
    const addedLines = parseUnifiedDiffAddedLines(diffToAnalyze);
    const ctx = memory.getContext(repo);
    const knownAdrIds = new Set(ctx.adrList.map(a => a.id));
    const knownIncidentIds = new Set(ctx.incidents.map(i => i.id));

    const detectedIssues: Issue[] = [];
    const violatedAdrs = new Set<string>();
    const incidentRegressions = new Set<string>();
    const firedRules = new Set<string>();

    let backendVerdict: Verdict = "APPROVE";
    let securityVerdict: Verdict = "APPROVE";
    let infraVerdict: Verdict = "APPROVE";

    const backendConcerns: string[] = [];
    const securityConcerns: string[] = [];
    const infraConcerns: string[] = [];

    const backendActions: string[] = [];
    const securityActions: string[] = [];
    const infraActions: string[] = [];

    for (const entry of addedLines) {
      const trimmed = entry.content.trim();
      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
        continue;
      }
      const lower = entry.content.toLowerCase();

      for (const rule of STATIC_RULES) {
        if (firedRules.has(rule.id)) continue;
        if (!rule.test(entry.content, lower)) continue;

        firedRules.add(rule.id);

        const adrRef = rule.adrHint && (knownAdrIds.has(rule.adrHint) || repo === "manual-upload") ? rule.adrHint : undefined;
        const incidentRef =
          rule.incidentHint && (knownIncidentIds.has(rule.incidentHint) || repo === "manual-upload")
            ? rule.incidentHint
            : undefined;

        if (adrRef) violatedAdrs.add(adrRef);
        if (incidentRef) incidentRegressions.add(incidentRef);

        detectedIssues.push({
          file: entry.file,
          line: entry.line,
          severity: rule.severity,
          source: rule.source,
          category: rule.category,
          description: rule.description(entry.content),
          ...(adrRef ? { adrRef } : {}),
          ...(incidentRef ? { incidentRef } : {})
        });

        if (rule.role === "backend") {
          backendVerdict = escalateVerdict(backendVerdict, rule.verdict);
          if (rule.concern) backendConcerns.push(rule.concern);
          if (rule.action) backendActions.push(rule.action);
        } else if (rule.role === "security") {
          securityVerdict = escalateVerdict(securityVerdict, rule.verdict);
          if (rule.concern) securityConcerns.push(rule.concern);
          if (rule.action) securityActions.push(rule.action);
        } else {
          infraVerdict = escalateVerdict(infraVerdict, rule.verdict);
          if (rule.concern) infraConcerns.push(rule.concern);
          if (rule.action) infraActions.push(rule.action);
        }
      }
    }

    // Check for unclosed DB client (dbPool.connect without release/finally in the diff)
    const diffLower = diffToAnalyze.toLowerCase();
    if (diffLower.includes(".connect()") && diffLower.includes(".release()") && !diffLower.includes("finally")) {
      const connectLine = addedLines.find(l => l.content.toLowerCase().includes(".connect()"));
      backendVerdict = escalateVerdict(backendVerdict, "HOLD");
      backendConcerns.push("Database client release is not wrapped in a try/finally block.");
      backendActions.push("Wrap client.query() in try { ... } finally { client.release(); } to avoid leaking connections on errors.");
      detectedIssues.push({
        file: connectLine?.file ?? "src/db/pool.ts",
        line: connectLine?.line ?? 1,
        severity: "MEDIUM",
        source: "Static Analysis",
        category: "Reliability",
        description: "dbPool.connect() is released without a finally block; exceptions can leak pool connections."
      });
    }

    // Check for SQLi also affecting Backend CTO coupling concern
    if (firedRules.has("SEC_SQL_CONCAT")) {
      backendVerdict = escalateVerdict(backendVerdict, "HOLD");
      backendConcerns.push("Raw SQL string construction violates parameterized repository layer standards.");
      backendActions.push("Move data access into a typed repository helper using bound query parameters.");
    }

    // Escalate advisory if blast radius affects downstream services and there are non-trivial issues
    const hasSignificantRisk = detectedIssues.some(i => i.severity === "HIGH" || i.severity === "CRITICAL");
    if (ctx.blastRadius.impactedRepos.length > 0 && hasSignificantRisk) {
      infraConcerns.push(`Downstream blast radius impacts: ${ctx.blastRadius.impactedRepos.join(", ")}.`);
      infraActions.push(`Coordinate canary rollout and smoke tests across ${ctx.blastRadius.impactedRepos.join(", ")}.`);
    }

    if (detectedIssues.length === 0) {
      detectedIssues.push({
        file: addedLines[0]?.file ?? "diff",
        line: addedLines[0]?.line ?? 1,
        severity: "LOW",
        source: "Static Analysis",
        category: "Architecture",
        description: "Static diff inspection completed. No policy violations or known anti-patterns detected."
      });
    }

    const overallVerdict = synthesizeVerdict([
      { verdict: backendVerdict, reasoning: "", concerns: [], suggestedActions: [], confidence: 88 },
      { verdict: securityVerdict, reasoning: "", concerns: [], suggestedActions: [], confidence: 94 },
      { verdict: infraVerdict, reasoning: "", concerns: [], suggestedActions: [], confidence: 90 }
    ]);

    const adrSuffix = violatedAdrs.size > 0 ? ` Violated ADRs: ${Array.from(violatedAdrs).join(", ")}.` : "";
    const incSuffix = incidentRegressions.size > 0 ? ` Incident regressions: ${Array.from(incidentRegressions).join(", ")}.` : "";
    const blastSuffix =
      ctx.blastRadius.impactedRepos.length > 0 && hasSignificantRisk
        ? ` Blast radius: ${ctx.blastRadius.impactedRepos.join(", ")}.`
        : "";

    let executiveSummary = `APPROVE: Changes passed static checks across Backend, Security, and Infrastructure policies.${blastSuffix}`;
    if (overallVerdict === "BLOCK") {
      executiveSummary = `BLOCK: Critical policy violations detected requiring remediation before merge.${adrSuffix}${incSuffix}${blastSuffix}`;
    } else if (overallVerdict === "HOLD") {
      executiveSummary = `HOLD: Elevated architectural or operational risk detected; manual leadership review recommended.${adrSuffix}${incSuffix}${blastSuffix}`;
    }

    return {
      backendCTO: {
        verdict: backendVerdict,
        reasoning:
          backendVerdict === "APPROVE"
            ? "No domain boundary violations or unsafe API coupling patterns detected in added lines."
            : "Added lines introduce architectural coupling, resource handling, or data-access standard violations.",
        concerns: backendConcerns,
        suggestedActions: backendActions,
        confidence: 88
      },
      securityCTO: {
        verdict: securityVerdict,
        reasoning:
          securityVerdict === "APPROVE"
            ? "No authentication bypasses, injection sinks, exposed secrets, or container isolation violations detected."
            : "Security-critical pattern flagged in diff; remediation required before production promotion.",
        concerns: securityConcerns,
        suggestedActions: securityActions,
        confidence: 94
      },
      infrastructureCTO: {
        verdict: infraVerdict,
        reasoning:
          infraVerdict === "APPROVE"
            ? "Connection bounds, query limits, and runtime resource expectations are within safe thresholds."
            : "Potential database starvation, unbounded memory growth, or downstream blast-radius hazard detected.",
        concerns: infraConcerns,
        suggestedActions: infraActions,
        confidence: 90
      },
      issues: detectedIssues,
      executiveSummary,
      analysisMode: "static-fallback",
      blastRadius: ctx.blastRadius,
      violatedAdrs: Array.from(violatedAdrs),
      incidentRegressions: Array.from(incidentRegressions)
    };
  }
}

export const roleReviewEngine = new RoleReviewEngine();
