# Dependency audit exceptions

CI runs `node scripts/check-audit.js`, which fails on any HIGH or
CRITICAL production-dependency vulnerability (`npm audit --omit=dev`)
unless the package has an exception below with a future expiry.
Expired exceptions fail CI — renew after re-review or remove the
dependency. Machine-readable list: `scripts/audit-exceptions.json`.

| Package | Severity | Why excepted | Mitigation in place | Expires |
|---|---|---|---|---|
| `fabric-network` (+ `fabric-common`, `fabric-protos`, `@grpc/grpc-js`, `jsrsasign`) | high/critical | Fix is the 1.4.20 major rewrite of an unmaintained SDK line | Integration disabled by default (`FABRIC_ENABLED` unset); SDK + circuit breaker lazy-required only when enabled; no ledger calls in deployed path | 2027-06-23 |
| `tar` | high | Transitive via `sqlite3`/`node-gyp`; fix needs tar 8 major upstream | Build-time only (install-script extraction); application code never invokes it | 2027-06-23 |
| `xlsx` (SheetJS) | high | No fixed version published to npm (fixes ship outside the registry) | Client-side only, parsing files explicitly chosen by a signed-in admin; never parsed server-side | 2027-06-23 |
| `@mapbox/node-pre-gyp` | high | Transitive via native `bcrypt` install script (added 2026-12-29 when `bcryptjs` → `bcrypt` for login throughput; same `$2b$` hash format, all existing password hashes still verify) | Build-time only (prebuild download/compile at install); application code loads only the compiled binding, never node-pre-gyp | 2027-06-23 |

Resolved rather than excepted (2026-12-22): `mongoose` 8→9 and
`mongodb` driver (critical SRV-redirect advisories), `react-router`
6→7 (high), and the in-range `npm audit fix` set (`ws`, `body-parser`,
`brace-expansion`, `http-cache-semantics`, `ip-address`,
`proxy-addr`, …). Unused direct dependencies (`nodemailer`, `pdfkit`,
`crypto-js`, `@simplewebauthn/server`, `pg-hstore`) were removed from
the backend manifest instead of being excepted.

Review procedure at expiry: re-run the audit, attempt the upgrade in
a branch with the full test suite + frontend build, and either land
the upgrade or renew the exception with a fresh written justification
and a new expiry (≤ 6 months).

## Review log

- **2026-12-23** — mitigations re-verified in code: Fabric remains
  disabled by default (`FABRIC_ENABLED` unset in deploy configs) and
  the SDK/circuit-breaker are lazy-required; the ledger path now
  submits only unlinkable ballot anchors. `xlsx` is imported only by
  `StudentManagement.jsx` (client-side, admin-selected files).
  `tar` appears only via `sqlite3`/`node-gyp` install scripts.
- **2026-12-29** — added `@mapbox/node-pre-gyp` (via native `bcrypt`,
  replacing pure-JS `bcryptjs` after load testing showed login CPU was
  the single-instance ceiling). Build-time only; re-review at expiry
  (consider a napi-based bcrypt when its concurrent-verify throughput
  is competitive).
  Exceptions stand until 2027-06-23; replacement work for xlsx
  (maintained parser) and the Fabric SDK (upgrade or removal) should
  be scheduled before that date.
