// End to end through the real server code and an in-memory Postgres: admin actions write, the home page reads, Morph renders.
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '../src/db';
import { HUBS, nodes, settings } from '../src/db/schema';
import Home from '../src/app/page';
import AdminLayout from '../src/app/admin/layout';
import Settings from '../src/app/admin/settings/page';
import { generateMetadata } from '../src/app/layout';
import { deleteNode, moveNode, reorderNodes, saveNode, saveSettings } from '../src/lib/admin-actions';
import { DEFAULT_HUBS } from '../src/lib/hubs';
import { seedContent } from '../scripts/seed-content';
import { form, resetNext, signIn } from './helpers/next';
import { resetDb } from './helpers/testdb';

beforeEach(async () => { resetNext(); await resetDb(db); });

// What a visitor gets: the server component's output, rendered to HTML.
async function visit(env: Record<string, string> = {}) {
  const prev = process.env.LLM_API_KEY; process.env.LLM_API_KEY = env.LLM_API_KEY ?? '';
  try { return renderToStaticMarkup((await Home()) as ReactElement); } finally { process.env.LLM_API_KEY = prev; }
}
const node = (over: Record<string, string | number | boolean | undefined>) => form({ hub: 'projects', title: 'T', published: 'on', ...over });
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

describe('fresh install', () => {
  it('renders a complete page from just the starter content', async () => {
    await seedContent();
    const html = await visit();
    for (const t of ['Yashu Ranparia', 'AI / Python Developer · India', 'Evergen IRM', 'SimShow Teams Bot', 'Biodhara', 'pydantic-env-manager', 'Languages', '9.54', 'NPTEL certification']) expect(html).toContain(t);
    expect(html).toContain('<i>secure</i>'); // *asterisks* in the tagline become the italic accent
    expect(html).toContain('href="mailto:yashuranparia136@gmail.com"');
    expect(count(html, /class="mp-row[ "]/g)).toBe(3);
    expect(html).not.toContain('mp-more'); // starter content fits every list limit
    expect(html).toContain('application/ld+json');
  });
  it('renders sensibly with a completely empty database', async () => {
    const html = await visit();
    expect(html).toContain('Your Name');
    expect(count(html, /<section/g)).toBe(HUBS.length); // hero + every hub except highlights (its figures live inside About)
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('NaN');
  });
  it('lists the sections in the intended order', async () => {
    await seedContent();
    const html = await visit();
    const order = ['id="about"', 'id="work"', 'id="projects"', 'id="skills"', 'id="education"', 'id="contact"'].map((s) => html.indexOf(s));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((i) => i > 0)).toBe(true);
  });
});

describe('admin edits show up on the public site', () => {
  beforeEach(async () => { await signIn(); await seedContent(); });

  it('a new project appears, last, with its link and tags', async () => {
    await saveNode(node({ title: 'Brand New Thing', summary: 'pitch', url: 'https://new.dev', tags: 'Rust, WASM', body: 'details' }));
    const html = await visit();
    expect(html).toContain('Brand New Thing');
    expect(html.indexOf('Brand New Thing')).toBeGreaterThan(html.indexOf('pydantic-env-manager'));
    expect(html).toContain('href="https://new.dev"');
    expect(html).toContain('>Rust<');
  });
  it('editing changes the text; unpublishing hides it; republishing brings it back', async () => {
    await saveNode(node({ title: 'Draftable' }));
    const row = (await db.select().from(nodes).where(eq(nodes.title, 'Draftable')))[0];
    await saveNode(node({ id: row.id, title: 'Renamed' }));
    expect(await visit()).toContain('Renamed');
    await saveNode(form({ id: row.id, hub: 'projects', title: 'Renamed' })); // checkbox absent = unpublished
    expect(await visit()).not.toContain('Renamed');
    await saveNode(node({ id: row.id, title: 'Renamed' }));
    expect(await visit()).toContain('Renamed');
  });
  it('deleting removes it', async () => {
    const [gone] = await db.select().from(nodes).where(eq(nodes.title, 'Biodhara'));
    await deleteNode(form({ id: gone.id }));
    const html = await visit();
    expect(html).not.toContain('>Biodhara</h3>'); // (About's text still links to the live site)
    expect(html).toContain('>pydantic-env-manager</h3>');
  });
  it('moving and drag-reordering change the order on the page', async () => {
    const list = await db.select().from(nodes).where(eq(nodes.hub, 'projects'));
    const [a, b] = list.sort((x, y) => x.position - y.position);
    await moveNode(form({ id: b.id, dir: 'up' }));
    let html = await visit();
    expect(html.indexOf('>pydantic-env-manager</h3>')).toBeLessThan(html.indexOf('>Biodhara</h3>'));
    await reorderNodes('projects', [a.id, b.id]);
    html = await visit();
    expect(html.indexOf('>Biodhara</h3>')).toBeLessThan(html.indexOf('>pydantic-env-manager</h3>'));
  });
  it('a node saved in one section never leaks into another', async () => {
    await saveNode(node({ hub: 'education', title: '3.9', summary: 'Masters' }));
    const html = await visit();
    expect(html.slice(html.indexOf('id="education"'), html.indexOf('id="contact"'))).toContain('Masters');
    expect(html.slice(html.indexOf('id="projects"'), html.indexOf('id="skills"'))).not.toContain('Masters');
  });
  it('settings changes flow to the hero, section headings, colours and the résumé button', async () => {
    const f: Record<string, string> = { siteName: 'Ada Lovelace', role: 'Mathematician', tagline: 'I write *programs* for engines', resumeUrl: 'https://cdn.dev/cv.pdf' };
    for (const [h, c] of Object.entries(DEFAULT_HUBS)) { f[`${h}.name`] = c.name; f[`${h}.blurb`] = c.blurb; f[`${h}.color`] = c.color; }
    f['projects.name'] = 'Engines'; f['projects.blurb'] = 'Things *built*'; f['projects.color'] = '#ff0000';
    await saveSettings(form(f));
    const html = await visit();
    expect(html).toContain('Ada Lovelace');
    expect(html).toContain('>Mathematician<');
    expect(html).toContain('<i>programs</i>');
    expect(html).toContain('Résumé');
    expect(html).toContain('— Engines<');
    expect(html).toContain('Things <i>built</i>');
    expect(html).toMatch(/id="projects"[^>]*data-hue="0"/);
  });
  it('the page cache is invalidated after every admin write', async () => {
    const { revalidated } = await import('./helpers/next');
    await saveNode(node({ title: 'x' }));
    expect(revalidated).toContain('/');
  });
});

