# Threat Model — CampusVote (as built)

Scope: the deployed system — React/Vite SPA, Express/Sequelize API,
PostgreSQL, MongoDB audit log, optional Redis/Fabric/Kafka. This
document describes controls that exist in code today; aspirational
controls from earlier drafts (biometric auth, ZKPs, ballot encryption,
IoT terminals) were removed and are listed under "Explicitly not
provided" so nobody mistakes them for protections.

## Assets

| Asset | Why it matters |
|---|---|
| Ballot choices | Secrecy of the vote is the core promise |
| Participation records | Who voted (not how) — sensitive in small electorates |
| Voter credentials / Aadhaar identifiers | Account takeover + identity exposure |
| Election configuration (candidates, windows, eligibility) | Integrity of the ballot definition |
| Audit log | Forensic record of privileged actions |
| Session/refresh tokens | Full account impersonation |

## Actors & trust boundaries

- **Voter** — authenticated by email+Aadhaar-or-password login; token
  identity is authoritative server-side.
- **Election officer / admin** — manages elections, rolls, candidates;
  scoped admins can only touch elections they created (super-admin
  excepted). Admins can see *who participated*; by design they cannot
  join that to choices (separate tables, no shared key).
- **Observer/auditor** — read-mostly: turnout, results preview/export,
  audit log.
- **Anonymous internet** — public results (totals only) and receipt
  verification (existence only).
- **Database operator** — can read participations and ballots, but the
  schema gives them no join key; day-granularity ballot dates and
  small candidate pools still bound the anonymity set (see residuals).
- **Optional integrations** — Fabric ledger (anchor-only, off by
  default), Kafka telemetry (aggregate only, off by default), ML
  health probe (read-only). None receive voter+choice together.

## Threats → implemented controls

| Threat | Control |
|---|---|
| Cast a vote as someone else | Voter JWT required on `/votes/cast`; identity from token, body mismatch rejected |
| Double voting / replay | Unique (voter, election) participation constraint + in-transaction recheck under voter lock; client nonce single-use; ledger "already voted" fails closed when enabled |
| Vote after polls close / in a cancelled election | Election state + window re-checked on the locked election row inside the vote transaction |
| Privilege escalation via UI/localStorage | Server-side role + ownership checks on every privileged route; localStorage holds only non-authoritative profile display data |
| Token theft (XSS) | Access token in HttpOnly cookie (JS cannot read it); 15-min expiry; unique `jti` so revocation is per-session |
| Token theft (leaked/replayed refresh) | Refresh tokens hashed at rest, single-use with rotation; reuse of a rotated token revokes the whole family; logout revokes both tokens in DB |
| CSRF on cookie-authenticated mutations | Central guard: every unsafe cookie-authenticated request (any role) must present the HMAC-bound CSRF token; bearer clients exempt by policy; pre-auth endpoints exempt |
| Login CSRF (victim forced into attacker's session) | Credential-setting endpoints reject untrusted Origin / cross-site Fetch Metadata and non-JSON bodies; trusted origins = `CORS_ORIGIN` (+ localhost in dev) |
| JWT leaked via login JSON to browser JS | Browser login/refresh JSON never contains a JWT (HttpOnly cookie only); non-browser Bearer tokens come solely from the explicit `POST /auth/token-exchange`, which sets no cookies |
| Revoked token accepted by manual verifiers | `GET /auth/verify` and admin-creation elevation use DB-revocation-aware verification; `authenticate` and the CSRF guard enforce the same issuer/audience/expiry as issued tokens |
| Legacy enrollment squatting accounts | `POST /auth/register-voter` retired (410, creates nothing, CSRF exemption removed); only institutional signup + pending approval creates voters |
| Cross-tenant reads (results preview/export, proposals, participation status) | Object-level checks: non-SUPER_ADMIN admins/observers access only elections they created; participation status is same-district only; deny by default |
| Realtime cross-tenant leakage | WebSocket broadcasts are role-audienced AND tenant-scoped (owning admin / district; SUPER_ADMIN all) with allowlisted DTOs — student events carry no ORM dump beyond the owning admin's own records, SOS/fraud are district-scoped, vote events carry electionId+castDate only |
| Forged audit entries | Audit creation restricted to admins; audit details credential-redacted before persist |
| Session fixation via dead token | Dead-token 401s clear cookies server-side; client refreshes once, then returns to sign-in |
| Credential stuffing | Login rate limiting (failures only), bcrypt cost 12 |
| Default-secret deployment | Production refuses to boot without explicit secrets/credentials |
| Results tampering via API | Tally reads ballots table; status changes are proposal-gated for non-super-admins in production; privileged actions audited |
| PII at rest | Aadhaar only as keyed HMAC-SHA256; no biometric templates stored anywhere |

## Privacy model (what separation does and doesn't give)

- `participations(voter_id, election_id, participated_at)` and
  `ballots(ballot_id, election_id, candidate_id, receipt_hash,
  cast_date)` are written atomically in one transaction but share **no
  identifier**. Audit success entries, telemetry, dead-letter and
  ledger/outbox payloads likewise never combine voter and choice.
- Receipts are 256-bit random tokens; only SHA-256 is stored, so the
  stored hash cannot be brute-forced over the candidate space.
- **Residual correlations (accepted, documented):** ballot `cast_date`
  (day granularity) plus participation timestamps bound the anonymity
  set in small elections; an operator with both tables can still
  narrow choices statistically. Participation itself is visible to
  admins by operational necessity. Choice secrecy therefore rests on
  access control + no-join schema, not cryptography.

## Explicitly not provided

- **No biometric authentication.** An earlier hash-only check verified
  nothing and was removed; the booth verification endpoint fails
  closed for unenrolled voters and the operative path is supervisor
  manual override. (A `@simplewebauthn/server` dependency remnant and
  an unused passkey table were removed from the codebase.)
- **No zero-knowledge proofs.** The former "ZKP" was a SHA-256
  commitment comparison and has been deleted; receipts are random
  tokens, not proofs.
- **No ballot encryption / verifiable tally.** Choices are stored as
  candidate references behind database access control. Anyone claiming
  end-to-end verifiability for this deployment is wrong.
- **No IoT terminals, no SMS/email voting, no password reset,
  no account lockout, no MFA.** Login throttling + short token
  lifetimes are the current mitigations.
- **Ledger (optional):** when enabled it stores only ballot anchors
  (`RecordBallotAnchor`); it is an inclusion log, not a tally source.

## Operational notes

- Migrations that destroy join/plaintext data are irreversible —
  follow [migration-runbook.md](migration-runbook.md) (backup →
  scratch rehearsal → apply → verify counts).
- Dependency advisories gate CI; exceptions expire (see
  [audit-exceptions.md](audit-exceptions.md)).
- `/ready` reports per-dependency readiness without internals;
  `/health` is liveness only.
