# CampusVote — Free Deployment Guide ($0/month)

Deploy CampusVote online using **Vercel** (frontend) + **Render** (backend) +
**Neon** (PostgreSQL) + **MongoDB Atlas** (audit logs) + **Upstash Redis**
(results cache). No credit card needed for any of them.

```
Voters / Admins
   │
   ▼
Vercel  ── static React app (free)
   │  VITE_API_BASE_URL
   ▼
Render  ── Node API (free, spins down after 15 min idle)
   │
   ├── Neon          (Postgres: elections, voters, students, votes)
   ├── MongoDB Atlas (audit logs)
   └── Upstash       (Redis: results cache, rate limits)
```

The repo already contains everything the platforms need:

| File | Purpose |
|------|---------|
| `render.yaml` (repo root) | Render Blueprint — Render only scans the repo root |
| `frontend/vercel.json` | Vercel config (Vite framework, SPA rewrites, asset caching) |
| `frontend/package-lock.json` | Lockfile so Vercel's `npm ci` works |
| `backend/src/db/seed.js` | Idempotent baseline-data seeder (`npm run db:seed`) |

**You do not need to touch the database schema on a fresh database.**
Render's one pre-deploy release step (`db:sync` → `db:migrate` →
`db:aadhaar`) creates every table before workers start; production
workers themselves never mutate schema. For an *existing* database
created by older versions, the same release step applies the versioned
migrations — read [docs/security/migration-runbook.md](docs/security/migration-runbook.md)
first (they are irreversible by design — back up before applying).

---

## The plan (5 accounts, ~15 minutes)

You create the accounts and paste the connection strings back to the
assistant; the assistant wires the environment variables, triggers both
deploys, and verifies the live site end to end.

| # | Service | What to create | What to copy back |
|---|---------|----------------|-------------------|
| 1 | Neon | Free Postgres project | Pooled connection string |
| 2 | MongoDB Atlas | Free M0 cluster + DB user | SRV connection string |
| 3 | Upstash | Free Redis database | `rediss://` URL |
| 4 | Render | Web service (from GitHub repo) | Service URL (`https://….onrender.com`) |
| 5 | Vercel | Project (from GitHub repo) | Production URL (`https://….vercel.app`) |

---

## Step 1 — Neon (PostgreSQL, free)

1. Go to <https://console.neon.tech> → **Sign up with GitHub**.
2. **Create project** → name it `campusvote`.
   - Postgres version: latest (default)
   - Region: closest to you (default)
3. On the project page, open **Connection string** (a.k.a. "Pooled").
   It looks like:
   ```
   postgresql://neondb_owner:AbC123xyz@ep-xyz-123.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
4. **Copy that whole string** and paste it to the assistant.

> The assistant will run the schema + baseline seed against this database before
> the first deploy, so you never have to run SQL yourself.

## Step 2 — MongoDB Atlas (free M0)

1. Go to <https://cloud.mongodb.com> → **Sign up** (free M0 "Shared" cluster).
2. Build a Database → **M0** (Free) → region close to you → **Create**.
3. **Database Access** → **Add New Database User**
   - Authentication: Username/Password
   - Username: `campusvote` · Password: generate one and save it
   - Role: **Read and write to any database**
4. **Network Access** → **Add IP Address** → **Allow Access from Anywhere**
   (`0.0.0.0/0`). Required: Render's IPs change and the free tier has no
   static egress list.
5. **Overview** → **Connect** → **Connect your application** →
   **Drivers: Node.js** → copy the SRV string:
   ```
   mongodb+srv://campusvote:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
   Replace `<password>` with the password from step 3.
6. **Paste it to the assistant.**

## Step 3 — Upstash Redis (free)

1. Go to <https://console.upstash.com/redis> → sign up with GitHub.
2. **Create Database** → name `campusvote` → **Free** plan → region → Create.
3. On the database page, copy the **Redis URL** (`rediss://…`).
4. **Paste it to the assistant.**

## Step 4 — Render (backend, free)

> Do this **after** Step 1–3; the assistant will give you the exact env-var
> values to paste.

1. Go to <https://render.com> → **Sign up with GitHub**.
2. **New** → **Web Service** → connect your GitHub repo
   (`CampusVote---ElectionManagement`) → **Connect**.
3. Render reads the repo's `render.yaml` Blueprint and pre-fills:
   - Name: `campusvote-backend`
   - Runtime: Node · Root Directory: `backend`
   - Build: `npm install`
   - Pre-deploy (one release step): `db:sync` → `db:migrate` →
     `db:aadhaar`; Start: `npm start` (workers never mutate schema —
     see [migration runbook](docs/security/migration-runbook.md))
   - Health Check Path: `/health`
   - Plan: **Free**
   Confirm these match and click **Apply / Create Web Service**.
4. Open **Environment** → add these values (the Blueprint pre-creates the
   keys; some are marked *Sync: No* and show an empty input):

   | Key | Value |
   |-----|-------|
   | `DATABASE_URL` | Neon string from Step 1 |
   | `MONGODB_URI` | Atlas SRV string from Step 2 |
   | `REDIS_URL` | Upstash URL from Step 3 |
   | `ADMIN_PASSWORD` | `admin123` (so the documented login works) |
   | `CORS_ORIGIN` | your Vercel URL from Step 5 (temporary placeholder until then) |
   | `AADHAAR_HMAC_KEY` | the EXACT key from your local `backend/.env` (not generated — a different key breaks Aadhaar login for existing voters) |

   `JWT_SECRET`, `CSRF_SECRET` and `ENCRYPTION_MASTER_KEY` are
   auto-generated by the Blueprint (`generateValue: true`) — leave them
   as they are. `AADHAAR_HMAC_KEY` is deliberately **manual**
   (`sync: false`): paste the exact key from your local `backend/.env`
   (the key our already-migrated Neon voters were hashed with), or
   Aadhaar login will stop matching the stored hashes (email login is
   unaffected). The server refuses to boot in production while any of
   these secrets is missing or set to a known default.
