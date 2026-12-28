# Load test report

Last run: **2026-12-29** · Profile: `backend/tests/load/load-test.yml` ·
Seed: `backend/scripts/load-seed.js` (3,000 approved voters, 1 ACTIVE
election, 1 candidate) · Tool: Artillery (via `npx`, not a runtime dep)

## Headline run (PostgreSQL, current code)

Environment: local macOS workstation, PostgreSQL 16 (local), single
Node server process, Artillery on the same machine, `NODE_ENV=test`
(auth/vote rate limiters skipped by design in test env; the results
limiter is not). MongoDB/Redis were the developer `.env` instances.
**This is a local capacity check, not a production measurement** —
re-run the manual CI `load-test` job (or the profile against staging)
before quoting numbers externally.

Profile: 260 virtual users over ~70s (warm-up 2/s → ramp to 5/s →
sustained 5/s → cool-down). Each cast VU does token-exchange + one
vote with a unique seeded voter; results VUs assert the publication
gate (403 while ACTIVE).

| Metric | Result |
|---|---|
| Virtual users created / completed / failed | 260 / 260 / 0 |
| HTTP requests | 486 (all responded) |
| Token-exchange 200 | 226 |
| Cast vote 201 | 220 (6 rejected 409 duplicate — server-side protection working) |
| Results gate 403 | 31 (3 further hits rate-limited 429 by the results limiter) |
| Response time mean / p95 / p99 / max | 135 ms / 334 ms / 392 ms / 556 ms |
| VU session mean / p95 | 258 ms / 408 ms |
| Profile budgets | p95 < 2,000 ms, p99 < 5,000 ms, error rate < 1% — **met** |

## What the earlier runs taught us (kept for honesty)

1. **SQLite run (2,300 VUs):** only 1 cast succeeded; 2,252 requests
   hit 429. Causes: `SQLITE_BUSY` under concurrent casts (SQLite is
   single-writer; production is PostgreSQL) followed by per-IP
   rate-limiter cascade from a single load-generator IP.
2. **PostgreSQL + bcryptjs run (260 VUs):** 216 socket timeouts, only
   147/363 requests answered. Pure-JS `bcryptjs` blocks the event
   loop for ~300 ms per password verification, serializing all
   logins; post-commit Kafka telemetry was also awaited on the cast
   hot path (~1.8 s mean cast latency).
3. **Fixes applied:** native `bcrypt` (threadpool, same hash format),
   fire-and-forget post-commit telemetry/broadcast in `voteService`.
   The headline run above is with both fixes: single sequential
   token-exchange ≈ 250 ms (the residual is bcrypt cost-12 work
   itself, which is inherent).

## Caveats

- Login throughput on one instance is bounded by bcrypt cost 12
  (~230 ms CPU/verify). The profile’s sustained 5/s is sized to that;
  higher staging targets need more instances/cores, not bigger YAML
  numbers.
- Remote dependencies used from `.env` (Atlas/Upstash) add RTTs that
  differ by region; Neon pooler behavior is not represented locally.
- No 100k-row or 10k-TPS claim is made anywhere based on this run.

## How to re-run

```bash
# Disposable DB only — load-seed refuses to run without ALLOW_LOAD_SEED=1
ALLOW_LOAD_SEED=1 LOAD_VOTERS=3000 npm --prefix backend run db:load-seed
PORT=3100 npm --prefix backend start   # DATABASE_URL/USE_SQLITE per your scratch DB
npm --prefix backend run test:load     # writes backend/tests/load/report.json (gitignored)
```

CI: run the **Load test (manual only)** job via `workflow_dispatch`;
the Artillery JSON uploads as a workflow artifact.
