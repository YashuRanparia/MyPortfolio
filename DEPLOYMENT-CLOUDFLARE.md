# Cloudflare Workers Free deployment plan ($0)

Checked on 2026-12-13. Alternative host: see `DEPLOYMENT.md` (Vercel Hobby).

**Stack:** Workers Free (app) + Hyperdrive (DB pooling, included in Free) + Neon Free (Postgres).

**Status: builds for Cloudflare, not ready to deploy yet.** Finish Phase 1 first.

## What was checked

| Check | Result |
|---|---|
| Typecheck | Pass |
| OpenNext build + `wrangler deploy --dry-run` | Pass. 2.04 MiB gzipped (OpenNext documents a 3 MiB Free limit) |
| Worker boots in local workerd | Yes. `/robots.txt`, `/admin` redirect and `/admin/login` respond |
| Tests | 288 pass in 15 files. **6 files never started** (local Node 22.14 is too old); rerun on Node 24 |
| Pages that need the database | **Not tested**, local Docker Postgres was off |
| CPU time on Cloudflare | **Not measured**, only possible after a deploy |

## The main risk: 10 ms CPU per request

Workers Free allows 10 ms of CPU per request. Waiting on the database does not count, but rendering does.
A server render of this app may go over; Cloudflare tolerates occasional overruns and returns Error 1102
for persistent ones.

`DEPLOYMENT.md` rules out Cloudflare Free for this reason, but it does not consider **Workers Cache**,
a cache in front of the Worker that is available on every plan. On a hit the Worker does not run and uses
no CPU. If a refresh fails, the old page is served by default. That covers visitors to the home page.

Still exposed: the first view in each cache, and every admin page, login and chat request (never cached).
Phase 4 is the go/no-go test for those.

---

## Phase 1 - Code changes (before deploying)

### Must fix

1. **Local secrets get packed into the Worker.** OpenNext copies `.env.local` into
   `.open-next/cloudflare/next-env.mjs` and uses it for any variable not set on Cloudflare. A deploy from this
   PC would upload the local admin password, session secret and DB URL.
   *Fix:* deploy only from Cloudflare's Git build (Phase 3), which has no `.env.local`.
   Do not run `npm run cf:deploy` from this PC.

2. **Login lockout can be bypassed.** `src/app/admin/login/actions.ts:18` and `src/app/api/chat/route.ts:23`
   use the first `x-forwarded-for` value. Cloudflare appends to that header, so a client can send a fake
   value each time and never hit the limit.
   *Fix:* a shared helper that prefers `cf-connecting-ip`.

3. **Turn on the cache, with correct headers.** Add to `wrangler.jsonc`:
   ```jsonc
   "cache": { "enabled": true }
   ```
   In `next.config.mjs`, replace the `/` rule. `s-maxage` disables stale serving on Cloudflare:
   ```js
   { source: '/', headers: [
     { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
     { key: 'Cloudflare-CDN-Cache-Control', value: 'public, max-age=60, stale-while-revalidate=86400' },
   ] },
   ```
   Once enabled, responses with no cache header are cached too (a 200 for 2 hours), so also add
   `Cache-Control: no-store` for `/api/:path*`. `/admin` already has it.
   Effect: after an edit, the first visitor past 60 s may still see the old page; the next sees the new one.

4. **Replace the generated social image.** `src/app/opengraph-image.tsx` renders a PNG on every request,
   which is CPU heavy. Use a static `src/app/opengraph-image.png` (1200x630) plus `opengraph-image.alt.txt`.
   Trade-off: it no longer follows the site name set in admin.

5. **Fill the placeholders in `wrangler.jsonc`:** `hyperdrive[0].id` (all zeros) and `vars.SITE_URL`
   (`https://your-domain.com`). Values come from Phases 2 and 3.

### Should fix

- Reject an `ADMIN_PASSWORD` under 12 characters. The old check went away with the password-hash code.
- `npm audit` lists 9 advisories (4 high) in `next`/`postcss`, `wrangler`/`ws` and OpenNext build tools. They
  look like build/dev-time packages. Run `npm audit fix`, **not** `--force`, then rebuild.

### Then

- Use Node 24 locally (`.nvmrc`), run `npm run typecheck` and `npm test`; all 21 test files must run.
- Commit the pending env-login work and these changes, then push.

---

## Phase 2 - Database

1. Create a Neon project near most visitors. Copy the **direct** URL (no `-pooler`), with `?sslmode=require`.
2. Create tables and content from this PC:
   ```powershell
   $env:DATABASE_URL = "postgres://...direct..."
   npm run db:push
   npm run seed
   Remove-Item Env:DATABASE_URL
   ```
3. Create Hyperdrive with its query cache off, otherwise admin edits look stale:
   ```powershell
   npx wrangler login
   npx wrangler hyperdrive create myportfolio-db --connection-string="postgres://...direct..." --caching-disabled
   ```
   Put the printed id in `wrangler.jsonc`. The id is not a secret; the connection string is.

---

## Phase 3 - Deploy from GitHub

1. Cloudflare dashboard -> Workers & Pages -> Create -> import `MyPortfolio`. The Worker name must be `myportfolio`.
2. Build command `npm run cf:build`, deploy command `npx wrangler deploy`, variable `NODE_VERSION=24`.
   Linux builds also avoid OpenNext's limited Windows support.
3. Choose the production branch (`main`, after merging `prod/morph-design`).
4. Set `SITE_URL` to `https://myportfolio.<your-subdomain>.workers.dev`, or your own domain.
5. Add **runtime secrets** under the Worker's Settings -> Variables and Secrets (not build variables):

| Secret | Needed | Value |
|---|---|---|
| `SESSION_SECRET` | Yes | New random value, 32+ characters |
| `ADMIN_EMAIL` | Yes | Login email |
| `ADMIN_PASSWORD` | Yes | New long random password |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | For uploads | Cloudinary dashboard |
| `LLM_API_KEY` | For the Ask button | Provider key |

`DATABASE_URL` is not needed; the app uses Hyperdrive.

---

## Phase 4 - Verify, then decide

- [ ] `npm run smoke` with `$env:BASE = "https://YOUR-URL"` passes.
- [ ] `curl.exe -sI https://YOUR-URL/` twice: the second shows `Cf-Cache-Status: HIT`.
- [ ] `/admin` and `/api/health` never show `HIT`.
- [ ] If the database is unreachable, the home page's 500 response is not cached (check on a test Worker).
- [ ] Log in, edit an item, reorder, save settings, enable 2FA, log out and back in.
- [ ] A changed `X-Forwarded-For` does not reset the login lockout.
- [ ] Use every admin page for about 10 minutes, then check Worker -> Metrics for CPU time and
      `Exceeded CPU Time Limits`.

| Result | Do this |
|---|---|
| No CPU errors | Done, stay on Free |
| Home fine, admin sometimes fails | Usable if you rarely edit; or run admin locally against Neon |
| Home page shows Error 1102 | Move to Vercel Hobby (`DEPLOYMENT.md`, $0) or Workers Paid ($5/month) |

## Phase 5 - After launch

- Optional custom domain: Worker -> Settings -> Domains & Routes, then update `SITE_URL` and redeploy.
- Rollback: Worker -> Deployments -> choose an older version. This does not undo database changes.
- Free limits: 100,000 requests/day and 100,000 Hyperdrive queries/day. With the cache on, static files count
  as requests too. Both are far above normal portfolio traffic.

## Sources

- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/cache/configuration/
- https://blog.cloudflare.com/workers-cache/
- https://developers.cloudflare.com/hyperdrive/platform/pricing/
- https://opennext.js.org/cloudflare
