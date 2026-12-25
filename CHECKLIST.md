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
- [~] Work in clean branch/worktree off reviewed `main` revision (work continued on `main` per prior flow; tree was verified clean/in-sync at session start)
- [x] Record baseline CI result (backend lint+tests, frontend lint+build, audit gate) (all run green locally this session; see Phase 7)
- [x] Map all manual JWT verification, credential-setting endpoints, role/tenant guards, WebSocket producers, schema-mutating code, deployment commands

## Phase 2 — Secure browser + API authentication boundary
- [x] Remove JWT from browser login/refresh JSON responses (`POST /auth/token-exchange` added; login/refresh JSON token-free, cookie-only)
- [x] Preserve bearer API clients through separate explicit non-browser token exchange flow (`POST /api/v1/auth/token-exchange`, no cookies set)
- [x] All manual token consumers use same signature/issuer/audience/expiry/revocation as protected routes (`verifyTokenWithRevocation` in `/auth/verify` + admin-register; `authenticate`/CSRF guard now enforce issuer/audience)
- [x] Logout fails visibly if access-token OR refresh-family revocation fails (no silent success) (already 500 `LOGOUT_REVOCATION_FAILED`; verified in auth.routes.js)
- [x] Origin + Fetch Metadata validation on credential-setting pre-auth routes (`preAuthBrowserGuard`: trusted Origin = CORS_ORIGIN, cross-site Fetch Metadata, JSON content-type)
- [x] Retain appropriate cross-origin SPA access for configured trusted origins (CORS_ORIGIN allowlist drives the Origin check)
- [x] Tests: revoked SUPER_ADMIN access, replayed/expired credentials, login-CSRF attempts, browser responses without JWT, explicit bearer issuance (logout-failure path is code-verified; fault injection not added)

## Phase 3 — Retire unsafe legacy enrollment
- [x] Remove `/auth/register-voter` endpoint (retire, return deliberate deprecation/unsupported response) (410 `REGISTRATION_RETIRED`)
- [x] Remove its CSRF exemption
- [x] Update stale API contract/OpenAPI to identify supported registration endpoint (`/auth/signup-voter` pending-approval; retired route noted)
- [x] Test: removed route cannot create active/approved voters, claim Aadhaar identifiers, or squat accounts (`api.test.js` retired-route block)
- [x] Preserve intentional signup behavior (institutional signup + pending approval workflow)

## Phase 4 — Enforce object-level authorization
- [~] Create test-backed route/method/role/tenant matrix (covered for results preview/export, status proposals, participation status, voter shaping; booth ops rely on existing supervisor scoping, no new negative test)
- [x] Centralize and apply organization/election/district scoping to:
  - Preview/export results (owner-only for non-SUPER_ADMIN)
  - Status proposals (owner-only via canAccessElection, observer included)
  - Voter participation status (same-district for non-SUPER_ADMIN)
  - Voter/student records (credential stripping + admin scoping, existing)
  - Booth operations (existing supervisor scoping, unchanged)
- [x] Deny by default; avoid broad shared scope helpers
- [x] Tests: owner, same-tenant, cross-tenant, super-admin, observer, voter for sensitive resources (api.test.js Phase 4 block)
- [x] Negative cross-tenant tests for preview/export, participation status, proposals, voter/student records (booth workflows: existing coverage only)

## Phase 5 — Scope and minimize realtime events
- [x] Replace role-only broadcasts with event/tenant/election authorization (role audience + tenant scope; SUPER_ADMIN all)
- [x] Where no safe scope exists, stop broadcasting sensitive event (VOTE_CAST/VOTE_TALLY remain role-audienced but carry only electionId(+castDate/tallies) — no personal data)
- [x] Serialize allowlisted DTOs instead of ORM models (student events)
- [x] Remove PII from student/SOS/fraud event payloads; remove vote-choice and fine-grained timing data (student DTO stays within owning-admin scope, who already has HTTP access)
- [x] WebSocket connection-level test for cross-tenant isolation (real sockets in api.test.js + unit scope tests)

## Phase 6 — Move migration work to one release step
- [x] Deployment: new Release/pre-deploy migration job runs before API workers start (Render `preDeployCommand`; workers run plain `npm start` — live-Render verification pending service creation)
- [x] Web workers start only after migration step succeeds (preDeployCommand gates the deploy)
- [x] `initializeDatabases()`: production skips `sequelize.sync()`; schema evolution only via versioned migrations (`ensureSchemaCompatibility` also prod-gated)
- [x] Keep advisory lock, checksum mismatch failure, verified TLS, nonzero exit (`DATABASE_SSL=false` local/CI-only opt-out added)
- [x] Confirm lock release and transaction ownership after refactoring (local PG rehearsal: bootstrap + idempotent rerun + drift failure)
- [x] PostgreSQL CI services + migration tests (clean bootstrap, idempotency, checksum drift in CI `migrations` job; upgrade-path + lock contention covered by runbook rehearsal, not CI)

## Phase 7 — Align tests, contracts, ops docs
- [x] Fix/remove invalid root test commands (`test:integration` → real Jest suite; `test:e2e`/`test:load` removed with stale tests/load+tests/pilot harnesses)
- [x] Add frontend test runner or document that browser flows aren't covered (documented in README: no frontend runner; backend suite + manual QA)
- [x] Update OpenAPI, README, threat model, migration runbook for separate bearer flow, retired registration, tenant access policy, event audiences, release-step behavior (also fixed pre-existing duplicate `components:` block in openapi.yaml)
- [~] Review dependency exceptions at each release (gate verified passing; exceptions expire 2027-06-23 — review then)
- [x] Keep CI audit gate failure behavior explicit (unchanged; verified locally PASSED)
- [x] Run CI-equivalent backend/frontend checks, PostgreSQL migration/recovery tests, audit gates (backend 83/83 tests, lint, frontend lint+build, audit gate, local PG migration rehearsal; gitleaks + browser tests run in CI/manual QA, not locally)
- [x] Report changes, migration/rollback procedure, checks not run, residual risks (final report + migration runbook)
