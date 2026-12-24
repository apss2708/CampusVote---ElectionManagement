# Security Protocols — Quick Reference

> **Note:** Full analysis lives in
> [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md).
> This page lists only controls implemented in the running code.

---

## Authentication & sessions

- **Passwords:** bcrypt (cost 12), never stored or logged in plaintext
- **Sessions:** HttpOnly cookies — 15-minute JWT access token (unique
  `jti`) + rotating refresh token (hashed at rest, single-use, family
  reuse detection, 30-day TTL)
- **Revocation:** logout revokes access + refresh family in the
  database (`revoked_tokens` / `refresh_tokens`), surviving restarts
- **CSRF:** double-submit cookie (`csrf_token`) HMAC-bound to the
  admin identity, enforced on state-changing admin routes in production
- **Lockout surface:** login rate limiting (5 attempts / 15 min/IP,
  failures only) — no account-lockout or password-reset flow yet
- **Aadhaar:** accepted only as a second username with the account
  password; stored solely as a keyed HMAC-SHA256

## Authorization

- Every privileged route is role-checked server-side (admin / observer /
  voter / supervisor); workspace tabs are cosmetic only
- Vote casting takes the voter identity from the verified token, never
  the request body; election state is re-checked under lock inside the
  vote transaction
- Results export: admin/observer. Vote status: self-or-admin.
  Audit-log creation: admin. WebSocket upgrade: authenticated by role

## Vote integrity & ballot secrecy

- **Separation:** `participations` (voter + election) and `ballots`
  (choice + receipt hash + date) share no identifier — the database
  cannot join who voted to how they voted
- **Double-vote:** unique constraint + in-transaction rechecks
  (participation, replay nonce, election state/window); a ledger
  "already voted" answer fails closed when Fabric is enabled
- **Receipts:** 256-bit random tokens; only SHA-256 is stored, so a
  stored hash cannot be brute-forced to a voter/choice pair.
  Verification returns ballot id, election, and date — never the choice
- **Ledger anchor (optional, off by default):** only
  `{ballotId, electionId, receiptHash, castDate}` is ever submitted or
  queued for retry; no voter/choice identifiers
- **No biometric gate:** an earlier hash-only "biometric" check that
  verified nothing was removed (see THREAT_MODEL residual risks)

## Transport, secrets, data protection

- HTTPS enforced in production (redirect + HSTS via Helmet)
- Production **refuses to boot** without explicit
  `JWT_SECRET`, `CSRF_SECRET`, `ENCRYPTION_MASTER_KEY`,
  `AADHAAR_HMAC_KEY` and database credentials — no defaults baked in
- Boot secrets are generated per-deployment (Render Blueprint);
  rotate by replacing env values (accepting that Aadhaar HMACs must be
  re-migrated under a new key)
- Audit/log payloads are credential-redacted (password/token/secret/
  Aadhaar/biometric-shaped keys) before persist/display

## Dependency & CI gates

- GitHub Actions: backend/frontend lint+tests+build, gitleaks secret
  scanning, and a **hard gate** on high/critical `npm audit` findings
  with dated, justified exceptions
  ([docs/security/audit-exceptions.md](docs/security/audit-exceptions.md),
  expiring 2027-06-23)

---

**Last updated:** 2026-12-23 · **Status:** matches the running system;
anything not listed here does not exist (no biometric auth, no ZKP,
no ballot encryption, no IoT terminals).
