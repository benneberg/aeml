export type Verdict = "APPROVE" | "HOLD" | "BLOCK";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SeverityWeights {
  LOW: number;
  MEDIUM: number;
  HIGH: number;
  CRITICAL: number;
}

export interface Repository {
  id: string;
  name: string;
  health: number;
  securityScore: string;
  language: string;
  dept: number;
  activePRs: number;
}

export interface PullRequest {
  id: string;
  title: string;
  repo: string;
  author: string;
  createdAt: string;
  status: string;
  diff: string;
}

export interface Issue {
  file: string;
  line: number;
  severity: Severity;
  source: string;
  category: string;
  description: string;
  adrRef?: string;
  incidentRef?: string;
}

export interface RoleReview {
  verdict: Verdict;
  reasoning: string;
  concerns: string[];
  suggestedActions: string[];
  confidence: number;
}

export interface BlastRadiusImpact {
  sourceRepo: string;
  criticality: Severity;
  impactedRepos: string[];
  riskMultiplier: number;
  summary: string;
}

export interface PullRequestDecision {
  id: string;
  prId: string;
  title: string;
  repo: string;
  author: string;
  riskScore: number;
  verdict: Verdict;
  timestamp: string;
  executiveSummary: string;
  backendCTO: RoleReview;
  securityCTO: RoleReview;
  infrastructureCTO: RoleReview;
  issues: Issue[];
  analysisMode?: "gemini" | "static-fallback";
  blastRadius?: BlastRadiusImpact;
  violatedAdrs?: string[];
  incidentRegressions?: string[];
  overriddenBy?: string;
  overrideReason?: string;
}

export interface SystemAlert {
  id: string;
  type: string;
  message: string;
  timestamp: string;
  repo: string;
  prId?: string;
  dismissed?: boolean;
}

export interface TrendPoint {
  name: string;
  risk: number;
  compliance: number;
}

export interface ExecutiveMetrics {
  engineeringHealthScore: number;
  totalTechnicalDebt: number;
  averageDeploymentsPerDay: number;
  incidentRateReduction: number;
  governanceComplianceRate: number;
  activePRsCount: number;
  totalReviewsCount: number;
  blockedReviewsCount: number;
  overridesCount: number;
  repositoryMetrics: Repository[];
  recentTrend: TrendPoint[];
}

export interface ServiceOwnership {
  repo: string;
  teamOwner: string;
  criticality: Severity;
  dependencies: string[];
}

export interface ArchitecturalDecision {
  id: string;
  repo: string;
  title: string;
  description: string;
  decision: string;
  rationale: string;
  timestamp: string;
}

export interface IncidentHistory {
  id: string;
  repo: string;
  title: string;
  severity: Severity;
  description: string;
  resolution: string;
  timestamp: string;
}

export interface OverrideAuditLog {
  id: string;
  prId: string;
  repo: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  actorUsername: string;
  actorRole: string;
  timestamp: string;
}

export interface MemoryOverview {
  ownerships: ServiceOwnership[];
  adrList: ArchitecturalDecision[];
  incidents: IncidentHistory[];
  overrideLogs: OverrideAuditLog[];
}

export interface MemorySearchResults {
  matchedPRs: PullRequestDecision[];
  matchedIncidents: IncidentHistory[];
  matchedAdrs: ArchitecturalDecision[];
  matchedOwnerships: ServiceOwnership[];
}

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string;
  role: "VP_ENGINEERING" | "SECURITY_LEAD" | "STAFF_ARCHITECT" | "SENIOR_DEV";
  roleTitle: string;
  provider: "github" | "gitlab" | "enterprise_sso";
  organization: string;
  permissions: string[];
}
