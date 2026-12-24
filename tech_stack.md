# Technology Stack

What actually runs in production today. (Supersedes the earlier
aspirational spec, which described IoT/blockchain/ML layers that were
removed from the codebase.)

## Core

| Layer | Technology | Role |
|---|---|---|
| Frontend | React 18 + Vite 5 SPA (`frontend/`) | Public pages, voter ballot, Returning Officer workspace, observer desk |
| Backend | Node ≥20 + Express 4 (`backend/`) | REST/WebSocket API, Sequelize models |
| Relational DB | PostgreSQL via Sequelize 6 (`pg`) | Elections, voters/students, candidates, participations, ballots, tokens |
| Audit DB | MongoDB via Mongoose 9 | Append-only audit log (credentials redacted) |
| Cache | Redis (`redis`) — optional | Results cache, rate-limit store support, Fabric stale cache |
| Realtime | `ws` on `/ws` | Observer telemetry broadcasts, authenticated at upgrade |

SQLite (`sqlite3`) is a local-dev/test fallback only (`USE_SQLITE=true`).

## Optional integrations (off by default)

| Integration | Enable with | Behaviour when off |
|---|---|---|
| Hyperledger Fabric anchor | `FABRIC_ENABLED=true` | Ledger calls fail fast; database tally is truth. When on, only unlinkable anchors are recorded (`ballotId`, `electionId`, `receiptHash`, `castDate`) via `RecordBallotAnchor` |
| Kafka telemetry | `KAFKA_BROKER=...` | Publishing is a no-op (aggregate events only — never voter+choice) |
| ML fraud service | `PYTHON_ML_SERVICE_URL` | Health reported `offline`; alerts are rule-based |

## Key frontend libraries

React Router 7 (SPA routing), Chart.js (observer charts), Framer Motion
( micro-interactions), Lucide icons, SheetJS `xlsx` (client-side
spreadsheet import — see dated exception in
[docs/security/audit-exceptions.md](docs/security/audit-exceptions.md)).

## Key backend libraries

`jsonwebtoken` (15-minute access tokens), `bcryptjs` (cost 12),
`helmet`, `cors` (explicit origin allowlist), `express-rate-limit`,
`express-validator`, `winston` (redacting logger), `prom-client`
(metrics, `/metrics` when scraped).

## Security controls (implemented)

- HttpOnly cookie sessions: short-lived access JWT (unique `jti`),
  rotating refresh tokens hashed at rest with family reuse detection,
  DB-backed revocation (`revoked_tokens`), CSRF double-submit cookie
  on admin routes
- Production fails fast without explicit secrets (`JWT_SECRET`,
  `CSRF_SECRET`, `ENCRYPTION_MASTER_KEY`, `AADHAAR_HMAC_KEY`) — no
  baked-in defaults
- Aadhaar numbers stored only as keyed HMAC-SHA256
- Ballot/participation split with no join key; receipts are random
  256-bit tokens, only SHA-256 stored
- Vote casting is transactional with election-state recheck under lock,
  per-election participation uniqueness, and nonce replay protection
- Role checks on privileged routes and WebSocket upgrade

## Deployment

Vercel (frontend) + Render (backend) + Neon (Postgres) + MongoDB Atlas
+ Upstash (Redis) — $0/month free tiers. See [DEPLOYMENT.md](DEPLOYMENT.md).
GitHub Actions CI enforces lint/tests/build plus a high/critical
dependency-audit gate with dated exceptions.