5. Save → Render builds and deploys (first build ~2–4 min).
6. Copy your service URL, e.g. `https://campusvote-backend.onrender.com`,
   and paste it to the assistant.

### Seed the baseline data (Render shell)

Once the service is **Live**:

1. Render dashboard → `campusvote-backend` → **Shell** tab
2. Type: `npm run db:seed` and press Enter
3. Expected output ends with:

```
🎉 Seed complete
   District : K.R. Mangalam University Campus
   Election : KRMU Student Council Elections 2026 (ACTIVE)
   Students : 100
   Voters   : 5
   Admin    : admin / admin123
   Voter    : stu0001@krmangalam.edu / Vote@1234
```

The seeder is idempotent — running it twice does nothing the second time.
Set `AADHAAR_HMAC_KEY` in the Render environment *before* seeding: voter
Aadhaar numbers are stored as HMACs under that key.

## Step 5 — Vercel (frontend, free)

1. Go to <https://vercel.com> → **Sign up with GitHub**.
2. **Add New** → **Project** → import the same repo → **Import**.
3. In the import screen, expand **All Settings** (do not accept defaults
   blindly):
   - **Root Directory**: `frontend`
   - **Framework Preset**: Vite (auto-detected)
   - **Build Command**: `npm run build` (default)
   - **Output Directory**: `dist` (default)
4. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://campusvote-backend.onrender.com`
     (the URL from Step 4)
5. **Deploy** → wait for the green check (~1 min).
6. Copy the production URL, e.g. `https://campusvote.vercel.app`, and paste
   it to the assistant.

## Step 6 — Connect the two (assistant does this)

The backend must allow the frontend's origin. The assistant sets:

```
CORS_ORIGIN = https://your-site.vercel.app
```

on Render (which triggers an automatic redeploy), then verifies:

- `GET https://campusvote-backend.onrender.com/health` → `{"status":"healthy"}`
- `GET https://campusvote-backend.onrender.com/ready` → `{"status":"ready","checks":{"postgres":true,"mongodb":true,"redis":true}}`
  (503 with per-dependency booleans when a configured service is down)
- admin login, voter login, elections and students endpoints all return 200
- the live frontend loads with **0 console errors** and no overflow at
  390 px and 1440 px

---

## Access Your Live Site

| Page | URL | Credentials |
|------|-----|-------------|
| Landing | `https://<your>.vercel.app/` | — |
| Login | `/login` | — |
| Sign up | `/signup` | — |
| Demo walkthrough | `/demo` | — |
| Workspace home | `/app` | — |
| Admin dashboard | `/app/dashboard` | `admin` / `admin123` |
| Student management | `/app/students` | `admin` / `admin123` |
| Voter portal | `/app/voter` | `stu0001@krmangalam.edu` / `Vote@1234` |
| Candidate portal | `/app/candidate` | — |
| Observer results | `/app/observer` | — |
| Verification portal | `/app/verify` | — |
| Create account | `/create` → `/signup` | — |

Legacy URLs (`/voter`, `/dashboard`, `/verify`, …) redirect to their `/app/…`
equivalents.

---

## Free-tier caveats

- **Render spins down** after 15 minutes with no traffic. The first request
  after idle takes 20–40 s (cold start); subsequent requests are fast.
- **Neon** free tier: 0.5 GB storage, 190 compute hours/month — far more
  than this deployment needs.
- **Atlas M0**: 512 MB storage. **Upstash free**: 10,000 commands/day.
- **Vercel**: 100 GB bandwidth/month on Hobby.
- Total: **$0/month** on all five services.

## Troubleshooting

**Backend won't start on Render?** Check the service log. Most common cause:
`DATABASE_URL` missing or pasted with a trailing newline/space. The Neon
string must include `?sslmode=require`.

**"relation … does not exist"?** The schema is created by the pre-deploy
release step — check the deploy log for `✅ Schema sync step complete`
and `✅ Database migration completed successfully!` from `db:sync` /
`db:migrate`. If the database already has *partial* hand-made tables,
delete the Neon branch/database and let the release step recreate it.
Direct `npm start` against an empty production database exits by
design (production boot never syncs schema).

**Frontend can't reach backend (CORS error)?** `CORS_ORIGIN` on Render must
be exactly your Vercel origin — scheme + host, no trailing slash, no path.
It accepts a comma-separated list if you have a preview deployment too.

**Login fails after deploy?** Confirm `ADMIN_PASSWORD` is set on Render and
that you ran `npm run db:seed` in the Render shell for voter accounts.

**Vercel build fails?** Root Directory must be `frontend` (the repo is a
monorepo). The lockfile in `frontend/package-lock.json` is authoritative —
do not delete it.

**WebSockets / live updates don't connect?** The socket lives at `/ws`
behind token authentication. Set `VITE_API_WS_URL` to
`wss://campusvote-backend.onrender.com/ws` on Vercel to enable it;
leave it unset and the observer desk works over REST polling instead.

## Services intentionally not used

| Service | Why |
|---------|-----|
| Kafka | Optional telemetry only; enabled by setting `KAFKA_BROKER`, otherwise publishing is a no-op |
| MQTT / IoT terminals | Removed from the codebase; no terminal fleet to feed |
| Hyperledger Fabric | Opt-in only (`FABRIC_ENABLED=true`); records unlinkable ballot anchors, never voter/choice data. Off by default |
| Python ML fraud proxy | Not deployed; fraud surface is rule-based alerts + audit flags |
| Prometheus / Grafana | Not needed for this deployment |
