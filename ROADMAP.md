# AEML Roadmap

This roadmap consolidates all known gaps, alignment fixes against `open-spec.md` and `ARCHITECTURE.md`, testing needs, security hardening, and high-value product enhancements.

It replaces the superseded root audit files (`AUDIT.md`, `REPO_STATUS.md`, `TESTING_DELTA.md`, `PURPOSE.md`, `TODO.md`).

---

## P0 — Critical Bug Fixes & Spec Alignment (Immediate)
- [x] **Fix `/api/config` Contract Mismatch**: Align `src/App.tsx` and `server.ts` on `severityWeights` payload/response keys with bounds validation (1–100) and RBAC (`modify_weights`) enforcement.
- [x] **Fix Custom Diff Scanner Result Rendering**: Match `prId` returned from `POST /api/reviews/analyze` to the client's virtual sandbox PR so custom diff evaluations immediately display their full report.
- [x] **Fix Empty Memory Search 400 Error**: Return full ADR/incident/ownership/PR overview when `GET /api/memory/search?q=` is empty so the Spec view loads live data immediately.
- [x] **Replace `window.alert()` Calls**: Replace browser alerts with non-blocking inline toast notifications and modal forms (compatible with embedded iframe runtimes).
- [x] **Sync HTML Metadata & `.gitignore`**: Update `index.html` title/description/OpenGraph tags to match `metadata.json` and ignore `.data/` runtime state files in `.gitignore`.
- [x] **Unify License & Stack Metadata**: Add MIT `LICENSE` and update docs/rules to reflect React 19, TypeScript 5.8, and Node 22.

---

## P1 — Core Governance Engine & Backend Hardening
- [x] **Atomic Persistence Layer**: Upgrade `server/persistenceAdapter.ts` to write atomically (temp file + rename) and persist ADRs, incidents, alerts, override audit logs, repositories, active PRs, review ledger, and severity weights.
- [x] **Real Unified Diff Parser & Multi-Rule Static Analyzer**: Parse `diff --git` / `+++` / `@@` hunks for real filenames and line numbers, expand security/infra/architecture rules (JWT bypass, query token fallback, SQLi, pool inflation > 50, unbounded `SELECT *`, `eval`/command injection, XSS sinks, hardcoded secrets, TLS verification bypass, wildcard CORS, Docker socket/privileged mode, unclosed DB clients).
- [x] **ADR & Incident Regression Correlation**: Automatically cross-reference detected findings against `engineeringMemory` ADRs and post-mortem incidents in both Gemini and offline static review modes.
- [x] **Cross-Repository Blast Radius Engine**: Compute upstream/downstream impacted services from the dependency graph (`open-spec.md`) and factor criticality into normalized risk scores.
- [x] **Audited Manual Override Workflow**: Wire `POST /api/pull-requests/:id/verdict` to enforce `override_block` permission, require justification reason, persist override audit records, and update PR/alert state.
- [x] **Dynamic Executive Metrics & Alert Lifecycle**: Derive compliance rate, active PR counts, and repo metrics from real state; automatically emit alerts on `BLOCK`/`HOLD` outcomes; support alert dismissal via `POST /api/alerts/:id/dismiss`.
- [x] **Server-Side Ledger Search, Filter & Export**: Extend `GET /api/reviews` with `q`, `verdict`, and `repo` filters plus `GET /api/reviews/export?format=json|csv`.
- [x] **Engineering Memory Write APIs**: Expose `GET /api/memory/overview`, `POST /api/memory/adrs`, and `POST /api/memory/incidents` with input validation and disk persistence.
- [x] **Update Gemini Model Reference**: Upgrade model string in `server/roleReviewEngine.ts` from legacy `gemini-3.5-flash` to `gemini-helium` with clean offline fallback.

---

## P2 — Automated Testing & CI/CD
- [x] **Automated Unit Test Suite (`node:test` + `tsx`)**: Add `tests/engine.test.ts` validating verdict synthesis, risk scoring + blast radius, unified diff parsing, static security/infra rules, and memory search/correlation.
- [x] **Wire Tests into `package.json` & CI**: Set `"test": "tsx --test tests/*.test.ts"` and execute `npm test` in `.github/workflows/ci.yml`.
- [x] **Harden GitHub Action Governance Workflow**: Add explicit least-privilege `permissions` to `.github/workflows/aeml-governance.yml` and ensure safe JSON/verdict handling.
- [ ] **HTTP Integration Tests (Supertest/Fetch)**: Add automated API endpoint tests exercising auth RBAC, config validation, override audit logging, and review pagination/export.
- [ ] **End-to-End Browser Tests (Playwright)**: Cover PR inspection, custom diff scanning, dark mode toggle, ledger filtering/export, and ADR creation.
- [ ] **Dedicated ESLint Configuration**: Add flat `eslint.config.js` alongside `tsc --noEmit` for unused variable, React hooks, and import discipline enforcement.

---

## P3 — High-Value UX & Product Improvements
- [x] **Complete Dark Mode Coverage**: Apply consistent dark theme palettes across `PullRequestView`, `HistoryView`, `SpecView`, and `AuthModal` (including inputs, modals, diff blocks, and role cards).
- [x] **Interactive Alerts Drawer**: Make the header notification bell open an actionable alerts drawer with unread badge count, dismiss action, and direct navigation to the PR queue.
- [x] **Live Engineering Memory UI & Creation Forms**: Replace hardcoded ownership cards in `SpecView` with live `/api/memory/overview` data and add inline forms to author new ADRs and log post-mortem incidents.
- [x] **Override Modal & Immediate State Sync**: Replace fake override alert with an RBAC-aware override modal requiring justification; sync PR status badges and dashboard metrics immediately after review or override.
- [x] **Service Dependency & Blast Radius Visualization**: Surface cross-repository impact chips in PR reviews and a dependency criticality summary on the executive dashboard.
- [x] **Audit Ledger Export (JSON/CSV) & Server-Side Filters**: Allow leadership to filter across the full ledger and download audit records.
- [ ] **Full-Width Responsive Desktop Layout Mode**: Add a toggle between the mobile simulator frame and a full-viewport desktop workbench for deep diff inspection.
- [ ] **Diff Inline Comment Annotations**: Render issue markers directly alongside the corresponding line numbers inside the git diff viewer.
- [ ] **Real-Time Repository Sync (GitHub/GitLab Webhooks)**: Add verified webhook ingestion (`X-Hub-Signature-256`) to evaluate live pull requests automatically without polling.
- [ ] **Persistent Cloud Database Adapter**: Implement pluggable Firestore or PostgreSQL adapter behind `PersistenceAdapter` for multi-instance horizontal scaling.
- [ ] **Configurable Custom Rule Engine**: Allow teams to author custom regex/AST governance rules in the UI and persist them to engineering memory.
- [ ] **Expanded Role Council Plugins**: Add optional Staff Engineer, QA Lead, Privacy Officer, and Accessibility Reviewer personas as outlined in `open-spec.md`.
- [ ] **Slack / Microsoft Teams Alert Integrations**: Push `BLOCK` and incident prediction notifications to team channels.
