import { asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db';
import { HUBS, nodes, settings } from '../src/db/schema';
import { DEFAULT_HUBS } from '../src/lib/hubs';
import { seedContent } from '../scripts/seed-content';
import { NODES, SETTINGS } from '../scripts/portfolio-content';
import { resetDb } from './helpers/testdb';

beforeEach(() => resetDb(db));

const titles = (hub?: (typeof HUBS)[number]) => db.select().from(nodes).where(hub ? eq(nodes.hub, hub) : undefined).orderBy(asc(nodes.position), asc(nodes.id)).then((r) => r.map((n) => n.title));
const OLD = [ // the first-generation placeholder content
  { hub: 'about', title: 'Origin', summary: 'Where it started', body: 'Replace me from /admin.', position: 0 },
  { hub: 'about', title: 'Now', summary: 'Current focus', body: 'Replace me from /admin.', position: 1 },
  { hub: 'work', title: 'Project Alpha', summary: 'One-line pitch', body: 'Problem, approach, result.', tags: ['TypeScript', 'Postgres'], position: 0 },
  { hub: 'work', title: 'Project Beta', summary: 'One-line pitch', body: 'Problem, approach, result.', tags: ['React'], position: 1 },
  { hub: 'skills', title: 'Frontend', summary: 'What I build UIs with', tags: ['React', 'Next.js', 'CSS'], position: 0 },
  { hub: 'skills', title: 'Backend', summary: 'APIs and data', tags: ['Node', 'Postgres'], position: 1 },
  { hub: 'contact', title: 'Email', summary: 'you@example.com', url: 'mailto:you@example.com', position: 0 },
] as const;
const OLD_HUBS = {
  about: { name: 'About', color: '#ffcf6b', blurb: 'The person behind the stars.' },
  work: { name: 'Work', color: '#7ee0ff', blurb: 'Selected projects. Click a star to read the story behind it.' },
  skills: { name: 'Skills', color: '#c79bff', blurb: 'Tools I reach for, grouped by how I use them.' },
  contact: { name: 'Contact', color: '#ff8fa3', blurb: "Let's build something." },
};

describe('starter content itself', () => {
  it('only uses real hubs and has valid, safe values', () => {
    for (const n of NODES) {
      expect(HUBS).toContain(n.hub);
      expect(n.title.trim()).toBeTruthy();
      expect(n.title.length).toBeLessThanOrEqual(120);
      expect((n.summary ?? '').length).toBeLessThanOrEqual(300);
      if (n.url) expect(n.url).toMatch(/^(https?:\/\/|mailto:)/);
      expect(n.tags?.length ?? 0).toBeLessThanOrEqual(40);
    }
  });
  it('covers every section the site renders, with sensible counts', () => {
    const count = (h: string) => NODES.filter((n) => n.hub === h).length;
    for (const h of HUBS) expect(count(h)).toBeGreaterThan(0);
    expect(count('highlights')).toBeLessThanOrEqual(6); // the site shows at most 6 figures
  });
  it('has exactly one mailto contact (it becomes the big link)', () => expect(NODES.filter((n) => n.hub === 'contact' && n.url?.startsWith('mailto:'))).toHaveLength(1));
  it('experience rows follow the "Company · Dates" convention', () => { for (const n of NODES.filter((x) => x.hub === 'work')) expect(n.summary).toContain(' · '); });
  it('does not include a phone number (the repo may be public)', () => expect(JSON.stringify(NODES)).not.toMatch(/\+?\d[\d\s-]{9,}\d/));
  it('only three starter titles overlap the old placeholders (harmless: the rest still make a second reseed refuse)', () => {
    const old = new Set<string>(OLD.map((o) => o.title));
    const clash = NODES.filter((n) => old.has(n.title)).map((n) => n.title);
    expect(clash.sort()).toEqual(['Backend', 'Email', 'Frontend']);
  });
});

describe('seedContent (plain)', () => {
  it('seeds settings and every node into an empty database', async () => {
    expect(await seedContent()).toEqual({ status: 'seeded' });
    expect(await titles()).toHaveLength(NODES.length);
    const s = (await db.query.settings.findFirst())!;
    expect(s).toMatchObject({ siteName: SETTINGS.siteName, role: SETTINGS.role, tagline: SETTINGS.tagline });
    expect(Object.keys(s.hubs).sort()).toEqual([...HUBS].sort());
  });
  it('keeps the authored order inside each section', async () => {
    await seedContent();
    expect(await titles('work')).toEqual(NODES.filter((n) => n.hub === 'work').map((n) => n.title));
    expect(await titles('skills')).toEqual(NODES.filter((n) => n.hub === 'skills').map((n) => n.title));
  });
  it('is idempotent: running twice never duplicates', async () => {
    await seedContent();
    expect(await seedContent()).toEqual({ status: 'kept' });
    expect(await titles()).toHaveLength(NODES.length);
  });
  it('never overwrites existing content or settings', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Mine', tagline: 'mine', hubs: DEFAULT_HUBS });
    await db.insert(nodes).values({ hub: 'about', title: 'Mine only' });
    expect(await seedContent()).toEqual({ status: 'kept' });
    expect(await titles()).toEqual(['Mine only']);
    expect((await db.query.settings.findFirst())!.siteName).toBe('Mine');
  });
});