describe('growing lists on a real page', () => {
  beforeEach(async () => { await signIn(); await seedContent(); });

  it('12 projects: 4 visible, 8 folded but present, filter pills for the main tags', async () => {
    for (let i = 0; i < 10; i++) await saveNode(node({ title: `Extra ${i}`, tags: i % 2 ? 'Go, Docker' : 'Rust, Docker' }));
    const html = await visit();
    const section = html.slice(html.indexOf('id="projects"'), html.indexOf('id="skills"'));
    expect(count(section, /class="mp-glass mp-proj"/g)).toBe(12);
    expect(count(section, / hidden=""/g)).toBeGreaterThanOrEqual(8);
    expect(section).toContain('Show 8 more projects');
    expect(section).toContain('class="mp-filter"');
    expect(section).toContain('>Docker<');
  });
  it('8 roles, 8 skill groups and 6 education items all fold; nothing is lost', async () => {
    for (let i = 0; i < 5; i++) await saveNode(node({ hub: 'work', title: `Role ${i}`, summary: `Co ${i} · 20${10 + i}` }));
    for (let i = 0; i < 5; i++) await saveNode(node({ hub: 'skills', title: `Group ${i}`, tags: `s${i}` }));
    for (let i = 0; i < 4; i++) await saveNode(node({ hub: 'education', title: `${i}`, summary: `Edu ${i}` }));
    const html = await visit();
    expect(html).toContain('Show 4 more roles');
    expect(html).toContain('Show 4 more skill groups');
    expect(html).toContain('Show 3 more items');
    for (const t of ['Role 4', 'Group 4', 'Edu 3']) expect(html).toContain(t);
  });
  it('a 500-entry section still renders (every entry in the page, one fold button)', async () => {
    await db.insert(nodes).values(Array.from({ length: 500 }, (_, i) => ({ hub: 'projects' as const, title: `Bulk ${i}`, position: 100 + i, tags: [`t${i % 30}`] })));
    const html = await visit();
    expect(count(html, /class="mp-glass mp-proj"/g)).toBe(502);
    expect(count(html, /class="mp-more"/g)).toBe(1);
  });
});

