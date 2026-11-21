import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db';
import { HUBS, nodes, settings } from '../src/db/schema';
import Dashboard from '../src/app/admin/page';
import HubPage from '../src/app/admin/nodes/[hub]/page';
import Settings from '../src/app/admin/settings/page';
import { saveNode, saveSettings } from '../src/lib/admin-actions';
import { DEFAULT_HUBS } from '../src/lib/hubs';
import { form, resetNext, signIn } from './helpers/next';
import { resetDb } from './helpers/testdb';

beforeEach(async () => { resetNext(); await resetDb(db); });

const hubHtml = async (hub: string) => renderToStaticMarkup(await HubPage({ params: Promise.resolve({ hub }) }));
const fieldsIn = (html: string) => ['summary', 'body', 'url', 'tags', 'imageUrl'].filter((f) => html.includes(`name="${f}"`));

describe('admin section editor shows only the fields a section uses', () => {
  beforeEach(signIn);
  it.each([
    ['about', ['summary', 'body']],
    ['highlights', ['summary']],
    ['work', ['summary', 'body', 'url', 'tags']],
    ['projects', ['summary', 'body', 'url', 'tags', 'imageUrl']],
    ['skills', ['summary', 'tags']],
    ['education', ['summary', 'body']],
    ['contact', ['summary', 'url']],
  ])('%s -> %j', async (hub, fields) => {
    expect(fieldsIn(await hubHtml(hub))).toEqual(fields);
  });
  it('always has title and the published checkbox', async () => {
    for (const h of HUBS) { const html = await hubHtml(h); expect(html).toContain('name="title"'); expect(html).toContain('name="published"'); }
  });
  it('shows the explanation, entry count and "See on site" (not for highlights)', async () => {
    await db.insert(nodes).values([{ hub: 'projects', title: 'A' }, { hub: 'projects', title: 'B' }]);
    const html = await hubHtml('projects');
    expect(html).toContain('2 entries');
    expect(html).toContain('A card with pitch');
    expect(html).toContain('href="/#projects"');
    expect(await hubHtml('highlights')).not.toContain('See on site');
  });
  it('uses singular for one entry and zero for none', async () => {
    expect(await hubHtml('skills')).toContain('0 entries');
    await db.insert(nodes).values({ hub: 'skills', title: 'A' });
    expect(await hubHtml('skills')).toContain('1 entry');
  });
  it('titles the page with the saved section name', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'x', hubs: { ...DEFAULT_HUBS, work: { name: 'Career', blurb: '', color: '#123456' } } });
    expect(await hubHtml('work')).toContain('<h1>Career</h1>');
  });
  it('shows the filter box only past 6 entries', async () => {
    await db.insert(nodes).values(Array.from({ length: 6 }, (_, i) => ({ hub: 'work' as const, title: `W${i}` })));
    expect(await hubHtml('work')).not.toContain('Filter entries');
    await db.insert(nodes).values({ hub: 'work', title: 'W6' });
    expect(await hubHtml('work')).toContain('Filter entries');
  });
  it('saving from a section with fewer fields blanks the unused ones instead of failing', async () => {
    await saveNode(form({ hub: 'highlights', title: '35–50', summary: 'people', published: 'on' })); // no body/url/tags/image sent
    const [n] = await db.select().from(nodes);
    expect(n).toMatchObject({ title: '35–50', summary: 'people', body: '', url: '', imageUrl: '', tags: [] });
  });
});

describe('admin dashboard', () => {
  beforeEach(signIn);
  const html = async () => renderToStaticMarkup(await Dashboard());
  it('greets by first name and shows a card per section with its colour', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Ada Lovelace', hubs: DEFAULT_HUBS });
    const h = await html();
    expect(h).toContain('Welcome back, Ada.');
    for (const hub of HUBS) expect(h).toContain(`href="/admin/nodes/${hub}"`);
    expect(h).toContain(`--col:${DEFAULT_HUBS.projects.color}`);
  });
  it('greets generically without a name', async () => { expect(await html()).toContain('Welcome back.'); });
  it('counts entries and drafts, with correct singular/plural', async () => {
    await db.insert(nodes).values([{ hub: 'work', title: 'a' }, { hub: 'work', title: 'b', published: false }, { hub: 'about', title: 'c' }]);
    const h = await html();
    expect(h).toMatch(/Experience<\/h2><p class="big">2<\/p><p class="dim">entries · 1 draft/);
    expect(h).toMatch(/About<\/h2><p class="big">1<\/p><p class="dim">entry</);
    expect(h).not.toMatch(/About<\/h2>[^]*?entry · \d draft/);
  });
  it('shows recent activity (max 5) or an empty state', async () => {
    expect(await html()).toContain('Nothing yet.');
    for (let i = 0; i < 8; i++) await saveNode(form({ hub: 'about', title: `n${i}`, published: 'on' }));
    expect((await html()).match(/<tr>/g)).toHaveLength(5);
  });
});

describe('admin settings: role and heading accents', () => {
  beforeEach(signIn);
  const base = (over: Record<string, string> = {}) => {
    const f: Record<string, string> = { siteName: 'Ada', role: '', tagline: '', resumeUrl: '' };
    for (const [h, c] of Object.entries(DEFAULT_HUBS)) { f[`${h}.name`] = c.name; f[`${h}.blurb`] = c.blurb; f[`${h}.color`] = c.color; }
    return form({ ...f, ...over });
  };
  it('saves and trims the role line', async () => {
    await saveSettings(base({ role: '  Mathematician  ' }));
    expect((await db.query.settings.findFirst())!.role).toBe('Mathematician');
  });
  it('allows an empty role and exactly 80 characters, rejects 81', async () => {
    await saveSettings(base({ role: '' }));
    await saveSettings(base({ role: 'r'.repeat(80) }));
    await expect(saveSettings(base({ role: 'r'.repeat(81) }))).rejects.toThrow();
    expect((await db.query.settings.findFirst())!.role).toHaveLength(80);
  });
  it('accepts a 300-character tagline and rejects 301', async () => {
    await saveSettings(base({ tagline: 't'.repeat(300) }));
    await expect(saveSettings(base({ tagline: 't'.repeat(301) }))).rejects.toThrow();
  });
  it('requires all seven section configs', async () => {
    const f = base(); f.delete('education.name');
    await expect(saveSettings(f)).rejects.toThrow();
  });
  it('keeps *asterisks* in headings and tagline as typed (rendering turns them into italics)', async () => {
    await saveSettings(base({ tagline: 'a *b* c', 'work.blurb': 'Where *I* worked' }));
    const s = (await db.query.settings.findFirst())!;
    expect(s.tagline).toBe('a *b* c');
    expect(s.hubs.work.blurb).toBe('Where *I* worked');
  });
  it('the settings page prefills the role and explains the asterisk syntax', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Ada', role: 'Mathematician', tagline: 't', hubs: DEFAULT_HUBS });
    const h = renderToStaticMarkup(await Settings());
    expect(h).toContain('value="Mathematician"');
    expect(h).toContain('asterisks');
    expect(h).toContain('<legend>experience</legend>'); // the 'work' id is shown as Experience
  });
});
