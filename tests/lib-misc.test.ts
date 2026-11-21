import { afterEach, describe, expect, it, vi } from 'vitest';
import { HUBS } from '../src/db/schema';
import { DEFAULT_HUBS, HINTS } from '../src/lib/hubs';
import robots from '../src/app/robots';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('hubs', () => {
  it('has the seven expected hubs', () => expect([...HUBS]).toEqual(['about', 'highlights', 'work', 'projects', 'skills', 'education', 'contact']));
  it('defines defaults and admin hints for every hub', () => {
    for (const h of HUBS) {
      expect(DEFAULT_HUBS[h].name).toBeTruthy();
      expect(DEFAULT_HUBS[h].color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(DEFAULT_HUBS[h].blurb).toBeTruthy();
      expect(Object.keys(HINTS[h]).sort()).toEqual(['fields', 'note', 'summary', 'tags', 'title', 'url']);
    }
    expect(Object.keys(DEFAULT_HUBS)).toHaveLength(HUBS.length);
  });
});

describe('SITE_URL', () => {
  const load = async () => (await import('../src/lib/site')).SITE_URL;
  const clear = () => { vi.stubEnv('SITE_URL', ''); vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', ''); vi.resetModules(); };

  it('falls back to localhost', async () => { clear(); expect(await load()).toBe('http://localhost:3000'); });
  it('uses SITE_URL and strips one trailing slash', async () => {
    clear(); vi.stubEnv('SITE_URL', 'https://you.dev/'); expect(await load()).toBe('https://you.dev');
  });
  it('falls back to the Vercel production URL', async () => {
    clear(); vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'me.vercel.app'); expect(await load()).toBe('https://me.vercel.app');
  });
  it('prefers SITE_URL over Vercel', async () => {
    clear(); vi.stubEnv('SITE_URL', 'https://you.dev'); vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'me.vercel.app');
    expect(await load()).toBe('https://you.dev');
  });
});

describe('robots', () => {
  it('allows the site, hides admin and api, and links the sitemap', () => {
    const r = robots();
    expect(r.rules).toEqual({ userAgent: '*', allow: '/', disallow: ['/admin', '/api'] });
    expect(r.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
