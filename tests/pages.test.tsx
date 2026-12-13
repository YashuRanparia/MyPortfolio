import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Home from '../src/app/page';
import Dashboard from '../src/app/admin/page';
import Activity from '../src/app/admin/activity/page';
import AdminLayout from '../src/app/admin/layout';
import HubPage from '../src/app/admin/nodes/[hub]/page';
import Security from '../src/app/admin/security/page';
import Settings from '../src/app/admin/settings/page';
import NotFound from '../src/app/not-found';
import { db } from '../src/db';
import { auditLog, nodes, settings } from '../src/db/schema';
import { DEFAULT_HUBS } from '../src/lib/hubs';
import { newSecret } from '../src/lib/totp';
import { redirectOf, resetNext, signIn } from './helpers/next';
import { resetDb } from './helpers/testdb';

beforeEach(async () => { resetNext(); await resetDb(db); });
afterEach(() => vi.unstubAllEnvs());

// Home returns <><script/><Constellation …/></>; pull both parts apart.
async function home() {
  const root = (await Home()) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>;
  const [script, c] = root.props.children;
  const ld = JSON.parse((script.props as { dangerouslySetInnerHTML: { __html: string } }).dangerouslySetInnerHTML.__html);
  return { ld, props: c.props as { hubs: { id: string; name: string; x: number; y: number; nodes: { id: number; title: string }[] }[]; siteName: string; tagline: string; resumeUrl: string; chatEnabled: boolean } };
}

describe('public home page', () => {
  it('renders the four hubs in fixed order and positions with defaults when the DB is empty', async () => {
    const { props } = await home();
    expect(props.hubs.map((h) => [h.id, h.name])).toEqual([['about', 'About'], ['highlights', 'Highlights'], ['work', 'Experience'], ['projects', 'Projects'], ['skills', 'Skills'], ['education', 'Education'], ['contact', 'Contact']]);
    expect(props).toMatchObject({ siteName: 'Your Name', tagline: '', resumeUrl: '' });
  });
  it('shows only published nodes, grouped by hub and ordered by position then id', async () => {
    await db.insert(nodes).values([
      { hub: 'work', title: 'second', position: 1 }, { hub: 'work', title: 'first', position: 0 },
      { hub: 'work', title: 'draft', position: 2, published: false }, { hub: 'about', title: 'me' },
    ]);
    const { props } = await home();
    expect(props.hubs.find((h) => h.id === 'work')!.nodes.map((n) => n.title)).toEqual(['first', 'second']);
    expect(props.hubs.find((h) => h.id === 'about')!.nodes.map((n) => n.title)).toEqual(['me']);
  });
  it('does not expose internal columns (position, published, updatedAt) to the client', async () => {
    await db.insert(nodes).values({ hub: 'about', title: 'me' });
    const n = (await home()).props.hubs[0].nodes[0];
    expect(Object.keys(n).sort()).toEqual(['body', 'id', 'imageUrl', 'summary', 'tags', 'title', 'url']);
  });
  it('applies saved settings (name, tagline, resume, hub overrides)', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Yashu', tagline: 'tag', resumeUrl: 'https://cdn.dev/r.pdf', hubs: { ...DEFAULT_HUBS, work: { name: 'Career', blurb: 'b', color: '#123456' } } });
    const { props } = await home();
    expect(props).toMatchObject({ siteName: 'Yashu', tagline: 'tag', resumeUrl: 'https://cdn.dev/r.pdf' });
    expect(props.hubs.find((h) => h.id === 'work')!.name).toBe('Career');
  });
  it('enables the chat only when LLM_API_KEY is set', async () => {
    vi.stubEnv('LLM_API_KEY', '');
    expect((await home()).props.chatEnabled).toBe(false);
    vi.stubEnv('LLM_API_KEY', 'k');
    expect((await home()).props.chatEnabled).toBe(true);
  });
  it('emits Person JSON-LD with sameAs from http(s) contact links only', async () => {
    await db.insert(settings).values({ id: 1, siteName: 'Yashu', tagline: 'tag', hubs: DEFAULT_HUBS });
    await db.insert(nodes).values([
      { hub: 'contact', title: 'GH', url: 'https://github.com/x' },
      { hub: 'contact', title: 'Mail', url: 'mailto:a@b.co' },
      { hub: 'work', title: 'Proj', url: 'https://proj.dev' },
    ]);
    const { ld } = await home();
    expect(ld).toMatchObject({ '@type': 'Person', name: 'Yashu', description: 'tag', url: 'http://localhost:3000', sameAs: ['https://github.com/x'] });
  });
  it('omits description when there is no tagline', async () => expect((await home()).ld.description).toBeUndefined());
  it('escapes "<" in JSON-LD so content cannot close the script tag', async () => {
    await db.insert(settings).values({ id: 1, siteName: '</script><b>', tagline: '', hubs: DEFAULT_HUBS });
    const root = (await Home()) as ReactElement<{ children: ReactElement[] }>;
    const raw = (root.props.children[0].props as { dangerouslySetInnerHTML: { __html: string } }).dangerouslySetInnerHTML.__html;
    expect(raw).not.toContain('</script>');
    expect(raw).toContain('\\u003c/script>');
  });
});

