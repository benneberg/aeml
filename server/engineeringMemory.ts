import type {
  ArchitecturalDecision,
  BlastRadiusImpact,
  IncidentHistory,
  MemoryOverview,
  MemorySearchResults,
  OverrideAuditLog,
  PullRequestDecision,
  ServiceOwnership,
  Severity
} from "../src/types";
import { persistenceAdapter } from "./persistenceAdapter";

export interface MemoryQueryContext {
  ownership?: ServiceOwnership;
  incidents: IncidentHistory[];
  adrList: ArchitecturalDecision[];
  pastPRs: PullRequestDecision[];
  blastRadius: BlastRadiusImpact;
}

const CRITICALITY_MULTIPLIER: Record<Severity, number> = {
  LOW: 1.0,
  MEDIUM: 1.05,
  HIGH: 1.15,
  CRITICAL: 1.25
};

export class EngineeringMemory {
  private serviceOwnerships: Map<string, ServiceOwnership> = new Map();
  private architecturalDecisions: ArchitecturalDecision[] = [];
  private incidentHistories: IncidentHistory[] = [];
  private pastPRs: PullRequestDecision[] = [];
  private overrideLogs: OverrideAuditLog[] = [];

  constructor(private readonly persist: boolean = true) {
    this.seedInitialData();
    if (this.persist) {
      const stored = persistenceAdapter.load();
      if (stored) {
        if (Array.isArray(stored.pastPRs) && stored.pastPRs.length > 0) {
          this.pastPRs = stored.pastPRs;
        }
        if (Array.isArray(stored.architecturalDecisions) && stored.architecturalDecisions.length > 0) {
          this.architecturalDecisions = stored.architecturalDecisions;
        }
        if (Array.isArray(stored.incidentHistories) && stored.incidentHistories.length > 0) {
          this.incidentHistories = stored.incidentHistories;
        }
        if (Array.isArray(stored.overrideLogs)) {
          this.overrideLogs = stored.overrideLogs;
        }
      }
    }
  }

