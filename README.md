# Constellation

Interactive particle portfolio: every section is content in Postgres, edited from a protected `/admin` that shares the site's design. The home page is the "Morph" design: one canvas of particles that re-forms into a new shape per section.

**Stack:** Next.js 15 (App Router) · Vercel Hobby (or Cloudflare Workers Paid via OpenNext) · Postgres + Drizzle (Neon) · admin login from env credentials + signed httpOnly session cookie · optional TOTP 2FA · Cloudinary uploads.

## Run locally
```bash
npm install
docker compose up -d        # local Postgres on :5433
cp .env.example .env.local  # fill SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (long random password)
npm run db:push             # create tables
npm run seed                # create the admin row + sample content
npm run dev                 # site: /   admin: /admin
```
Then sign in at `/admin`, and enable 2FA under *Security*.

## Run everything in Docker
```bash
cp .env.example .env.local   # fill SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up --build    # site on :3000, admin on :3000/admin
```
The app container pushes the schema and seeds on every start (idempotent). It runs in production mode, so session cookies are `Secure`: use `http://localhost` (Chrome/Firefox accept this), not a LAN IP.

## Quality checks
```bash
npm run typecheck   # tsc
npm test            # vitest: session tokens, 2FA codes, markdown safety, admin middleware
npm run smoke       # black-box checks against a running build (BASE=http://localhost:3000)
```
Run all three before deploying. CI is not set up yet. Tests need Node 24 (`npx -y node@24 node_modules/vitest/vitest.mjs run`) because jsdom 31 and undici require newer Node releases; the app itself builds on Node 22.22+.

## SEO and operations
- Set `SITE_URL` (e.g. `https://you.dev`) so canonical links, the sitemap and social cards use your real origin. Edit your **tagline** in Settings: it becomes the meta description.
- Generated: `/sitemap.xml`, `/robots.txt` (admin and API disallowed), a social preview image at `/opengraph-image` built from your name and tagline, a favicon, JSON-LD `Person` data (contact links become `sameAs`), and themed 404/error pages.
- `/api/health` returns 200 only when the database answers; point your uptime monitor there.
- The public page sends `s-maxage=30`, so CDN-served visitors see admin edits within about 30 seconds.
- Not done: a Content-Security-Policy (needs per-request nonces with Next's inline scripts).

## Deploy ($0)

The recommended free host is **Vercel Hobby + Neon Free**. See [DEPLOYMENT.md](DEPLOYMENT.md) for the full phase-by-phase plan. In short:

1. Create a Neon project. Keep the **direct** URL for `db:push` / `seed` and the **pooled** (`-pooler`) URL for the deployed app.
2. Push schema + seed from your machine:
   ```powershell
   $env:DATABASE_URL = "postgres://...direct..."
   npm run db:push
   npm run seed
   ```
3. Import the repo into Vercel, set Node **24.x**, and add env vars: `DATABASE_URL` (pooled), `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, plus optional Cloudinary/LLM keys. Set `SITE_URL` after the first deploy.
4. Deploy and check `https://YOUR-URL/api/health`.

Cloudflare Workers **Free** is not recommended: Next.js SSR typically uses 15–20 ms CPU per request, over the Free plan's 10 ms cap (even with cache hits). Workers **Paid** ($5/mo) can run the existing OpenNext config — see the appendix in `DEPLOYMENT.md`. The Vercel plan needs no application code changes.

Upgrading from the old password-hash version: run `npm run db:push` to drop the unused `password_hash` column. Credentials now come only from the env.

Lost your password: change `ADMIN_PASSWORD` in the host's env/secrets (or `.env.local`) and redeploy/restart — no DB change needed. Lost your 2FA device: `npm run seed -- --reset-admin` clears 2FA and signs out every session.

## Content model (what each admin section becomes)
About (lead + text) · Highlights (animated figures under About) · Experience (expandable rows; details are Markdown: `### project`, `> gist`, bullets, `` `tags` ``) · Projects (cards) · Skills (cards + scrolling banner from the tags) · Education (figure tiles) · Contact (the `mailto:` entry is the big link). Headings and the tagline accept `*word*` for the italic accent. Each section's field hints are shown in its admin page.

Starter content for an empty DB lives in `scripts/portfolio-content.ts`. To replace the *old placeholder* content on an existing DB: `npm run db:push && npm run seed -- --reseed-content` (refuses if it finds nodes you wrote yourself, unless `--force`).

## Admin extras
Markdown details (rendered safely: no raw HTML, `javascript:` links dropped), live preview beside the editor, drag-and-drop ordering (↑/↓ buttons remain for keyboard), and an activity log at `/admin/activity`. After pulling this version run `npm run db:push` to add the `audit_log` table.

## AI guide (optional, free providers)
Set `LLM_API_KEY` and an "✦ Ask" button appears. It answers only from your published content and flies the camera to the star it cites. Same-origin only, 20 questions per IP per hour.
Works with any OpenAI-compatible provider that has a free tier: default is **Groq**; set `LLM_BASE_URL` / `LLM_MODEL` for **OpenRouter** (`:free` models) or **Gemini**. See `.env.example`. Model names and free limits change, so check the provider's docs. Leave the key empty to hide the button.

## Security model
- No signup route. The single admin logs in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from the environment, compared without early exit. Set the password as a host secret (Cloudflare/Vercel) and use a long random value.
- Login is rate-limited (5 failures / 15 min per IP+email) and timing-equalised for unknown emails.
- Session: HS256 JWT in an `httpOnly`, `SameSite=Strict`, `__Host-` (prod) cookie, 12h. "Sign out everywhere" bumps `session_version`, invalidating all other tokens.
- Middleware blocks `/admin/*` and `/api/admin/*` without a valid token; every admin page and server action re-checks against the DB (`requireAdmin`).
- Admin-entered content is rendered as React text (no `dangerouslySetInnerHTML`); links are limited to `http(s)`/`mailto`.

## Notes
- Imports are relative, not `@/…`: Next's server-action bundler mis-resolves the alias when the project path contains `@` (this machine's does).
