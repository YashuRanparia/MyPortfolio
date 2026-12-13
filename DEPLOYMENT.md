# Deployment Plan — Vercel Hobby + Neon Postgres ($0)

Recommended target: **Vercel Hobby** for the Next.js app, **Neon Free** for Postgres.

Why this host: Cloudflare Workers Free allows **10 ms of CPU per request**. A Next.js server render
through OpenNext typically costs **15–20 ms even on a cache hit**, so the Free plan returns
`Error 1102` (`exceededCpu`) under real traffic. The new env-based login removed the old password
hashing cost, but SSR itself is still over the limit.

Vercel Hobby has no 10 ms CPU cap and includes **4 CPU-hours + 1M invocations/month**, which is
plenty for a personal portfolio. Neon Free handles the database. Total: **$0**.

Estimated time: 20–30 minutes. Do the phases in order.

> Vercel Hobby is for personal, non-commercial use only. A portfolio with no ads, payments, or
> client work fits. Do not add AdSense or a paid-services pitch on the Hobby plan.

---

## Phase 0 — Prerequisites

- [ ] GitHub repo with this code pushed (Vercel deploys from it).
- [ ] Free accounts: [vercel.com](https://vercel.com) and [neon.com](https://neon.com).
- [ ] **Node 24 locally** for `db:push` and `seed` (`.nvmrc` says 24; `package.json` requires `>=22.22.2`).
  This machine currently has Node 22.14.0, which is too old.
  ```powershell
  winget install OpenJS.NodeJS.LTS
  node -v   # should be v24.x (open a new terminal first)
  ```

---

## Phase 1 — Create the Neon database

- [ ] Create a Neon project and database (pick the region closest to your visitors).
- [ ] Copy **both** connection strings from the Neon dashboard:
  - **Direct** (host has no `-pooler`) — used only for schema push and seeding.
  - **Pooled** (host contains `-pooler`) — used by the deployed app.
- [ ] Both should include `?sslmode=require`.

Example:
```
# direct: postgres://USER:PASSWORD@ep-xxxxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
# pooled: postgres://USER:PASSWORD@ep-xxxxxx-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require
```

Neon Free autosuspends when idle, so the first request after a quiet period can take ~0.5–1 s.
That is normal and does not cost anything.

---

## Phase 2 — Push schema and seed content

The npm scripts read `.env.local`, which points at local Docker Postgres. Override `DATABASE_URL`
for these commands — an existing environment variable takes precedence over `--env-file`:

```powershell
$env:DATABASE_URL = "postgres://USER:PASSWORD@ep-xxxxxx.us-east-2.aws.neon.tech/neondb?sslmode=require"
npm run db:push
npm run seed
```

- `db:push` creates/updates the tables (including the new schema without `password_hash`).
- `seed` creates the admin row (2FA state + session version) and starter content. It reads
  `ADMIN_EMAIL` from `.env.local`; the password itself is only a runtime env var.
- Content is only seeded when the DB is empty. Safe to re-run.
- `--reset-admin` clears 2FA and signs out every session (use this if you lose the authenticator).
- Close the terminal afterward (or `Remove-Item Env:DATABASE_URL`) so local dev keeps using Docker.

---

## Phase 3 — Create the Vercel project

1. **Import the repo** in Vercel → *Add New → Project*. Framework is detected as **Next.js**.
2. **Node version:** Project → Settings → Build and Deployment → Node.js Version → **24.x**.
3. **Environment variables** (Production, Preview, and Development):

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** (`-pooler`) connection string |
| `SESSION_SECRET` | new random value, 32+ characters |
| `ADMIN_EMAIL` | the only login email |
| `ADMIN_PASSWORD` | long random password (this is the real login password) |
| `SITE_URL` | optional; `https://your-app.vercel.app` or your custom domain, no trailing slash |
| `CLOUDINARY_CLOUD_NAME` | optional — uploads |
| `CLOUDINARY_API_KEY` | optional — uploads |
| `CLOUDINARY_API_SECRET` | optional — uploads |
| `LLM_API_KEY` | optional — "Ask" button |
| `LLM_BASE_URL` | optional — non-default provider |
| `LLM_MODEL` | optional — non-default provider |

Generate the session secret locally:
```powershell
[Convert]::ToBase64String([byte[]](1..48 | ForEach-Object { Get-Random -Max 256 }))
```

Notes:
- Do **not** prefix `ADMIN_*` with `NEXT_PUBLIC_`; they must stay server-only.
- Changing `ADMIN_PASSWORD` later means editing the env var and redeploying. No DB change needed.
- `DATABASE_URL` is not needed in `wrangler.jsonc`; the app falls back to it automatically on Vercel.
- Keep Neon's **pooled** URL here. Use the direct URL only in Phase 2.

---

## Phase 4 — Deploy

- [ ] Click **Deploy**. Vercel runs `npm run build` and publishes the app.
- [ ] If you set `SITE_URL` to the final URL now, no follow-up deploy is needed. Otherwise set it
      after the first deploy and redeploy once so canonical links and social cards are correct.

The build is a normal Next.js build; no Cloudflare/OpenNext build step is involved.

---

## Phase 5 — Verify production

- [ ] Health check returns 200:
  ```powershell
  curl https://YOUR-URL/api/health
  # {"ok":true}
  ```
- [ ] Home page loads and the particle/Morph experience works.
- [ ] `/admin/login` accepts `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- [ ] Enable 2FA under **Security** (optional but recommended).
- [ ] Edit a section and confirm the public page updates within ~30 seconds (CDN `s-maxage=30`).
- [ ] Upload an image/resume (only if Cloudinary env vars were set).
- [ ] Ask the AI guide one question (only if `LLM_API_KEY` was set).
- [ ] Check Vercel → Project → Logs for runtime errors.

---

## Phase 6 — Domain, monitoring, rollback

- [ ] Add your domain in Vercel → Settings → Domains, then create the DNS records Vercel shows.
- [ ] Set `SITE_URL` to `https://your-domain.com` and redeploy.
- [ ] Point a free uptime monitor (e.g. UptimeRobot) at `https://your-domain.com/api/health`.
- [ ] Rollback: Vercel → Deployments → choose an older deployment → **Promote to Production**.
- [ ] Updates: push to the connected branch; Vercel builds and deploys automatically.

### Free-tier guardrails

| Resource | Hobby limit | What it means here |
|---|---|---|
| Active CPU | 4 hours/month | Only active execution is billed; DB waits are free |
| Function invocations | 1M/month | The 30 s CDN cache keeps this low |
| Fast data transfer | 100 GB/month | Plenty for a portfolio |
| Image transformations | 5K/month | Not used; Cloudinary handles images |

If usage is exceeded, Vercel pauses the deployment until the next monthly cycle. The public page's
`s-maxage=30` keeps most visits on the CDN, so a portfolio should stay far below the limits.

---

## Appendix — If you specifically want Cloudflare

Cloudflare Workers Free is **not recommended for this app** because of the 10 ms CPU cap.
Two paid/complex paths if you still want Cloudflare:

1. **Workers Paid ($5/mo)** — keep the existing `wrangler.jsonc` + OpenNext setup, create a
   Hyperdrive config against the Neon **direct** URL, and set the Worker secrets
   (`SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, optional Cloudinary/LLM).
   Use `--caching-disabled` when creating Hyperdrive: the default caches read queries for 60 s
   (+15 s stale) and writes do not invalidate the cache, so admin edits would look stale.
   ```powershell
   npx wrangler hyperdrive create myportfolio-db --connection-string="postgres://..." --caching-disabled
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put ADMIN_PASSWORD
   npm run cf:deploy
   ```
2. **Stay on Workers Free** — only realistic with a fully prerendered/ISR site plus R2 incremental
   cache and cache interception, and even then an on-demand render can exceed 10 ms. That is a
   significant rewrite, not a deployment tweak.

The Vercel plan above needs **no application code changes**.

---

## Current blockers / placeholders

| Item | Status |
|---|---|
| Node version | 22.14.0 installed, needs 22.22.2+ (use 24) for local db/seed/test |
| Neon project | Not created |
| `.env.local` database | Points at local Docker Postgres |
| Vercel project | Not created |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Set locally; still need to be added to Vercel |
| `SESSION_SECRET` | Dev value exists; create a new one for production |
| Cloudinary | Empty (uploads will be disabled) |
| `SITE_URL` | Set after the first deploy or custom domain |

## Gotchas

- Use Neon's **pooled** URL on Vercel; use the **direct** URL only for `db:push` / `seed`.
- `prepare: true` works with Neon's pooler. If you ever see `prepared statement already exists`,
  switch it to `false` in `src/db/index.ts`.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` are the real login credentials. Keep them server-side and use a
  long random password; rotate by updating the env var and redeploying.
- The public page is intentionally dynamic with a 30 s CDN cache. Admin edits appear within ~30 s.
- Never commit `.env.local`, `.dev.vars`, or Neon credentials.