  private seedInitialData(): void {
    const ownerships: ServiceOwnership[] = [
      {
        repo: "auth-service",
        teamOwner: "Security & Identity Core",
        criticality: "CRITICAL",
        dependencies: ["redis-cluster", "user-db-cluster"]
      },
      {
        repo: "billing-service",
        teamOwner: "Fintech Platform Engineering",
        criticality: "CRITICAL",
        dependencies: ["auth-service", "postgresql-master", "stripe-external-api"]
      },
      {
        repo: "gateway-router",
        teamOwner: "Core Traffic & Platform",
        criticality: "HIGH",
        dependencies: ["auth-service", "notification-hub"]
      },
      {
        repo: "notification-hub",
        teamOwner: "Unified Communications Team",
        criticality: "MEDIUM",
        dependencies: ["rabbitmq-cluster", "sendgrid-external-api"]
      }
    ];
    ownerships.forEach(o => this.serviceOwnerships.set(o.repo, o));

    this.architecturalDecisions = [
      {
        id: "ADR-04",
        repo: "auth-service",
        title: "Mandatory Asymmetric Token Signatures (RS256)",
        description: "Enforce asymmetric key-pair verification for high security trust distribution.",
        decision: "All OAuth2 JWT issuances and verifications must utilize RS256 algorithm. Symmetric HS256 token verification is deprecated.",
        rationale: "Ensures the private key only stays on the identity server, reducing attack surface across microservices.",
        timestamp: "2025-10-15T09:00:00Z"
      },
      {
        id: "ADR-11",
        repo: "billing-service",
        title: "Strict Use of Parameterized Prepared Queries",
        description: "Prevention of SQL Injections in fintech auditing pipelines.",
        decision: "Hand-crafted dynamic SQL string concatenations are strictly banned. All active database operations must use parameterized queries.",
        rationale: "Absolute compliance with PCI-DSS guidelines requires cryptographic and sanitization enforcement at compile-time.",
        timestamp: "2025-12-04T11:30:00Z"
      },
      {
        id: "ADR-25",
        repo: "billing-service",
        title: "Connection Pool Size Allocation Standards",
        description: "Optimal threading standards for connection pooling to prevent DB starvation.",
        decision: "Maximum database connections limit (max) must be capped between 20 to 50 on single containers. Large sudden pool inflations are forbidden.",
        rationale: "Horizontal autoscaling handles higher volume. Setting high max pool connection limits causes thread starvation on cloud-hosted DB master nodes.",
        timestamp: "2026-02-18T16:45:00Z"
      },
      {
        id: "ADR-01",
        repo: "gateway-router",
        title: "Container Sandboxing & Security Profile Boundaries",
        description: "Hardening production entryways.",
        decision: "Containers must run under standard non-privileged mode. Mounts on host control sockets (like docker.sock) are strictly forbidden.",
        rationale: "Mitigates container escape risk and host level hijacking via the API router endpoints.",
        timestamp: "2025-05-12T10:00:00Z"
      }
    ];

    this.incidentHistories = [
      {
        id: "INCIDENT-AUTH-09",
        repo: "auth-service",
        title: "Dev Token Bypass Leakage to Production",
        severity: "CRITICAL",
        description: "A fast development bypass check (allowing JWT unverified decode if development env check succeeded) was triggered in a staging environment where NODE_ENV was misconfigured, leaking sensitive endpoints access.",
        resolution: "Enforced mandatory mock asymmetric certificates even on local sandboxes. Disallowed development-only code branches in standard middleware.",
        timestamp: "2026-01-10T14:22:00Z"
      },
      {
        id: "INCIDENT-BILL-44",
        repo: "billing-service",
        title: "Database Starvation Crash under peak audit",
        severity: "HIGH",
        description: "Fintech audit script ran unbounded sequential fetches using dynamic non-parameterized queries with high connection pool settings, crashing the billing db master instance.",
        resolution: "Hard-capped local connection pools, mandated LIMIT constraints, and enforced automated parameter binding.",
        timestamp: "2026-03-02T19:05:00Z"
      }
    ];

    this.pastPRs = [
      {
        id: "rev-101",
        prId: "101",
        title: "Legacy Billing Gateway update",
        repo: "billing-service",
        author: "dan.architect",
        riskScore: 32,
        verdict: "APPROVE",
        timestamp: "2026-07-05T12:00:00Z",
        executiveSummary: "Architecturally clean. Low production risk. Fully compliant with PCI standards.",
        backendCTO: { verdict: "APPROVE", reasoning: "Clean separation of controller and logic.", concerns: [], suggestedActions: [], confidence: 95 },
        securityCTO: { verdict: "APPROVE", reasoning: "Sensitive fields encrypted appropriately.", concerns: [], suggestedActions: [], confidence: 90 },
        infrastructureCTO: { verdict: "APPROVE", reasoning: "Low performance penalty. Uses cached client.", concerns: [], suggestedActions: [], confidence: 85 },
        issues: [
          { file: "billing.ts", line: 42, severity: "LOW", source: "Static Analysis", category: "API Evolution", description: "Deprecated Stripe config argument." }
        ],
        analysisMode: "static-fallback"
      },
      {
        id: "rev-102",
        prId: "102",
        title: "Docker container update",
        repo: "gateway-router",
        author: "sara.ops",
        riskScore: 75,
        verdict: "BLOCK",
        timestamp: "2026-07-06T09:40:00Z",
        executiveSummary: "High resource limits warning. Exposes internal Docker socket container ports directly.",
        backendCTO: { verdict: "APPROVE", reasoning: "No application changes.", concerns: [], suggestedActions: [], confidence: 90 },
        securityCTO: { verdict: "BLOCK", reasoning: "Container root socket access exposes host control path.", concerns: ["Docker root socket mounting", "Container security parameters missing"], suggestedActions: ["Avoid mounting docker.sock", "Run container as non-root user"], confidence: 98 },
        infrastructureCTO: { verdict: "HOLD", reasoning: "Memory limit configuration too low for standard runtime buffer.", concerns: ["OOM risk in Peak workloads"], suggestedActions: ["Set memory limit to at least 512MB"], confidence: 92 },
        issues: [
          { file: "Dockerfile", line: 12, severity: "CRITICAL", source: "Security AST", category: "Container Security", description: "Bypasses normal container permission isolation.", adrRef: "ADR-01" },
          { file: "docker-compose.yml", line: 18, severity: "HIGH", source: "Rule Engine", category: "Memory", description: "Unbounded resource usage risk." }
        ],
        analysisMode: "static-fallback",
        violatedAdrs: ["ADR-01"]
      }
    ];
  }

