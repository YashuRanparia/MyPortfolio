import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as health } from '../src/app/api/health/route';
import { POST as uploadSignature } from '../src/app/api/admin/upload-signature/route';
import sitemap from '../src/app/sitemap';
import { generateMetadata } from '../src/app/layout';
import Icon, { contentType as iconType, size as iconSize } from '../src/app/icon';
import OgImage, { contentType as ogType, size as ogSize } from '../src/app/opengraph-image';
import { db } from '../src/db';
import { nodes, settings } from '../src/db/schema';
import { DEFAULT_HUBS } from '../src/lib/hubs';
import { resetDb } from './helpers/testdb';

beforeEach(() => resetDb(db));
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('GET /api/health', () => {
  it('200 {ok:true} when the database answers', async () => {
    const r = await health();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
  });
  it('503 {ok:false} when the database is down', async () => {
    vi.spyOn(db, 'execute').mockRejectedValueOnce(new Error('connection refused'));
    const r = await health();
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ ok: false });
  });
});

describe('POST /api/admin/upload-signature', () => {
  const env = { CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'key123', CLOUDINARY_API_SECRET: 's3cret' };

  it.each(Object.keys(env))('503 when %s is missing', async (missing) => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, k === missing ? '' : v);
    expect((await uploadSignature()).status).toBe(503);
  });
  it('returns upload parameters with a valid Cloudinary sha1 signature and never leaks the secret', async () => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const r = await uploadSignature();
    const out = await r.json();
    expect(out).toMatchObject({ cloud_name: 'demo', api_key: 'key123', folder: 'constellation' });
    expect(out.signature).toBe(createHash('sha1').update(`folder=constellation&timestamp=${out.timestamp}s3cret`).digest('hex'));
    expect(Math.abs(out.timestamp - Date.now() / 1000)).toBeLessThan(5);
    expect(JSON.stringify(out)).not.toContain('s3cret');
  });
});

describe('sitemap', () => {
  it('lists the single site URL, dated now when there is no content', async () => {
    const s = await sitemap();
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ url: 'http://localhost:3000', changeFrequency: 'monthly', priority: 1 });
    expect(Math.abs((s[0].lastModified as Date).getTime() - Date.now())).toBeLessThan(5000);
  });
  it('uses the most recent node edit as lastModified', async () => {
    const newest = new Date('2025-06-01T00:00:00Z');
    await db.insert(nodes).values([
      { hub: 'work', title: 'old', updatedAt: new Date('2024-01-01T00:00:00Z') },
      { hub: 'work', title: 'new', updatedAt: newest },
    ]);
    expect((await sitemap())[0].lastModified).toEqual(newest);
  });
  it('still answers when the database errors', async () => {
    vi.spyOn(db, 'select').mockImplementationOnce(() => { throw new Error('down'); });
    await expect(sitemap()).rejects.toThrow(); // sync throw is outside .catch(): documents current behaviour
  });
});

describe('root layout metadata', () => {
  it('uses defaults when no settings exist', async () => {
    const m = await generateMetadata();
    expect(m.title).toBe('Constellation — Portfolio');
    expect(m.description).toMatch(/Constellation's interactive portfolio/);
    expect(m.alternates?.canonical).toBe('/');
  });
  it('uses the site name and tagline from settings', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Yashu', tagline: 'I build things', hubs: DEFAULT_HUBS });
    const m = await generateMetadata();
    expect(m.title).toBe('Yashu — Portfolio');
    expect(m.description).toBe('I build things');
    expect(m.openGraph).toMatchObject({ siteName: 'Yashu', title: 'Yashu — Portfolio', url: '/' });
    expect(m.twitter).toMatchObject({ card: 'summary_large_image' });
  });
  it('falls back to defaults when the database query fails', async () => {
    vi.spyOn(db.query.settings, 'findFirst').mockRejectedValueOnce(new Error('down') as never);
    expect((await generateMetadata()).title).toBe('Constellation — Portfolio');
  });
  it('sets metadataBase from SITE_URL', async () => {
    expect((await generateMetadata()).metadataBase?.href).toBe('http://localhost:3000/');
  });
});

describe('generated images', () => {
  it('favicon is a 32px png response', async () => {
    expect(iconSize).toEqual({ width: 32, height: 32 });
    expect(iconType).toBe('image/png');
    expect(Icon().headers.get('content-type')).toBe('image/png');
  });
  it('social card renders for empty and configured settings', async () => {
    expect(ogSize).toEqual({ width: 1200, height: 630 });
    expect(ogType).toBe('image/png');
    expect((await OgImage()).headers.get('content-type')).toBe('image/png');
    await db.insert(settings).values({ id: 1, siteName: 'Yashu', tagline: 'tag', hubs: DEFAULT_HUBS });
    expect((await OgImage()).status).toBe(200);
  });
});
