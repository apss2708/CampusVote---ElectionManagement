# Election Lifecycle & Roles (as implemented)

## Lifecycle

| Phase | What happens | Server enforcement |
|---|---|---|
| Registration | Institution imports the student roll (Excel/CSV); voters sign up with email/Aadhaar + password and are approved by an officer | `pending → active` approval flow; Aadhaar stored only as keyed HMAC |
| Eligibility verification | At ballot time the server evaluates the voter against the election's rules and confirms no prior participation in this election | In-transaction checks (below) |
| Voting | Voter confirms identity/session, selects, confirms. Participation + ballot written atomically | Election state/window re-checked on the locked election row; unique participation constraint; replay nonce |
| Close | Officer completes the election (multi-party approval unless super-admin, per `ENFORCE_MULTI_PARTY_APPROVAL`) | Status transitions validated; proposals auditable |
| Tally & publication | Results computed from ballots; public page shows totals | Receipt verification returns existence only |
| Audit | Privileged actions append-only in MongoDB, credential-redacted | Audit creation restricted to admins |

There is no biometric enrolment, no device/terminal phase, and no
blockchain recording step in the deployed lifecycle. An optional
Fabric *anchor* (ballot id + receipt hash + date, no voter/choice
data) can be enabled with `FABRIC_ENABLED=true`; tallying never
depends on it.

## Roles

Tokens carry `role` (voter/admin/observer/supervisor/auditor claims
derived from admin sub-roles) plus, for admins, `adminRole`.

| Capability | Voter | Election officer (`ELECTION_OFFICER`) | Super-admin (`SUPER_ADMIN`) | Observer / Auditor |
|---|---|---|---|---|
| Sign in, view ballot, cast own vote | ✅ | — | — | — |
| Check own participation status | ✅ (self) | ✅ (any) | ✅ | — |
| Create/update elections, candidates | — | ✅ (own scope) | ✅ | — |
| Change election status | — | via proposal + approval | ✅ direct | — |
| Review registrations & candidate applications | — | ✅ | ✅ | — |
| Import voter roll / students | — | ✅ | ✅ | — |
| View results preview & export CSV | — | ✅ | ✅ | ✅ |
| View audit log | — | ✅ | ✅ | ✅ |
| Create admin accounts | — | — | ✅ | — |
| Public receipt verification | anyone (existence confirmation only, no choice) ||||

Notes that differ from earlier drafts of this document:

- **No Device Technician / Election Commissioner roles exist.** Admin
  sub-roles are `SUPER_ADMIN`, `ELECTION_OFFICER`, `TECHNICAL_ADMIN`,
  `OBSERVER`, `SUPERVISOR`, `AUDITOR`.
- **No biometric authentication anywhere.** Booth identity checks
  fail closed for unenrolled voters; the operative path is the
  supervisor manual-override workflow.
- **Recount** is a procedural/officer process over the ballots table;
  the schema separation (participation ⟂ ballot) is what makes a
  recount possible without exposing choices. There is no separate
  recount endpoint or blockchain re-verification step.