  /**
   * Traverses the reverse dependency graph (BFS) to find all services impacted when `repo` changes.
   */
  public computeBlastRadius(repo: string): BlastRadiusImpact {
    const normalizedRepo = repo.trim();
    const ownership = this.serviceOwnerships.get(normalizedRepo);
    const criticality: Severity = ownership?.criticality ?? "MEDIUM";

    const impactedSet = new Set<string>();
    const queue: string[] = [normalizedRepo];

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const [candidateRepo, candidateMeta] of this.serviceOwnerships.entries()) {
        if (
          candidateRepo !== normalizedRepo &&
          !impactedSet.has(candidateRepo) &&
          candidateMeta.dependencies.includes(current)
        ) {
          impactedSet.add(candidateRepo);
          queue.push(candidateRepo);
        }
      }
    }

    const impactedRepos = Array.from(impactedSet);
    const baseMultiplier = CRITICALITY_MULTIPLIER[criticality] ?? 1.0;
    const fanoutBonus = Math.min(impactedRepos.length * 0.08, 0.24);
    const riskMultiplier = Number((baseMultiplier + fanoutBonus).toFixed(2));

    const summary =
      impactedRepos.length > 0
        ? `Changes to ${normalizedRepo} (${criticality}) may propagate to ${impactedRepos.join(", ")}.`
        : `${normalizedRepo} (${criticality}) has no registered downstream service dependents.`;

    return {
      sourceRepo: normalizedRepo,
      criticality,
      impactedRepos,
      riskMultiplier,
      summary
    };
  }

  public getContext(repo: string): MemoryQueryContext {
    const ownership = this.serviceOwnerships.get(repo);
    const incidents = this.incidentHistories.filter(i => i.repo === repo);
    const adrList = this.architecturalDecisions.filter(a => a.repo === repo);
    const pastPRs = this.pastPRs.filter(p => p.repo === repo);
    const blastRadius = this.computeBlastRadius(repo);

    return { ownership, incidents, adrList, pastPRs, blastRadius };
  }

  public getOverview(): MemoryOverview {
    return {
      ownerships: Array.from(this.serviceOwnerships.values()),
      adrList: [...this.architecturalDecisions],
      incidents: [...this.incidentHistories],
      overrideLogs: [...this.overrideLogs]
    };
  }

  public getAllPastPRs(): PullRequestDecision[] {
    return [...this.pastPRs];
  }

  public getOverrideLogs(): OverrideAuditLog[] {
    return [...this.overrideLogs];
  }

  public recordPR(record: PullRequestDecision): void {
    this.pastPRs.unshift(record);
    if (this.persist) {
      persistenceAdapter.update({ pastPRs: this.pastPRs });
    }
  }

  public recordIncident(incident: IncidentHistory): void {
    this.incidentHistories.unshift(incident);
    if (this.persist) {
      persistenceAdapter.update({ incidentHistories: this.incidentHistories });
    }
  }

  public recordADR(adr: ArchitecturalDecision): void {
    this.architecturalDecisions.unshift(adr);
    if (this.persist) {
      persistenceAdapter.update({ architecturalDecisions: this.architecturalDecisions });
    }
  }

  public recordOverride(log: OverrideAuditLog): void {
    this.overrideLogs.unshift(log);
    if (this.persist) {
      persistenceAdapter.update({ overrideLogs: this.overrideLogs });
    }
  }

  public searchMemory(query: string): MemorySearchResults {
    const q = query.trim().toLowerCase();
    const ownerships = Array.from(this.serviceOwnerships.values());

    if (!q) {
      return {
        matchedPRs: [...this.pastPRs],
        matchedIncidents: [...this.incidentHistories],
        matchedAdrs: [...this.architecturalDecisions],
        matchedOwnerships: ownerships
      };
    }

    const matchedPRs = this.pastPRs.filter(
      p =>
        p.title.toLowerCase().includes(q) ||
        p.repo.toLowerCase().includes(q) ||
        p.executiveSummary.toLowerCase().includes(q)
    );
    const matchedIncidents = this.incidentHistories.filter(
      i =>
        i.id.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.repo.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.resolution.toLowerCase().includes(q)
    );
    const matchedAdrs = this.architecturalDecisions.filter(
      a =>
        a.id.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.repo.toLowerCase().includes(q) ||
        a.decision.toLowerCase().includes(q) ||
        a.rationale.toLowerCase().includes(q)
    );
    const matchedOwnerships = ownerships.filter(
      o =>
        o.repo.toLowerCase().includes(q) ||
        o.teamOwner.toLowerCase().includes(q) ||
        o.dependencies.some(d => d.toLowerCase().includes(q))
    );

    return { matchedPRs, matchedIncidents, matchedAdrs, matchedOwnerships };
  }

  public formatContextForLLM(repo: string): string {
    const ctx = this.getContext(repo);
    let output = `=== ENGINEERING GOVERNANCE MEMORY FOR REPOSITORY: [${repo}] ===\n\n`;

    if (ctx.ownership) {
      output += `### Service Ownership & Criticality Profile:\n`;
      output += `- **Team Owner**: ${ctx.ownership.teamOwner}\n`;
      output += `- **Service Criticality Level**: ${ctx.ownership.criticality}\n`;
      output += `- **Direct Dependencies**: ${ctx.ownership.dependencies.join(", ") || "None"}\n`;
      output += `- **Downstream Blast Radius**: ${ctx.blastRadius.impactedRepos.join(", ") || "None"} (Multiplier: ${ctx.blastRadius.riskMultiplier}x)\n\n`;
    } else {
      output += `### Service Ownership: Unspecified. Treat as standard microservice.\n\n`;
    }

    output += `### Active Architectural Decisions (ADR Rules):\n`;
    if (ctx.adrList.length === 0) {
      output += `* No specific ADR policies found for this repository.\n\n`;
    } else {
      ctx.adrList.forEach(adr => {
        output += `- **${adr.id}: ${adr.title}**\n  * Decision: ${adr.decision}\n  * Rationale: ${adr.rationale}\n`;
      });
      output += `\n`;
    }

    output += `### Historical Post-Mortem & Incident Reports:\n`;
    if (ctx.incidents.length === 0) {
      output += `* No previous incidents recorded for this repository.\n\n`;
    } else {
      ctx.incidents.forEach(inc => {
        output += `- **${inc.id}: ${inc.title}** (${inc.severity})\n  * Description: ${inc.description}\n  * Resolution: ${inc.resolution}\n`;
      });
      output += `\n`;
    }

    output += `### Precedent Decisions Ledger:\n`;
    if (ctx.pastPRs.length === 0) {
      output += `* No previous audit decisions registered.\n\n`;
    } else {
      ctx.pastPRs.slice(0, 5).forEach(pr => {
        output += `- PR: "${pr.title}" (Verdict: **${pr.verdict}**, Risk: ${pr.riskScore}/100)\n  * Summary: "${pr.executiveSummary}"\n`;
      });
      output += `\n`;
    }

    output += `=== END OF ENGINEERING GOVERNANCE MEMORY CONTEXT ===\n`;
    return output;
  }
}

export const engineeringMemory = new EngineeringMemory();
