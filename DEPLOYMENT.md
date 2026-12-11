# CampusVote — Free Deployment Guide

Deploy CampusVote online for **$0/month** using Vercel + Render + Neon + MongoDB Atlas + Upstash.

## Architecture

```
Voters/Admins → Vercel (Frontend, free) → Render (Backend API, free) →
  → Neon (PostgreSQL, free) + MongoDB Atlas (free) + Upstash Redis (free)
```

## Prerequisites

- GitHub account
- No credit card needed (all services have generous free tiers)

---

## Step 1: Push Code to GitHub

```bash
cd /Users/ayush/CampusVote
git init
git add .
git commit -m "CampusVote - ready for deployment"
# Create a repo on GitHub, then:
git remote add origin https://github.com/YOURUSER/campusvote.git
git push -u origin main
```

---

## Step 2: Databases (5 minutes)

### PostgreSQL — Neon (Free Tier)
1. Go to [console.neon.tech](https://console.neon.tech)
2. Create a free project
3. Copy the **Connection String** (looks like `postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require`)
4. Save it — you'll need it for Render

### MongoDB — Atlas (Free Shared Cluster)
1. Go to [cloud.mongodb.com](https://cloud.mongodb.com)
2. Create a free M0 cluster
3. Create a database user (username/password)
4. Whitelist `0.0.0.0/0` (allow all IPs) for simplicity
5. Copy the connection string (looks like `mongodb+srv://user:pass@cluster0.xxx.mongodb.net/election_logs?retryWrites=true&w=majority`)
6. Save it

### Redis — Upstash (Free Tier)
1. Go to [console.upstash.com/redis](https://console.upstash.com/redis)
2. Create a free Redis database
3. Copy the REST URL (looks like `rediss://default:pass@xxx.upstash.io:6379`)
4. Save it

---

## Step 3: Backend — Render (Free Tier)

1. Go to [render.com](https://render.com) and sign up with GitHub
2. Click **"New"** → **"Web Service"**
3. Connect your `campusvote` GitHub repo
4. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. Add Environment Variables (click "Add Environment Variable"):

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `PORT` | `10000` |
| `CORS_ORIGIN` | `https://campusvote.vercel.app` (get this after Step 4) |
| `DATABASE_URL` | (from Neon) |
| `MONGODB_URI` | (from MongoDB Atlas) |
| `REDIS_URL` | (from Upstash) |
| `JWT_SECRET` | `any-random-string-32-chars-long` |
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | `admin123` |
| `ADMIN_EMAIL` | `admin@campusvote.local` |
| `USE_SQLITE` | `false` |

6. Click **"Create Web Service"**
7. Render gives you a URL like `https://campusvote-backend.onrender.com`

> ⚠️ Render free tier spins down after 15 min of inactivity. First request may take 30+ seconds.

---

## Step 4: Frontend — Vercel (Free Tier)

1. Go to [vercel.com](https://vercel.com) and sign up with GitHub
2. Click **"Add New"** → **"Project"**
3. Import your `campusvote` repo
4. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
5. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://campusvote-backend.onrender.com` (from Step 3)
6. Click **"Deploy"**
7. Vercel gives you `https://campusvote.vercel.app`

---

## Step 5: Connect Frontend → Backend

1. Go back to Render dashboard → your backend service → Environment Variables
2. Set `CORS_ORIGIN` = `https://campusvote.vercel.app`
3. Render will auto-redeploy

---

## Step 6: Seed Demo Data

The backend auto-creates the admin user and schema on first start. If you need demo voters/elections:

```bash
# Run locally first to seed, or add to Render as a one-off command
cd backend
npm run db:seed
```

---

## Access Your Live Site

| Role | URL | Credentials |
|------|-----|-------------|
| Landing | `https://campusvote.vercel.app` | — |
| Voter Portal | `https://campusvote.vercel.app/voter` | `stu0001@krmangalam.edu` / `Vote@1234` |
| Admin Dashboard | `https://campusvote.vercel.app/admin` | `admin` / `admin123` |
| Observer Results | `https://campusvote.vercel.app/results` | — |

---

## What Was Removed for Free Deployment

| Service | Removed? | Why |
|---------|----------|-----|
| Kafka | ✅ | No free tier, expensive to self-host |
| Mosquitto (MQTT) | ✅ | No free tier |
| Hyperledger Fabric | ✅ | Already removed |
| Python ML Proxy | ✅ | No free hosting |
| WebSocket server | ✅ | Not needed for core voting |
| Prometheus metrics | ✅ | Not needed for production |

---

## Cost Summary

| Service | Free Tier | Paid if you outgrow |
|---------|-----------|-------------------|
| Vercel (Frontend) | $0 | $20/mo |
| Render (Backend) | $0 (spins down) | $7/mo |
| Neon (Postgres) | $0 | $19/mo |
| MongoDB Atlas | $0 (shared) | $57/mo |
| Upstash (Redis) | $0 | $26/mo |
| Domain | $0 (vercel.app) | $12/year |
| **Total** | **$0/mo** | **~$130/mo** |

---

## Troubleshooting

**Backend won't start on Render?** Check Render logs — usually missing env var or DATABASE_URL without SSL.

**Frontend can't reach backend?** Verify `VITE_API_BASE_URL` in Vercel matches your Render URL exactly.

**CORS errors?** Add your Vercel URL to `CORS_ORIGIN` in Render env vars.

**Admin login fails?** Ensure `ADMIN_USERNAME` and `ADMIN_PASSWORD` are set in Render. The bootstrap runs on first deploy.
