// Canonical origin for metadata, sitemap and OG tags.
// Cloudflare: set vars.SITE_URL in wrangler.jsonc; falls back to Vercel's URL, then localhost.
export const SITE_URL = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')
).replace(/\/$/, '');