describe('admin dashboard', () => {
  it('redirects when signed out', async () => expect(await redirectOf(Dashboard())).toBe('/admin/login'));
  it('shows the star count per hub (0 for empty hubs)', async () => {
    await signIn();
    await db.insert(nodes).values([{ hub: 'work', title: 'a' }, { hub: 'work', title: 'b' }, { hub: 'about', title: 'c' }]);
    const html = renderToStaticMarkup(await Dashboard());
    expect(html).toMatch(/Experience<\/h2><p class="big">2<\/p><p class="dim">entries/);
    expect(html).toMatch(/About<\/h2><p class="big">1<\/p><p class="dim">entry/);
    expect(html).toMatch(/Skills<\/h2><p class="big">0<\/p>/);
  });
});

describe('admin activity log', () => {
  it('redirects when signed out', async () => expect(await redirectOf(Activity())).toBe('/admin/login'));
  it('shows an empty state', async () => {
    await signIn();
    expect(renderToStaticMarkup(await Activity())).toContain('Nothing yet.');
  });
  it('lists entries newest first with formatted timestamps', async () => {
    await signIn();
    await db.insert(auditLog).values([
      { action: 'older', detail: 'd1', at: new Date('2025-01-01T10:00:00Z') },
      { action: 'newer', detail: 'd2', at: new Date('2025-02-01T10:00:00Z') },
    ]);
    const html = renderToStaticMarkup(await Activity());
    expect(html.indexOf('newer')).toBeLessThan(html.indexOf('older'));
    expect(html).toContain('2025-02-01 10:00:00');
    expect(html).not.toContain('Nothing yet.');
  });
  it('caps the list at 100 rows', async () => {
    await signIn();
    await db.insert(auditLog).values(Array.from({ length: 120 }, (_, i) => ({ action: `a${i}` })));
    expect(renderToStaticMarkup(await Activity()).match(/<tr>/g)).toHaveLength(100);
  });
});

describe('admin layout', () => {
  const kids = <p>child</p>;
  it('renders the login page inside the themed shell, without the sidebar, when signed out', async () => {
    const html = renderToStaticMarkup(await AdminLayout({ children: kids }));
    expect(html).toContain('class="adm"');
    expect(html).toContain('child');
    expect(html).not.toContain('Sign out');
  });
  it('wraps children in the admin chrome with all nav links when signed in', async () => {
    await signIn();
    const html = renderToStaticMarkup(await AdminLayout({ children: kids }));
    for (const href of ['/admin/nodes/about', '/admin/nodes/work', '/admin/nodes/projects', '/admin/nodes/skills', '/admin/nodes/education', '/admin/nodes/contact', '/admin/settings', '/admin/security', '/admin/activity']) expect(html).toContain(`href="${href}"`);
    expect(html).toContain('Sign out');
    expect(html).toContain('child');
  });
});

