# Constellation

Interactive particle portfolio: every section is content in Postgres, edited from a protected `/admin` that shares the site's design. The home page is the "Morph" design: one canvas of particles that re-forms into a new shape per section.

**Stack:** Next.js 15 (App Router) · Cloudflare Workers (OpenNext) · Postgres + Drizzle (Neon + Hyperdrive) · argon2id (pure JS) + signed httpOnly session cookie · optional TOTP 2FA · Cloudinary uploads.

## Run locally
```bash
npm install
docker compose up -d        # local Postgres on :5433
cp .env.example .env.local  # fill SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (12+ chars)
npm run db:push             # create tables
npm run seed                # create admin + sample content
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

## Deploy to Cloudflare Workers

The app runs as a single Worker (SSR + static assets) via the OpenNext Cloudflare adapter. Workers **Paid** is required: argon2id uses roughly 0.4s of CPU per login, well over the Free plan's 10ms limit.

1. **Neon** — create a Postgres project and copy the **direct** (non-`-pooler`) connection string. Hyperdrive does the pooling; pointing Hyperdrive at Neon's pooled endpoint can exhaust connections.
2. **Cloudinary** — copy cloud name, API key and secret.
3. **Hyperdrive** — create a config and put its id into `wrangler.jsonc` (`hyperdrive[0].id`):
   ```bash
   npx wrangler hyperdrive create myportfolio-db --connection-string="postgres://..."
   ```
4. **Secrets** — the user-supplied values are Worker secrets, not build vars:
   ```bash
   npx wrangler secret put SESSION_SECRET        # openssl rand -base64 48
   npx wrangler secret put CLOUDINARY_CLOUD_NAME
   npx wrangler secret put CLOUDINARY_API_KEY
   npx wrangler secret put CLOUDINARY_API_SECRET
   npx wrangler secret put LLM_API_KEY           # optional
   ```
   Set the public origin (no trailing slash) in `wrangler.jsonc` → `vars.SITE_URL`.
5. **Schema + admin** — from your machine, with the Neon `DATABASE_URL` and `ADMIN_*` in `.env.local`: `npm run db:push && npm run seed`.
6. **Deploy** — `npm run cf:build && npx wrangler deploy` (or `npm run cf:deploy`). For local Worker preview use `npm run cf:preview` after creating `.dev.vars` (see `.dev.vars.example`).

Cloudflare **Workers Builds** settings: build command `npm run cf:build`, deploy command `npx wrangler deploy`, preview `npx wrangler versions upload`, root `/`, `NODE_VERSION=22`.

Lost your password or 2FA device: `npm run seed -- --reset-admin` with a new `ADMIN_PASSWORD`.

## Content model (what each admin section becomes)
About (lead + text) · Highlights (animated figures under About) · Experience (expandable rows; details are Markdown: `### project`, `> gist`, bullets, `` `tags` ``) · Projects (cards) · Skills (cards + scrolling banner from the tags) · Education (figure tiles) · Contact (the `mailto:` entry is the big link). Headings and the tagline accept `*word*` for the italic accent. Each section's field hints are shown in its admin page.

Starter content for an empty DB lives in `scripts/portfolio-content.ts`. To replace the *old placeholder* content on an existing DB: `npm run db:push && npm run seed -- --reseed-content` (refuses if it finds nodes you wrote yourself, unless `--force`).

## Admin extras
Markdown details (rendered safely: no raw HTML, `javascript:` links dropped), live preview beside the editor, drag-and-drop ordering (↑/↓ buttons remain for keyboard), and an activity log at `/admin/activity`. After pulling this version run `npm run db:push` to add the `audit_log` table.

## AI guide (optional, free providers)
Set `LLM_API_KEY` and an "✦ Ask" button appears. It answers only from your published content and flies the camera to the star it cites. Same-origin only, 20 questions per IP per hour.
Works with any OpenAI-compatible provider that has a free tier: default is **Groq**; set `LLM_BASE_URL` / `LLM_MODEL` for **OpenRouter** (`:free` models) or **Gemini**. See `.env.example`. Model names and free limits change, so check the provider's docs. Leave the key empty to hide the button.

## Security model
- No signup route; the single admin is created by the seed script.
- Passwords: argon2id (pure JavaScript, works inside the Workers runtime). Login is rate-limited (5 failures / 15 min per IP+email) and timing-equalised for unknown emails.
- Session: HS256 JWT in an `httpOnly`, `SameSite=Strict`, `__Host-` (prod) cookie, 12h. Changing the password or "Sign out everywhere" bumps `session_version`, invalidating all other tokens.
- Middleware blocks `/admin/*` and `/api/admin/*` without a valid token; every admin page and server action re-checks against the DB (`requireAdmin`).
- Admin-entered content is rendered as React text (no `dangerouslySetInnerHTML`); links are limited to `http(s)`/`mailto`.

## Notes
- Imports are relative, not `@/…`: Next's server-action bundler mis-resolves the alias when the project path contains `@` (this machine's does).
