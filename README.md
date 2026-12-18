# CampusVote — ElectionOS

![Node >=20](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)
![React + Vite](https://img.shields.io/badge/React-%2B%20Vite-61DAFB?logo=react&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/license-all--rights--reserved-lightgrey)

A complete election management system for universities and student
organizations: import a student roll, define departments and candidates, open
the polls, cast ballots, publish results, and keep an append-only record of
every privileged action.

Runs end to end on a free hosting stack — see [DEPLOYMENT.md](DEPLOYMENT.md).

---

## What it does

**Election lifecycle**
- Create elections with a voting window, move them through
  `upcoming → active → completed → cancelled`, and delete ones that never ran
- Multi-party approval for status changes, with a direct path for
  super-admins
- Results published on a public page the moment polls close, sourced from the
  ballot ledger when configured and from a real database tally otherwise

**Voters**
- Sign in with an institutional email or an Aadhaar number plus password
- Eligibility and prior voting are checked before the ballot opens
- One ballot per voter per election, enforced by a database constraint *and*
  re-checked inside the transaction that writes the ballot
- Every ballot returns a 64-character receipt that can be checked in the
  public verification portal — the check confirms the ballot was recorded and
  never returns the choice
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
- Expired sessions are detected and returned to sign-in automatically — a
  dead token never leaves a logged-in-looking workspace with failing buttons

**Operations**
- Observer desk over WebSocket: turnout, terminal health, alerts
- Booth sessions, custody chain, and eligibility policies in Field ops
- Append-only audit log of privileged actions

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

```bash
# Backend — port 3000
cd backend && cp .env.example .env   # set DATABASE_URL / JWT_SECRET, then:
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
        │  HTTPS
        ▼
 Express API  ── WebSocket ──▶  Observer desk
        │
        ├── PostgreSQL   elections, voters, students, candidates, ballots
        ├── MongoDB      audit log
        └── Redis        results cache, rate limiting

 Optional adapter: ballot ledger (Hyperledger Fabric). When it is not
 configured, results fall back to a real tally of the ballot records and the
 API reports `source: "database"`.
```

### Project structure

```
backend/         Node.js + Express API, Sequelize models, seed script
frontend/        React + Vite app (public pages, admin, voter, observer)
scripts/         Setup and simulation helpers
docs/            Design specifications (architecture, API, security, ML)
tests/           Test suite

Prototype modules — present in the repo, not required to run or deploy:
blockchain/      Fabric ledger adapter
iot-terminal/    ESP32 voting terminal firmware
ml-service/      Python fraud-detection service
```

---

## Security

Facts about the running system, not aspirational ones:

- Passwords stored as salted bcrypt hashes (cost 12); never in plaintext
- HTTPS in transit; Helmet sets the HTTP security headers
- One vote per voter per election, enforced by a unique constraint plus an
  in-transaction status re-check
- Ballot choices are never returned by the verification portal or the public
  results page — only totals and recording confirmation
- The ballot record does reference the voter, so that a second vote can be
  refused; that access is limited to administrator roles and every privileged
  action is written to the append-only audit log
- Rate limiting on authentication, voting, and results endpoints
- Short-lived JWTs with CSRF protection on state-changing routes

---

## Documentation

- **[Deployment guide](DEPLOYMENT.md)** — free-tier stack (Vercel, Render,
  Neon, MongoDB Atlas, Upstash)
- **[Runbook](RUNBOOK.md)** — operating procedures
- **[System architecture](docs/architecture/LIFECYCLE_AND_ROLES.md)** ·
  **[Data model](docs/architecture/DATA_MODEL.md)** ·
  **[API contracts](docs/architecture/API_CONTRACTS.md)** ·
  **[OpenAPI spec](docs/api/openapi.yaml)**
- **[Threat model](docs/security/THREAT_MODEL.md)** ·
  **[Tech stack](tech_stack.md)**
- Prototype specs: [blockchain](blockchain/README.md) ·
  [IoT firmware](iot-terminal/README.md) ·
  [ML service](ml-service/README.md)

---

## Status

Working and verified end to end: election creation and status flow, voter
roll import, candidate applications, ballot casting with double-vote
rejection, receipt verification, public results, audit logging, administrator
management, and dead-session recovery.

The blockchain, IoT, and ML directories are prototypes. They are not wired
into the deployment path — results and fraud monitoring degrade gracefully to
the database and WebSocket alerts when they are absent.

---

## Disclaimer

CampusVote is intended for institutional and student elections. It is not a
substitute for the legal and procedural requirements of statutory elections;
an institution remains responsible for its own voter rolls, eligibility rules,
and grievance process.