describe('admin hub editor page', () => {
  const page = (hub: string) => HubPage({ params: Promise.resolve({ hub }) });

  it('redirects when signed out', async () => expect(await redirectOf(page('work'))).toBe('/admin/login'));
  it('404s for an unknown hub', async () => { await signIn(); await expect(page('blog')).rejects.toThrow('NEXT_NOT_FOUND'); });
  it('lists nodes in order, flags drafts, and offers a new-entry form', async () => {
    await signIn();
    await db.insert(nodes).values([{ hub: 'work', title: 'B', position: 1 }, { hub: 'work', title: 'A', position: 0 }, { hub: 'work', title: 'Hidden', position: 2, published: false }, { hub: 'about', title: 'NotHere' }]);
    const html = renderToStaticMarkup(await page('work'));
    expect(html.indexOf('>A<') >= 0 || html.indexOf(' A ') >= 0).toBe(true);
    expect(html.indexOf(' A ')).toBeLessThan(html.indexOf(' B '));
    expect(html).toContain('(draft)');
    expect(html).toContain('New entry');
    expect(html).not.toContain('NotHere');
  });
  // Regression: a clicked button's own name/value is not sent with server actions, so ↑ was read as ↓.
  it('sends the move direction as a hidden input in each arrow form', async () => {
    await signIn();
    await db.insert(nodes).values({ hub: 'work', title: 'A' });
    const html = renderToStaticMarkup(await page('work'));
    expect(html).toMatch(/name="dir" value="up"/);
    expect(html).toMatch(/name="dir" value="down"/);
  });
  it('limits link and image fields to safe schemes in the browser too', async () => {
    await signIn();
    const html = renderToStaticMarkup(await page('projects')); // projects use every field, incl. the image
    expect(html).toContain('pattern="(https?://|mailto:).*"');
    expect(html).toContain('pattern="https://.*"');
  });
  it('opens the new-entry form by default when the hub is empty', async () => {
    await signIn();
    expect(renderToStaticMarkup(await page('skills'))).toMatch(/<details class="card" open="">/);
  });
  it('uses the hub colour from settings for the preview', async () => {
    await signIn();
    await db.insert(settings).values({ id: 1, siteName: 'x', hubs: { ...DEFAULT_HUBS, work: { name: 'Work', blurb: '', color: '#abcdef' } } });
    expect(renderToStaticMarkup(await page('work'))).toContain('--col:#abcdef');
  });
});

describe('admin settings page', () => {
  it('redirects when signed out', async () => expect(await redirectOf(Settings())).toBe('/admin/login'));
  it('prefills saved values and every hub fieldset', async () => {
    await signIn();
    await db.insert(settings).values({ id: 1, siteName: 'Yashu', tagline: 'hello', hubs: DEFAULT_HUBS });
    const html = renderToStaticMarkup(await Settings());
    expect(html).toContain('value="Yashu"');
    expect(html).toContain('>hello</textarea>');
    for (const h of ['about', 'highlights', 'work', 'projects', 'skills', 'education', 'contact']) expect(html).toContain(`name="${h}.color"`);
  });
  it('renders with defaults on a fresh install', async () => {
    await signIn();
    expect(renderToStaticMarkup(await Settings())).toContain('Save settings');
  });
});

describe('admin security page', () => {
  it('redirects when signed out', async () => expect(await redirectOf(Security())).toBe('/admin/login'));
  it('offers 2FA setup when it was never started', async () => {
    await signIn();
    const html = renderToStaticMarkup(await Security());
    expect(html).toContain('Set up 2FA');
    expect(html).not.toContain('2FA QR code');
  });
  it('shows the QR code and confirm form while setup is pending', async () => {
    await signIn({ totpSecret: newSecret(), totpEnabled: false });
    const html = renderToStaticMarkup(await Security());
    expect(html).toContain('2FA QR code');
    expect(html).toContain('data:image/png;base64,');
    expect(html).toContain('Enable 2FA');
  });
  it('offers disabling when 2FA is on, without leaking the secret', async () => {
    const secret = newSecret();
    await signIn({ totpSecret: secret, totpEnabled: true });
    const html = renderToStaticMarkup(await Security());
    expect(html).toContain('Disable 2FA');
    expect(html).not.toContain(secret);
  });
  it('shows sign-out-everywhere and env-managed credentials, with no password form', async () => {
    await signIn();
    const html = renderToStaticMarkup(await Security());
    expect(html).toContain('Sign out everywhere');
    expect(html).toContain('ADMIN_PASSWORD');
    expect(html).not.toContain('Change password');
  });
});

describe('not-found page', () => {
  it('links back home', () => expect(renderToStaticMarkup(<NotFound />)).toContain('href="/"'));
});
