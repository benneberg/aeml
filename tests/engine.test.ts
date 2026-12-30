import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EngineeringMemory } from "../server/engineeringMemory";
import {
  calculateRiskScore,
  DEFAULT_SEVERITY_WEIGHTS,
  parseUnifiedDiffAddedLines,
  RoleReviewEngine,
  synthesizeVerdict
} from "../server/roleReviewEngine";
import type { RoleReview } from "../src/types";

const makeRole = (verdict: RoleReview["verdict"]): RoleReview => ({
  verdict,
  reasoning: "Test reasoning",
  concerns: [],
  suggestedActions: [],
  confidence: 90
});

describe("Decision Synthesizer", () => {
  it("returns BLOCK when any role issues BLOCK", () => {
    assert.equal(synthesizeVerdict([makeRole("APPROVE"), makeRole("HOLD"), makeRole("BLOCK")]), "BLOCK");
  });

  it("returns HOLD when any role issues HOLD and none BLOCK", () => {
    assert.equal(synthesizeVerdict([makeRole("APPROVE"), makeRole("HOLD"), makeRole("APPROVE")]), "HOLD");
  });

  it("returns APPROVE only when all roles APPROVE", () => {
    assert.equal(synthesizeVerdict([makeRole("APPROVE"), makeRole("APPROVE"), makeRole("APPROVE")]), "APPROVE");
  });
});

describe("Risk Engine", () => {
  it("returns 0 when there are no issues", () => {
    assert.equal(calculateRiskScore([], DEFAULT_SEVERITY_WEIGHTS, 1.0), 0);
  });

  it("scales with custom weights and blast radius multiplier and caps at 100", () => {
    const base = calculateRiskScore([{ severity: "HIGH" }], DEFAULT_SEVERITY_WEIGHTS, 1.0);
    const amplified = calculateRiskScore([{ severity: "HIGH" }], DEFAULT_SEVERITY_WEIGHTS, 1.25);
    assert.ok(amplified > base, "Blast radius multiplier should increase risk score");

    const capped = calculateRiskScore(
      [{ severity: "CRITICAL" }, { severity: "CRITICAL" }, { severity: "CRITICAL" }],
      DEFAULT_SEVERITY_WEIGHTS,
      1.5
    );
    assert.equal(capped, 100);
  });
});

describe("Unified Diff Parser", () => {
  it("extracts real file paths and added line numbers", () => {
    const diff = `diff --git a/src/middleware/auth.ts b/src/middleware/auth.ts
--- a/src/middleware/auth.ts
+++ b/src/middleware/auth.ts
@@ -10,3 +10,4 @@
 const ok = true;
-const oldVal = 1;
+const unsafe = jwt.decode(token);`;

    const added = parseUnifiedDiffAddedLines(diff);
    assert.equal(added.length, 1);
    assert.equal(added[0].file, "src/middleware/auth.ts");
    assert.equal(added[0].line, 11);
    assert.match(added[0].content, /jwt\.decode/);
  });
});

describe("Static Rule Engine & Memory Correlation", () => {
  const memory = new EngineeringMemory(false);
  const engine = new RoleReviewEngine();

  it("blocks JWT decode bypass and links ADR-04 and INCIDENT-AUTH-09", () => {
    const diff = `diff --git a/src/auth/verify.ts b/src/auth/verify.ts
+++ b/src/auth/verify.ts
@@ -1,1 +1,3 @@
+if (process.env.NODE_ENV === 'development') {
+  req.user = jwt.decode(token);
+}`;
    const result = engine.runStaticSimulationFallback(diff, "auth-service", memory);
    assert.equal(result.securityCTO.verdict, "BLOCK");
    assert.ok(result.violatedAdrs.includes("ADR-04"));
    assert.ok(result.incidentRegressions.includes("INCIDENT-AUTH-09"));
    assert.ok(result.issues.every(i => i.file === "src/auth/verify.ts"));
    assert.ok(result.blastRadius.impactedRepos.includes("billing-service"));
  });

  it("flags DB pool inflation > 50 and SQL concatenation on billing-service", () => {
    const diff = `diff --git a/src/db/pool.ts b/src/db/pool.ts
+++ b/src/db/pool.ts
@@ -1,1 +1,5 @@
+const pool = new Pool({ max: 200 });
+const q = "SELECT * FROM invoices WHERE user_id = " + userId;`;

    const result = engine.runStaticSimulationFallback(diff, "billing-service", memory);
    assert.equal(result.infrastructureCTO.verdict, "BLOCK");
    assert.equal(result.securityCTO.verdict, "BLOCK");
    assert.ok(result.violatedAdrs.includes("ADR-11"));
    assert.ok(result.violatedAdrs.includes("ADR-25"));
    assert.ok(result.incidentRegressions.includes("INCIDENT-BILL-44"));
  });

  it("approves a clean notification queue update", () => {
    const diff = `diff --git a/src/dispatch.ts b/src/dispatch.ts
+++ b/src/dispatch.ts
@@ -1,1 +1,2 @@
+await queueClient.send('alerts-queue', JSON.stringify({ message, userId }));`;

    const result = engine.runStaticSimulationFallback(diff, "notification-hub", memory);
    assert.equal(synthesizeVerdict([result.backendCTO, result.securityCTO, result.infrastructureCTO]), "APPROVE");
  });

  it("searches across ADRs, incidents, ownerships, and PRs", () => {
    const res = memory.searchMemory("RS256");
    assert.ok(res.matchedAdrs.some(a => a.id === "ADR-04"));
    const all = memory.searchMemory("");
    assert.ok(all.matchedOwnerships.length >= 4);
  });
});