describe('hostile or malformed content never breaks or poisons the page', () => {
  it('escapes markup in every text field and drops raw HTML from Markdown', async () => {
    await db.insert(nodes).values({ hub: 'projects', title: '<script>alert(1)</script>', summary: '"><img src=x onerror=alert(2)>', body: '<script>alert(3)</script>\n\n<iframe src="//evil"></iframe>\n\n**safe**', tags: ['<b>x</b>'] });
    const html = await visit();
    expect(html).not.toMatch(/<script>alert/);
    expect(html).not.toContain('<iframe');
    expect(html).not.toMatch(/<img[^>]*onerror/);
    expect(html).toContain('<strong>safe</strong>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
  it('drops javascript:/data: links and non-https images even if they bypassed the admin form', async () => {
    await db.insert(nodes).values([
      { hub: 'projects', title: 'P1', url: 'javascript:alert(1)', imageUrl: 'http://insecure/a.png', body: '[click](javascript:alert(1))' },
      { hub: 'contact', title: 'C1', url: 'data:text/html;base64,AAAA', summary: 'x' },
    ]);
    const html = await visit();
    expect(html).not.toMatch(/href="javascript:/i);
    expect(html).not.toMatch(/href="data:/i);
    expect(html).not.toContain('src="http://insecure');
  });
  it('JSON-LD cannot be broken out of by a hostile name or link', async () => {
    await db.insert(settings).values({ id: 1, siteName: '</script><script>alert(1)</script>', tagline: '*x*', hubs: DEFAULT_HUBS });
    await db.insert(nodes).values({ hub: 'contact', title: 'GH', url: 'https://x.dev/</script>' });
    const html = await visit();
    const ld = html.slice(html.indexOf('application/ld+json'), html.indexOf('</script>', html.indexOf('application/ld+json')));
    expect(ld).not.toContain('</script');
    expect(html).not.toMatch(/<script>alert/);
  });
  it('copes with empty strings, whitespace and absurd lengths', async () => {
    await db.insert(nodes).values([
      { hub: 'work', title: ' ', summary: '', body: '' },
      { hub: 'projects', title: 'x'.repeat(5000), body: 'y'.repeat(100000), tags: Array.from({ length: 500 }, (_, i) => `t${i}`) },
    ]);
    const html = await visit();
    expect(html.length).toBeGreaterThan(100000);
    expect(html).not.toContain('undefined');
  });
  it('tags that are duplicates or empty strings do not crash the banner or filter', async () => {
    await db.insert(nodes).values(Array.from({ length: 6 }, (_, i) => ({ hub: 'projects' as const, title: `P${i}`, tags: ['A', 'A', '', 'B'] })));
    await db.insert(nodes).values({ hub: 'skills', title: 'S', tags: ['', '', 'A', 'A'] });
    expect(await visit()).toContain('P5');
  });
});

describe('upgrading an existing install (settings saved before the new sections existed)', () => {
  const legacy = {
    about: { name: 'About', color: '#ffcf6b', blurb: 'The person behind the stars.' },
    work: { name: 'Work', color: '#7ee0ff', blurb: 'Custom work heading' },
    skills: { name: 'Skills', color: '#c79bff', blurb: 'Tools.' },
    contact: { name: 'Contact', color: '#ff8fa3', blurb: "Let's build something." },
  };
  beforeEach(() => db.insert(settings).values({ id: 1, siteName: 'Old Site', tagline: '', hubs: legacy as never }));

  it('the home page still renders: saved hubs keep their text, new ones use defaults', async () => {
    await db.insert(nodes).values([{ hub: 'work', title: 'Old job', summary: 'Acme · 2020' }, { hub: 'projects', title: 'New section item' }]);
    const html = await visit();
    expect(html).toContain('Custom work heading');
    expect(html).toContain('— Work<');
    expect(html).toContain('Things I made, <i>shipped</i>'); // default heading for the new Projects section
    expect(html).toContain('New section item');
  });
  it('the admin settings page shows a fieldset for every section, saved or not', async () => {
    await signIn();
    const html = renderToStaticMarkup(await Settings());
    for (const h of HUBS) expect(html).toContain(`name="${h}.name"`);
    expect(html).toContain('>Custom work heading</textarea>');
  });
  it('the admin sidebar names every section and counts entries', async () => {
    await signIn();
    await db.insert(nodes).values([{ hub: 'work', title: 'a' }, { hub: 'work', title: 'b' }]);
    const html = renderToStaticMarkup(await AdminLayout({ children: <p>x</p> }));
    expect(html).toContain('Work'); // the saved name wins over the new default ("Experience")
    expect(html).toContain('Projects');
    expect(html).toMatch(/Work<small>2<\/small>/);
  });
  it('saving settings once upgrades the stored record to all sections', async () => {
    await signIn();
    const f: Record<string, string> = { siteName: 'Old Site', role: '', tagline: '', resumeUrl: '' };
    for (const h of HUBS) { const c = ({ ...DEFAULT_HUBS, ...legacy } as typeof DEFAULT_HUBS)[h]; f[`${h}.name`] = c.name; f[`${h}.blurb`] = c.blurb; f[`${h}.color`] = c.color; }
    await saveSettings(form(f));
    expect(Object.keys((await db.query.settings.findFirst())!.hubs).sort()).toEqual([...HUBS].sort());
  });
});

describe('metadata', () => {
  it('strips the *accent* asterisks from the meta description', async () => {
    await seedContent();
    const m = await generateMetadata();
    expect(m.description).not.toContain('*');
    expect(m.description).toContain('secure');
  });
  it('falls back to a generated description when the tagline is empty', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Ada', tagline: '', hubs: DEFAULT_HUBS });
    expect((await generateMetadata()).description).toContain('Ada');
  });
  it('the JSON-LD description has no asterisks either', async () => {
    await seedContent();
    const html = await visit();
    const ld = JSON.parse(html.match(/application\/ld\+json">([^<]*)</)![1].replace(/&quot;/g, '"').replace(/\\u003c/g, '<'));
    expect(ld.description).not.toContain('*');
    expect(ld.sameAs).toEqual(expect.arrayContaining(['https://github.com/YashuRanparia']));
  });
});
