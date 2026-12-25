# Migration & restore runbook

Applies to the irreversible 2026-12-23 migrations. Read before touching a
production database.

## The migrations

| Order | File / script | Effect | Reversible? |
|---|---|---|---|
| 1 | `backend/src/db/migrations/20261223_separate_participation_ballots.sql` | Splits `voting_records` into `participations` + `ballots`, re-keys saga, drops `voting_records` and `voters.biometric_hash` | **No** — voter↔choice join information is destroyed by design. Rollback = restore backup. |
| 2 | `backend/src/db/migrations/20261223_revoked_tokens.sql` | Creates `revoked_tokens` | Yes (`DROP TABLE revoked_tokens`) |
| 3 | `backend/src/db/migrate-aadhaar-hash.js` (`node src/db/migrate-aadhaar-hash.js`) | Backfills `voters.aadhar_hash` (HMAC), drops plaintext `aadhar_number` | **No** — plaintext is unrecoverable after drop. Rollback = restore backup. |

## Release-step ownership (production)

On Render, ONE release step (`preDeployCommand` in `render.yaml`) runs
BEFORE the new version serves traffic; it runs, in order:

1. `npm run db:sync` — the **only** sanctioned schema sync
   (`CAMPUSVOTE_FORCE_SYNC=1`); creates tables on a fresh database.
   Server boot itself **skips** `sequelize.sync()` in production, so
   schema can only change via this explicit step + reviewed migrations.
   Starting the server directly against an unprepared production
   database fails fast instead of mutating schema implicitly.
2. `npm run db:migrate` — versioned SQL migrations under a Postgres
   advisory lock. Applied
   checksums are verified: editing an already-applied migration file
   fails the run nonzero. The runner owns the transaction (files must
   not contain BEGIN/COMMIT).
3. `npm run db:aadhaar` — Aadhaar HMAC backfill (idempotent).

Only then does the web worker start (`npm start`, no schema mutation).
Rollback of a bad deploy = Render rolls back to the previous deploy;
schema changes still require a restore/new migration per above.

All connections to Neon use verified TLS (`rejectUnauthorized: true`
unless `DATABASE_SSL=false` is set for a local/CI Postgres without TLS —
never in production); local development otherwise uses the
host/password branch without SSL.

## Before applying (all environments)

1. **Backup.** Use a `pg_dump` whose major version matches the server
   (a mismatched client aborts). For Neon, prefer creating a
   **branch** at the current point-in-time — it is instant and
   restorable; if you use `pg_dump`, install the matching client
   (`brew install postgresql@18` for PG18 servers):
   ```bash
   pg_dump "$DATABASE_URL" -Fc -f pre-migration-<date>.dump
   ```
2. **Production-like rehearsal.** Restore into a scratch database and
   run the migrations there first:
   ```bash
   createdb cv_restore_test
   pg_restore -d cv_restore_test pre-migration-<date>.dump
   psql -d cv_restore_test -v ON_ERROR_STOP=1 -f <migration>.sql
   # verify, then: dropdb cv_restore_test
   ```
3. **Run migrations as the application DB user** (the same role the
   server connects as). Tables created by a superuser break the
   server's boot-time `sync()`/index maintenance with
   "must be owner of table" errors — if that happens, transfer
   ownership: `ALTER TABLE <t> OWNER TO <app_user>;`

## Verification queries (after applying)

Ballot separation (counts must match the pre-migration
`voting_records` count, and a known receipt must still resolve):

```sql
SELECT (SELECT count(*) FROM participations) AS participations,
       (SELECT count(*) FROM ballots)        AS ballots;
SELECT to_regclass('public.voting_records') IS NULL AS old_table_gone;
SELECT count(*) FROM ballots WHERE receipt_hash = '<a pre-migration verification_hash>';
```

Aadhaar: `SELECT count(*) FILTER (WHERE aadhar_hash IS NOT NULL), count(*) FROM voters;`
and confirm `aadhar_number` no longer exists in `information_schema.columns`.

Then smoke-test the running server: `GET /ready` (all configured
checks true), admin login, external `GET /api/v1/votes/verify/<receipt>`
returns `verified: true` with no voter/choice fields.

## Rollback

There is no down-migration for #1 and #3 (by design — the whole point
is that the joined/plaintext data stops existing). Rollback means
restoring the pre-migration backup or promoting the pre-migration
Neon branch, then redeploying the previous application version.

## Evidence this procedure was executed (2026-12-22)

- Local Postgres: `pg_dump` backup taken; migration applied
  (2 votes → 2 participations + 2 ballots; one pre-migration receipt
  verified end-to-end through the API).
- Scratch-database rehearsal: restored the local backup into
  `cv_restore_test`, applied migrations 1+2, verified counts and the
  known receipt hash, re-ran migration 1 to confirm idempotency
  (counts unchanged), dropped the scratch DB.
- Neon (seed-only data, 0 votes): branch-equivalent — `pg_dump`
  unavailable (client PG16 vs server PG18 mismatch); data was
  regenerable seed content. Migrations 1–3 applied via `psql`/script
  as the `neondb_owner` role; post-counts verified.
- Neon production-copy rehearsal (2026-12-23, post-migration state):
  dumped Neon with a version-matched PG18 `pg_dump` (98K), restored
  into a scratch PG18.7 instance — counts matched production exactly
  (1 election, 5 voters, 100 students, 5 candidates, 0
  participations/ballots; `aadhar_number` and `voting_records`
  absent). Re-ran all four migrations against the restored copy:
  all idempotent no-ops, counts unchanged. Scratch instance stopped
  and removed; dump retained locally only (never committed).
- Migration-determinism rehearsal (2026-12-24): tampering a tracked
  checksum makes `db:migrate` exit 1 with a mismatch error; restoring
  the row returns exit 0. Full release-step chain (`db:sync` → `db:migrate` → `db:aadhaar`) verified on an
  existing DB and on a fresh empty DB (26 tables, `/ready` ready,
  bootstrap admin login and seed work). Direct production `npm start`
  against an empty DB exits 1 by design (sync skipped). Neon TLS
  verified through the app's Sequelize config with
  `rejectUnauthorized: true`.
