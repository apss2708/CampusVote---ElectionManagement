# CampusVote — ElectionOS

![Node >=20](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)
![React + Vite](https://img.shields.io/badge/React-%2B%20Vite-61DAFB?logo=react&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/license-all--rights--reserved-lightgrey)

A complete election management system for universities and student
organizations: import a student roll, define departments and candidates, open
the polls, cast ballots, publish results, and keep an append-only record of
every privileged action.

Can be hosted end to end on a free hosting stack — see [DEPLOYMENT.md](DEPLOYMENT.md).

## 🔗 Live Links

| Resource | Link |
|---|---|
| **Live frontend demo (Vercel)** | https://campus-vote-election-management.vercel.app |
| **Source code (GitHub)** | https://github.com/apss2708/CampusVote---ElectionManagement |

The frontend is deployed on Vercel from the `main` branch (GitHub
integration — pushes auto-deploy). It currently serves the public
pages (landing, about, policy, and demo walkthrough); authenticated
flows (sign-in, dashboards, voting) require the backend deployment
described in [DEPLOYMENT.md](DEPLOYMENT.md) (Render + Neon + MongoDB
Atlas + Upstash) and will show a connection error until that is live.

---

## What it does

**Election lifecycle**
- Create elections with a voting window, move them through
  `upcoming → active → completed → cancelled`, and delete ones that never ran
- Multi-party approval for status changes, with a direct path for
  super-admins
- Results published on a public page the moment polls close, tallied from
  the ballot records in the database (an optional Hyperledger Fabric
  *anchor* — ballot id + receipt hash + date only — can be enabled with
  `FABRIC_ENABLED=true`; it never carries voter or choice data)

**Voters**
- Sign in with an institutional email or an Aadhaar number plus password
  (Aadhaar numbers are stored only as keyed HMACs, never in plaintext)
- Sessions are HttpOnly cookies: 15-minute access tokens renewed silently
  by rotating refresh tokens (reuse of a rotated token revokes the family)
- Eligibility and prior participation are checked before the ballot opens,
  and the election's state/window is re-checked under lock inside the
  vote transaction
- Participation (`voter + election`) and ballots (`choice + receipt hash`)
  are stored in separate tables with no shared identifier, written
  atomically — the database cannot join who voted to how they voted
- One ballot per voter per election, enforced by a database constraint *and*
  re-checked inside the transaction that writes the ballot
- Every ballot returns a 64-character receipt token that can be checked in
  the public verification portal — the check confirms the ballot was
  recorded and never returns the choice
- Multi-language ballot (English, Hindi, Tamil, Bengali, Telugu, Marathi)
  with voice guidance

**Administration** (Returning Officer workspace)
- Voter roll import from Excel or CSV, with bulk validation
- Candidate applications with approve/reject, plus direct candidate entry
  (position, manifesto, district)
- Student management, registration review, and audit log viewers with CSV export
- Election simulation and turnout monitoring from the dashboard
- Role-scoped accounts: a `SUPER_ADMIN` can create further administrators
  with `ELECTION_OFFICER` or `SUPER_ADMIN` roles
- Sessions recover silently via refresh tokens; a truly dead session
  (revoked/expired beyond refresh) returns the user to sign-in instead of
  leaving a logged-in-looking workspace with failing buttons
- Logout revocation persists in the database (`revoked_tokens`), so it
  survives restarts and multiple instances

**Operations**
- Observer desk over WebSocket (when `VITE_API_WS_URL` is configured):
  turnout and alerts, authenticated by role at upgrade
- Booth sessions, custody chain, and eligibility policies in Field ops
- Append-only audit log of privileged actions, with credential redaction
- CI gates high/critical dependency findings (dated exceptions only —
  see [audit exceptions](docs/security/audit-exceptions.md))

---

## Routes

| Path | Who | What |
|------|-----|------|
| `/` | anyone | Landing page |
| `/results` | anyone | Public election results |
| `/verify` | anyone | Receipt verification portal |
| `/about`, `/privacy`, `/terms` | anyone | Policy pages |
| `/login`, `/signup` | anyone | Sign in / register |
| `/app/voter` | voter | Ballot |
| `/app/candidate` | student | Candidate application |
| `/app/observer` | observer | Live monitoring |
| `/app/dashboard` | admin | Returning Officer workspace |
| `/app/students` | admin | Student roll management |
| `/app/settings` | signed-in | Account settings |

---

## Quick start (local)

Prerequisites: Node ≥ 20 and a PostgreSQL database (or set
`USE_SQLITE=true` in `backend/.env` for a file-backed database).
Copy `backend/.env.example` to `backend/.env` and set the secrets —
production (`NODE_ENV=production`) refuses to boot without them:

```bash
# Backend — port 3000
cd backend && cp .env.example .env   # set DATABASE_URL + secrets, then:
npm install && npm run db:seed && npm start

# Frontend — port 3002 (second terminal)
cd ../frontend && npm install && npm run dev
```

Seed output ends with the credentials below. The seeder is idempotent.

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `admin123` |
| Voter | `stu0001@krmangalam.edu` | `Vote@1234` |

Students `STU0001`–`STU0100` are preloaded on the roll.

---

## Architecture

```
 React + Vite SPA
        │  HTTPS (HttpOnly cookies)
        ▼
 Express API  ── WebSocket (/ws, authenticated) ──▶  Observer desk
        │
        ├── PostgreSQL   elections, voters(students), candidates,
        │                participations (who voted) ⟂ ballots (choice)
        ├── MongoDB      audit log (append-only, redacted)
        └── Redis        results cache, rate limiting (optional)

 Optional adapter: Hyperledger Fabric ballot anchor (FABRIC_ENABLED).
 The ledger receives only {ballotId, electionId, receiptHash, castDate}
 — never voter or choice identifiers — and the database tally is the
 source of truth when it is not reachable.
```

### Project structure

```
backend/         Node.js + Express API, Sequelize models, seed script
frontend/        React + Vite app (public pages, admin, voter, observer)
scripts/         CI dependency-audit gate (check-audit.js)
docs/            Design specifications (architecture, API, security)
backend/tests/   Jest suite (API integration on SQLite, unit tests)
```

---

## Security

Facts about the running system, not aspirational ones:

- Passwords stored as salted bcrypt hashes (cost 12); never in plaintext.
  Aadhaar numbers exist only as keyed HMAC-SHA256 hashes
- HTTPS in transit; Helmet sets the HTTP security headers; production
  refuses to start without explicit secrets (no baked-in defaults)
- Sessions: browser logins are cookie-only (no JWT in JSON; login-CSRF
  Origin guard on credential endpoints); non-browser API clients use the
  explicit `POST /api/v1/auth/token-exchange` Bearer flow (no cookies).
  15-minute JWT access tokens in HttpOnly cookies, rotating
  refresh tokens (hashed at rest, reuse revokes the family), DB-backed
  logout revocation, and CSRF enforcement on every cookie-authenticated
  unsafe request (bearer-token clients are exempt by policy)
- Vote casting requires a voter token (identity from the token, never
  the body); election state and window are re-checked under lock inside
  the transaction
- Participation and ballots are separate tables with no shared
  identifier: the database cannot join who voted to how they voted.
  Ballot choices are never returned by verification or public results —
  only totals and recording confirmation
- Privileged routes are role-checked server-side (status, export,
  audit, WebSocket upgrade); vote/audit/telemetry payloads never combine
  voter and choice identifiers, and audit details are credential-redacted
- Rate limiting on authentication, voting, and results endpoints

## Testing & CI

GitHub Actions runs on every push/PR to `main`: backend lint + syntax
build + test suite, a PostgreSQL migration job (clean bootstrap →
idempotent re-run → checksum-drift must fail closed), frontend tests +
lint + build, gitleaks secret scanning, and a dependency-audit gate that
fails on high/critical findings (dated exceptions only, see
[audit exceptions](docs/security/audit-exceptions.md)).

Measured suite state (2026-12-29, re-measure before quoting):

| Suite | Tests | Coverage / gate |
|---|---|---|
| Backend Jest (`backend/tests/`) | 83 tests, 11 files | `npm test` enforces ratchet thresholds in `backend/package.json` (lines 41 / statements 40 / functions 39 / branches 27; measured 42.7 / 42.1 / 41.7 / 28.3) |
| Frontend Vitest (`frontend/src/**/*.test.js`) | 21 tests (API client + auth flows) | No coverage gate yet |
| Load (Artillery, manual CI job) | See [load report](docs/testing/load-report.md) | p95 < 2s / p99 < 5s budgets in profile |

Run locally: `npm run test:backend`, `npm run test:frontend`,
`npm run test:integration` (full backend suite without coverage).

---

## Documentation

- **[Deployment guide](DEPLOYMENT.md)** — free-tier stack (Vercel, Render,
  Neon, MongoDB Atlas, Upstash)
- **[Migration & restore runbook](docs/security/migration-runbook.md)** —
  backup/restore procedure for the irreversible 2026-12-23 migrations
- **[Audit exceptions](docs/security/audit-exceptions.md)** — dated,
  justified high/critical dependency exceptions gating CI
- **[System architecture](docs/architecture/LIFECYCLE_AND_ROLES.md)** ·
  **[Data model](docs/architecture/DATA_MODEL.md)** ·
  **[API contracts](docs/architecture/API_CONTRACTS.md)** ·
  **[OpenAPI spec](docs/api/openapi.yaml)**
- **[Threat model](docs/security/THREAT_MODEL.md)** ·
  **[Tech stack](tech_stack.md)**

---

## Status

Working and verified end to end: election creation and status flow, voter
roll import, candidate applications, ballot casting with double-vote
rejection (per-election participation, fail-closed ledger check),
receipt verification, public results, audit logging, administrator
management, cookie sessions with refresh rotation and DB-backed
revocation, and a gated CI pipeline.

The Hyperledger Fabric integration in `backend/src/services/` is
opt-in (`FABRIC_ENABLED`) and records only unlinkable ballot anchors;
results and monitoring run from the database and WebSocket/REST when
it is absent. There is no biometric authentication, ZKP, or ML service
in the deployed path.

---

## Disclaimer

CampusVote is intended for institutional and student elections. It is not a
substitute for the legal and procedural requirements of statutory elections;
an institution remains responsible for its own voter rolls, eligibility rules,
and grievance process.