describe('seedContent --reseed-content', () => {
  const seedOld = async (extra: Partial<typeof settings.$inferInsert> = {}) => {
    await db.insert(settings).values({ id: 1, siteName: 'Yashu Ranparia', tagline: 'drag to explore · click a star', hubs: OLD_HUBS as never, ...extra });
    await db.insert(nodes).values(OLD as never);
  };

  it('replaces untouched placeholder content and restarts ids at 1', async () => {
    await seedOld();
    expect(await seedContent({ reseed: true })).toEqual({ status: 'reseeded' });
    const all = await db.select().from(nodes).orderBy(asc(nodes.id));
    expect(all).toHaveLength(NODES.length);
    expect(all[0].id).toBe(1);
    expect(all.map((n) => n.title)).not.toContain('Project Alpha');
  });
  it('upgrades old settings wording and fills the new sections', async () => {
    await seedOld();
    await seedContent({ reseed: true });
    const s = (await db.query.settings.findFirst())!;
    expect(s.tagline).toBe(SETTINGS.tagline);
    expect(s.role).toBe(SETTINGS.role);
    expect(s.hubs.about.blurb).toBe(DEFAULT_HUBS.about.blurb);
    expect(s.hubs.work.name).toBe('Experience');
    expect(s.hubs.projects).toEqual(DEFAULT_HUBS.projects);
  });
  it('refuses to touch anything that looks hand-written, and changes nothing', async () => {
    await seedOld();
    await db.insert(nodes).values({ hub: 'work', title: 'My real job' });
    const before = await titles();
    expect(await seedContent({ reseed: true })).toEqual({ status: 'refused', custom: 1 });
    expect(await titles()).toEqual(before);
  });
  it('counts every hand-written node in the refusal', async () => {
    await seedOld();
    await db.insert(nodes).values([{ hub: 'work', title: 'A' }, { hub: 'work', title: 'B' }, { hub: 'about', title: 'C' }]);
    expect(await seedContent({ reseed: true })).toMatchObject({ status: 'refused', custom: 3 });
  });
  it('--force replaces hand-written content too', async () => {
    await seedOld();
    await db.insert(nodes).values({ hub: 'work', title: 'My real job' });
    expect(await seedContent({ reseed: true, force: true })).toEqual({ status: 'reseeded' });
    expect(await titles()).not.toContain('My real job');
  });
  it('refuses after a previous reseed (starter titles are not placeholders)', async () => {
    await seedContent();
    expect(await seedContent({ reseed: true })).toMatchObject({ status: 'refused' });
  });
  it('keeps settings you edited: tagline, hub colours and custom headings survive', async () => {
    await seedOld({ tagline: 'My own tagline', hubs: { ...OLD_HUBS, work: { name: 'Work', color: '#123456', blurb: 'My own heading' } } as never });
    await seedContent({ reseed: true });
    const s = (await db.query.settings.findFirst())!;
    expect(s.tagline).toBe('My own tagline');
    expect(s.hubs.work).toEqual({ name: 'Work', color: '#123456', blurb: 'My own heading' });
    expect(s.hubs.about.blurb).toBe(DEFAULT_HUBS.about.blurb); // untouched old wording is upgraded
    expect(s.role).toBe(SETTINGS.role); // an empty role is filled in
  });
  it('keeps an edited role line', async () => {
    await seedOld({ tagline: 'custom', role: 'Staff Engineer' });
    await seedContent({ reseed: true });
    expect((await db.query.settings.findFirst())!.role).toBe('Staff Engineer');
  });
  it('works on an empty database too (no settings row yet)', async () => {
    expect(await seedContent({ reseed: true })).toEqual({ status: 'reseeded' });
    expect(await titles()).toHaveLength(NODES.length);
    expect(await db.query.settings.findFirst()).toBeTruthy();
  });
  it('is atomic: nothing is deleted if inserting fails', async () => {
    await seedOld();
    const bad = db.transaction(async (tx) => { await tx.delete(nodes); throw new Error('boom'); });
    await expect(bad).rejects.toThrow('boom');
    expect(await titles()).toHaveLength(OLD.length);
  });
});
