# CampusVote Production-Hardening Checklist

Status key: `[ ]` pending, `[~]` in progress, `[x]` done

## Phase 0 — Baseline (verify current state)
- [x] CI green on `main`
- [x] Backend cookie-CSRF guard in place for all roles, bearer exempt
- [x] Public results gated on COMPLETED before cache/tally
- [x] Refresh rotation revokes family on reuse; tabs serialize via Web Locks
- [x] Biometric gate removed; `/auth/biometric` retired
- [x] Ledger path is unlinkable anchor (ballotId/electionId/receiptHash/castDate only)
- [x] Migration endpoint failure now fails fast (nonzero exit)
- [x] Voter responses strip password/aadhar_hash

## Phase 1 — Establish isolated baseline
- [ ] Work in clean branch/worktree off reviewed `main` revision
- [ ] Record baseline CI result (backend lint+tests, frontend lint+build, audit gate)
- [ ] Map all manual JWT verification, credential-setting endpoints, role/tenant guards, WebSocket producers, schema-mutating code, deployment commands

## Phase 2 — Secure browser + API authentication boundary
- [ ] Remove JWT from browser login/refresh JSON responses
- [ ] Preserve bearer API clients through separate explicit non-browser token exchange flow
- [ ] All manual token consumers use same signature/issuer/audience/expiry/revocation as protected routes
- [ ] Logout fails visibly if access-token OR refresh-family revocation fails (no silent success)
- [ ] Origin + Fetch Metadata validation on credential-setting pre-auth routes
- [ ] Retain appropriate cross-origin SPA access for configured trusted origins
- [ ] Tests: revoked SUPER_ADMIN access, replayed/expired credentials, login-CSRF attempts, browser responses without JWT, explicit bearer issuance, logout failure behavior

## Phase 3 — Retire unsafe legacy enrollment
- [ ] Remove `/auth/register-voter` endpoint (retire, return deliberate deprecation/unsupported response)
- [ ] Remove its CSRF exemption
- [ ] Update stale API contract/OpenAPI to identify supported registration endpoint
- [ ] Test: removed route cannot create active/approved voters, claim Aadhaar identifiers, or squat accounts
- [ ] Preserve intentional signup behavior (institutional signup + pending approval workflow)

## Phase 4 — Enforce object-level authorization
- [ ] Create test-backed route/method/role/tenant matrix
- [ ] Centralize and apply organization/election/district scoping to:
  - Preview/export results
  - Status proposals
  - Voter participation status
  - Voter/student records
  - Booth operations
- [ ] Deny by default; avoid broad shared scope helpers
- [ ] Tests: owner, same-tenant, cross-tenant, super-admin, observer, voter for sensitive resources
- [ ] Negative cross-tenant tests for preview/export, participation status, proposals, voter/student records, booth workflows

## Phase 5 — Scope and minimize realtime events
- [ ] Replace role-only broadcasts with event/tenant/election authorization
- [ ] Where no safe scope exists, stop broadcasting sensitive event
- [ ] Serialize allowlisted DTOs instead of ORM models
- [ ] Remove PII from student/SOS/fraud event payloads; remove vote-choice and fine-grained timing data
- [ ] WebSocket connection-level test for cross-tenant isolation

## Phase 6 — Move migration work to one release step
- [ ] Deployment: new Release/pre-deploy migration job runs before API workers start
- [ ] Web workers start only after migration step succeeds
- [ ] `initializeDatabases()`: production skips `sequelize.sync()`; schema evolution only via versioned migrations
- [ ] Keep advisory lock, checksum mismatch failure, verified TLS, nonzero exit
- [ ] Confirm lock release and transaction ownership after refactoring
- [ ] PostgreSQL CI services + migration tests (clean bootstrap, upgrade path, idempotency, checksum drift, failed migration recovery, lock behavior)

## Phase 7 — Align tests, contracts, ops docs
- [ ] Fix/remove invalid root test commands (`test:integration`, `test:e2e`, `test:load`)
- [ ] Add frontend test runner or document that browser flows aren't covered
- [ ] Update OpenAPI, README, threat model, migration runbook for separate bearer flow, retired registration, tenant access policy, event audiences, release-step behavior
- [ ] Review dependency exceptions at each release
- [ ] Keep CI audit gate failure behavior explicit
- [ ] Run CI-equivalent backend/frontend checks, PostgreSQL migration/recovery tests, audit gates, secret scanning, browser security/access tests
- [ ] Report changes, migration/rollback procedure, checks not run, residual risks
