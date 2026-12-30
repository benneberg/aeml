# Architecture & Design

This document describes the implemented software architecture, data flow, persistence model, API surface, security boundaries, and deployment model of AEML.

---

## 1. System Components

```text
┌──────────────────────────────────────────────────────────┐
│                  Client SPA (React 19)                   │
│  - Vite 6, Tailwind CSS v4, Lucide Icons, Recharts       │
│  - Mobile-first viewport (src/App.tsx + 5 view modules)  │
└────────────────────────────┬─────────────────────────────┘
                             │ JSON over HTTP (/api/*)
                             ▼
┌──────────────────────────────────────────────────────────┐
│                 Server (Express 4 / Node 22)             │
│  - server.ts: HTTP controllers, RBAC checks, metrics     │
│  - server/roleReviewEngine.ts: Diff parser, rules, LLM   │
│  - server/engineeringMemory.ts: ADRs, incidents, graph   │
│  - server/persistenceAdapter.ts: Atomic JSON disk store  │
└────────────────────────────┬─────────────────────────────┘
                             │
                             ▼
                    .data/aeml_db.json
```

### Module Responsibilities
- **Client App (`src/App.tsx`)**: Manages active tab state (`dashboard`, `reviews`, `history`, `spec`), universal dark mode, toast notifications, alerts drawer, RBAC session, and API synchronization.
- **UI Views (`src/components/`)**:
  - `DashboardView.tsx`: Executive metrics, dynamic trend visualization, alerts shortcut, service dependency summary, and repository health list.
  - `PullRequestView.tsx`: PR queue, custom diff sandbox scanner, multi-role council inspector, blast-radius/ADR correlation display, interactive diff viewer, and RBAC-guarded manual override modal.
  - `HistoryView.tsx`: Server-side paginated/searchable/filterable review ledger, detail modal, and JSON/CSV export.
  - `SpecView.tsx`: Dynamic severity weight policy editor, live Engineering Memory explorer with ADR/incident creation forms, decision synthesis flow, and synced roadmap.
  - `AuthModal.tsx`: RBAC persona switcher and VCS handle connection UI (never stores raw personal access tokens on disk).
- **Shared Domain Types (`src/types.ts`)**: Single source of truth for client/server contracts (`Repository`, `PullRequest`, `PullRequestDecision`, `RoleReview`, `Issue`, `ArchitecturalDecision`, `IncidentHistory`, `ServiceOwnership`, `OverrideAuditLog`, `BlastRadiusImpact`, `ExecutiveMetrics`, `UserProfile`).
- **Role Review Engine (`server/roleReviewEngine.ts`)**:
  - Parses unified git diffs (`diff --git`, `+++`, `@@`) to recover real file paths and line numbers.
  - Orchestrates structured JSON reviews via `@google/genai` (`gemini-helium`) when `GEMINI_API_KEY` is configured.
  - Executes a comprehensive deterministic offline static analyzer with ADR and incident correlation whenever no API key is configured or the LLM request fails.
- **Engineering Memory (`server/engineeringMemory.ts`)**: Stores service ownerships, dependency graph, ADRs, post-mortem incidents, past PR review decisions, and manual override audit logs. Computes cross-repository blast radius.
- **Persistence Adapter (`server/persistenceAdapter.ts`)**: Atomic disk persistence (`.data/aeml_db.json.tmp` written and renamed to `.data/aeml_db.json`) so state survives restarts without partial-write corruption.

---

## 2. Core Data Flow

```text
[Developer submits queued PR or custom unified git diff]
                         │
                         ▼
         [POST /api/reviews/analyze (server.ts)]
                         │
                         ├─► Load Engineering Memory & Dependency Graph
                         ├─► Compute Cross-Repository Blast Radius
                         ▼
        [roleReviewEngine.reviewPullRequest()]
         ├─► Parse diff hunks (files, added lines, line numbers)
         ├─► Has GEMINI_API_KEY? ─► Query gemini-helium with JSON schema
         └─► Offline / Fallback  ─► Deterministic rules + ADR/incident correlation
                         │
                         ▼
           [Decision Synthesis & Risk Scoring]
         ├─► Any BLOCK ─► BLOCK
         ├─► Else any HOLD ─► HOLD
         ├─► Else ─► APPROVE
         └─► Weighted issue sum × blast-radius factor (capped 0–100)
                         │
                         ▼
   [Persist review, PR status, alerts atomically to .data/aeml_db.json]
                         │
                         ▼
          [Return structured PullRequestDecision]
```

*Source of Truth: Atomic local JSON store (`.data/aeml_db.json`) behind `PersistenceAdapter`.*

---

## 3. Security Boundaries
- **Server-Side AI Proxy**: `GEMINI_API_KEY` is read exclusively in `server.ts` and never exposed to client bundles.
- **RBAC Enforcement**: `POST /api/config` requires `modify_weights` permission; `POST /api/pull-requests/:id/verdict` requires `override_block` permission and a non-empty justification reason recorded in the override audit log.
- **Input Validation**: Config weights are bounded (`1–100`), review payloads are size-limited and validated, and raw VCS tokens are never persisted or echoed back.
- **No `eval` / Raw HTML Injection**: Diff lines and descriptions are rendered strictly via escaped React JSX bindings.

---

## 4. Deployment Model
- **Development**: `npm run dev` (`tsx server.ts`) mounts Vite middleware on port `3000`.
- **Production**: `npm run build` compiles the client to `dist/` and bundles `server.ts` into `dist/server.cjs` via `esbuild`.
- **Container**: Multi-stage `Dockerfile` (`node:22-alpine`) runs as non-root `node` user under `dumb-init`, binding strictly to `0.0.0.0:3000`.
- **CI/CD**:
  - `.github/workflows/ci.yml`: Runs `npm run lint`, `npm test`, `npm run build`, `npm audit`, and Docker build verification.
  - `.github/workflows/aeml-governance.yml`: Reusable PR gatekeeper calling `/api/reviews/analyze` and posting council comments with least-privilege `permissions`.

---

## 5. Known Limitations & Mitigations
- **Single-Instance JSON Store**: Atomic file storage is durable for single-container deployments but not suited for multi-replica horizontal scaling. *Next step*: implement a Firestore or PostgreSQL adapter behind `PersistenceAdapter`.
- **Heuristic Static Analysis vs. Full Compiler AST**: Offline mode uses unified-diff hunk parsing and regex/pattern rules rather than a full TypeScript Compiler API AST walker. *Next step*: integrate `ts.createSourceFile` and language-specific AST plugins.
- **Simulated Auth Provider**: Persona switching models RBAC without live GitHub/GitLab OAuth token exchange or signed sessions. *Next step*: integrate real OAuth 2.0 callback verification and webhook HMAC validation.
