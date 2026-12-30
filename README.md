# AI Engineering Manager Layer (AEML)

[![CI Pipeline](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![Node Version](https://img.shields.io/badge/Node.js-22_LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white)](.nvmrc)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](tsconfig.json)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](src/App.tsx)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS_v4-38B2AC?style=flat-square&logo=tailwindcss&logoColor=white)](src/index.css)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

AEML is a mobile-first engineering governance platform that simulates a senior engineering leadership council (Backend CTO, Security CTO, and Infrastructure CTO). It evaluates pull requests and git diffs against static security/architecture rules, Architectural Decision Records (ADRs), historical post-mortem incidents, and cross-repository blast radius using Gemini-powered multi-role analysis with an offline deterministic static analyzer fallback.

---

## Documentation
- **[Open Specification (`open-spec.md`)](open-spec.md)** — Product vision, roles, risk scoring, decision hierarchy, and alignment matrix.
- **[Architecture & Design (`ARCHITECTURE.md`)](ARCHITECTURE.md)** — System architecture, API contract, persistence model, data flow, and security boundaries.
- **[Roadmap (`ROADMAP.md`)](ROADMAP.md)** — Completed milestones, remaining gaps, and prioritized future work.
- **[License (`LICENSE`)](LICENSE)** — MIT License.

---

## Getting Started

### 1. Installation
```bash
npm install
```

### 2. Environment Configuration
Copy `.env.example` to `.env` if you want live Gemini analysis:
```bash
cp .env.example .env
```
If `GEMINI_API_KEY` is omitted, AEML automatically runs its deterministic offline unified-diff static analyzer with full ADR/incident correlation and blast-radius scoring.

### 3. Run the Development Server
```bash
npm run dev
```
Serves the Express API and Vite SPA middleware at `http://0.0.0.0:3000`.

### 4. Lint & Automated Tests
```bash
npm run lint   # TypeScript strict check (tsc --noEmit)
npm test       # Unit tests via node:test + tsx
```

### 5. Build & Production Start
```bash
npm run build
npm start
```
Builds the client SPA to `dist/` and bundles the Express server to `dist/server.cjs`.

---

## Key Features
- **Deterministic Verdict Synthesis**: Any `BLOCK` yields `BLOCK`; else any `HOLD` yields `HOLD`; else `APPROVE`.
- **Unified Diff Static Analyzer + Gemini Council**: Parses real filenames and line numbers from unified git diffs, checks security/reliability/architecture rules, and uses `gemini-helium` server-side when configured.
- **Continuous Engineering Memory**: Persists ADRs, post-mortem incidents, service ownerships, review decisions, and override logs atomically to `.data/aeml_db.json`.
- **Cross-Repository Blast Radius**: Computes downstream impacted services from the dependency graph and incorporates criticality into risk scoring.
- **Audited RBAC & Policy Controls**: Role-based permission checks (`modify_weights`, `override_block`), configurable severity weights, override audit logging, and JSON/CSV audit ledger export.
- **Interactive Mobile-First UI**: Universal dark mode, alerts drawer, live PR status syncing, custom diff sandbox scanner, server-side ledger filtering/pagination, and live memory management.

---

## API Overview
| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/repositories` | `GET` | Monitored repositories with live active PR counts |
| `/api/pull-requests` | `GET` | Active pull request queue |
| `/api/pull-requests/:id/verdict` | `POST` | RBAC-checked manual override with audit justification |
| `/api/reviews` | `GET` | Paginated, filterable audit ledger (`page`, `limit`, `q`, `verdict`, `repo`) |
| `/api/reviews/analyze` | `POST` | Analyze a queued PR or custom git diff |
| `/api/reviews/export` | `GET` | Export ledger (`format=json` or `format=csv`) |
| `/api/alerts` | `GET` | Active governance alerts |
| `/api/alerts/:id/dismiss` | `POST` | Dismiss an alert |
| `/api/config` | `GET`/`POST` | Retrieve or update dynamic `severityWeights` (RBAC checked) |
| `/api/metrics` | `GET` | Executive metrics & trend series derived from state |
| `/api/memory/overview` | `GET` | Service ownerships, dependency graph, ADRs, and incidents |
| `/api/memory/search` | `GET` | Keyword search across PRs, ADRs, and incidents |
| `/api/memory/adrs` | `POST` | Create a new Architectural Decision Record |
| `/api/memory/incidents` | `POST` | Log a new post-mortem incident |
| `/api/auth/me` | `GET` | Active user profile and permissions |
| `/api/auth/login` | `POST` | Switch RBAC role or validate VCS handle |
| `/api/auth/logout` | `POST` | Reset session to default profile |

---

## License
Released under the [MIT License](LICENSE).
