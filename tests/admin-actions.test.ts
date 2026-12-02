import { verifyPassword as verify } from '../src/lib/password';
import { asc, eq } from 'drizzle-orm';
import { generateSync } from 'otplib';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db';
import { admins, auditLog, nodes, settings } from '../src/db/schema';
import {
  beginTotp, changePassword, confirmTotp, deleteNode, disableTotp, logout, moveNode, reorderNodes,
  saveNode, saveSettings, signOutEverywhere,
} from '../src/lib/admin-actions';
import { DEFAULT_HUBS } from '../src/lib/hubs';
import { requireAdmin } from '../src/lib/auth';
import { verifyToken } from '../src/lib/session';
import { newSecret } from '../src/lib/totp';
import { PASSWORD, form, jar, redirectOf, resetNext, revalidated, signIn } from './helpers/next';
import { resetDb } from './helpers/testdb';

beforeEach(async () => { resetNext(); await resetDb(db); });

const actions = () => db.select().from(auditLog).orderBy(asc(auditLog.id)).then((r) => r.map((x) => x.action));
const node = (over: Record<string, string | number | boolean | undefined> = {}) =>
  form({ hub: 'work', title: 'Alpha', summary: 'pitch', body: 'b', url: 'https://a.dev', imageUrl: 'https://img.dev/a.png', tags: 'ts, pg', published: 'on', ...over });
const order = (hub = 'work') => db.select().from(nodes).where(eq(nodes.hub, hub as 'work')).orderBy(asc(nodes.position), asc(nodes.id)).then((r) => r.map((n) => n.title));
const mk = async (hub: string, titles: string[]) => { for (const title of titles) await saveNode(node({ hub, title })); };

describe('authorization: every action requires a signed-in admin', () => {
  it.each([
    ['saveNode', () => saveNode(node())],
    ['deleteNode', () => deleteNode(form({ id: 1 }))],
    ['moveNode', () => moveNode(form({ id: 1, dir: 'up' }))],
    ['reorderNodes', () => reorderNodes('work', [1])],
    ['saveSettings', () => saveSettings(form({}))],
    ['changePassword', () => changePassword(null, form({}))],
    ['signOutEverywhere', () => signOutEverywhere()],
    ['beginTotp', () => beginTotp()],
    ['confirmTotp', () => confirmTotp(null, form({}))],
    ['disableTotp', () => disableTotp(null, form({}))],
  ])('%s redirects to /admin/login and changes nothing', async (_n, run) => {
    expect(await redirectOf(run())).toBe('/admin/login');
    expect(await db.select().from(nodes)).toHaveLength(0);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });
});

describe('logout', () => {
  it('clears the cookie and redirects to login', async () => {
    await signIn();
    expect(await redirectOf(logout())).toBe('/admin/login');
    expect(jar.has('sid')).toBe(false);
  });
});

describe('saveNode', () => {
  beforeEach(async () => { await signIn(); });

  it('creates a node with parsed fields, audits it and revalidates', async () => {
    await saveNode(node());
    const [n] = await db.select().from(nodes);
    expect(n).toMatchObject({ hub: 'work', title: 'Alpha', summary: 'pitch', body: 'b', url: 'https://a.dev', imageUrl: 'https://img.dev/a.png', tags: ['ts', 'pg'], published: true, position: 0 });
    expect(await actions()).toEqual(['node.create']);
    expect(revalidated).toEqual(['/', '/admin']);
  });
  it('appends new nodes at the end of their own hub', async () => {
    await mk('work', ['A', 'B']);
    await mk('about', ['X']);
    expect((await db.select().from(nodes).orderBy(asc(nodes.id))).map((n) => [n.title, n.position])).toEqual([['A', 0], ['B', 1], ['X', 0]]);
  });
  it('trims title and applies defaults for missing optional fields', async () => {
    await saveNode(form({ hub: 'about', title: '  Hi  ' }));
    expect(await db.select().from(nodes)).toMatchObject([{ title: 'Hi', summary: '', body: '', url: '', imageUrl: '', tags: [], published: false }]);
  });
  it('treats an unchecked box as unpublished', async () => {
    await saveNode(node({ published: undefined }));
    expect((await db.select().from(nodes))[0].published).toBe(false);
  });
  it('splits tags, drops blanks and caps at 40', async () => {
    await saveNode(node({ tags: ' a ,, b ,' }));
    expect((await db.select().from(nodes))[0].tags).toEqual(['a', 'b']);
    await saveNode(node({ title: 'Many', tags: Array.from({ length: 60 }, (_, i) => `t${i}`).join(',') }));
    expect((await db.select().from(nodes).where(eq(nodes.title, 'Many')))[0].tags).toHaveLength(40);
  });
  it('updates an existing node in place (id present), keeps position, audits', async () => {
    await mk('work', ['A', 'B']);
    const [a] = await db.select().from(nodes).where(eq(nodes.title, 'A'));
    await saveNode(node({ id: a.id, title: 'A2' }));
    expect(await order()).toEqual(['A2', 'B']);
    expect(await actions()).toEqual(['node.create', 'node.create', 'node.update']);
  });
  it('will not move a node to another hub through update (hub is part of the match)', async () => {
    await mk('work', ['A']);
    const [a] = await db.select().from(nodes);
    await saveNode(node({ id: a.id, hub: 'about', title: 'Hijack' }));
    expect(await order('work')).toEqual(['A']);
  });
  it('accepts mailto: and http: links', async () => {
    await saveNode(node({ url: 'mailto:me@x.dev' }));
    await saveNode(node({ title: 'H', url: 'http://x.dev' }));
    expect((await db.select().from(nodes)).map((n) => n.url)).toEqual(['mailto:me@x.dev', 'http://x.dev']);
  });

  it.each([
    ['unknown hub', { hub: 'blog' }],
    ['missing hub', { hub: undefined }],
    ['empty title', { title: '   ' }],
    ['title over 120 chars', { title: 'x'.repeat(121) }],
    ['summary over 300 chars', { summary: 'x'.repeat(301) }],
    ['body over 20000 chars', { body: 'x'.repeat(20001) }],
    ['javascript: link', { url: 'javascript:alert(1)' }],
    ['data: link', { url: 'data:text/html,hi' }],
    ['plain-text link', { url: 'example.com' }],
    ['http (non-https) image', { imageUrl: 'http://img.dev/a.png' }],
    ['javascript: image', { imageUrl: 'javascript:alert(1)' }],
  ])('rejects %s without writing anything', async (_n, over) => {
    await expect(saveNode(node(over as never))).rejects.toThrow();
    expect(await db.select().from(nodes)).toHaveLength(0);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });
});

describe('deleteNode', () => {
  beforeEach(async () => { await signIn(); });

  it('deletes the node and audits hub + title', async () => {
    await mk('work', ['A']);
    const [a] = await db.select().from(nodes);
    await deleteNode(form({ id: a.id }));
    expect(await db.select().from(nodes)).toHaveLength(0);
    const log = await db.select().from(auditLog).where(eq(auditLog.action, 'node.delete'));
    expect(log[0].detail).toBe('work: A');
  });
  it('is a quiet no-op for an unknown id (no audit entry)', async () => {
    await deleteNode(form({ id: 12345 }));
    expect(await actions()).toEqual([]);
  });
  it('is a quiet no-op for a non-numeric id', async () => {
    await mk('work', ['A']);
    await deleteNode(form({ id: 'abc' }));
    expect(await order()).toEqual(['A']);
  });
});

describe('moveNode', () => {
  beforeEach(async () => { await signIn(); await mk('work', ['A', 'B', 'C']); });
  const id = async (t: string) => (await db.select().from(nodes).where(eq(nodes.title, t)))[0].id;

  it('moves a node up', async () => { await moveNode(form({ id: await id('B'), dir: 'up' })); expect(await order()).toEqual(['B', 'A', 'C']); });
  it('moves a node down', async () => { await moveNode(form({ id: await id('B'), dir: 'down' })); expect(await order()).toEqual(['A', 'C', 'B']); });
  it('does nothing past the top edge', async () => { await moveNode(form({ id: await id('A'), dir: 'up' })); expect(await order()).toEqual(['A', 'B', 'C']); });
  it('does nothing past the bottom edge', async () => { await moveNode(form({ id: await id('C'), dir: 'down' })); expect(await order()).toEqual(['A', 'B', 'C']); });
  it('does nothing for an unknown id', async () => { await moveNode(form({ id: 999, dir: 'up' })); expect(await order()).toEqual(['A', 'B', 'C']); });
  it('does nothing for a non-numeric id', async () => { await moveNode(form({ id: 'abc', dir: 'up' })); expect(await order()).toEqual(['A', 'B', 'C']); });
  it('treats any non-"up" direction as down', async () => { await moveNode(form({ id: await id('A'), dir: 'sideways' })); expect(await order()).toEqual(['B', 'A', 'C']); });
  it('only reorders within the same hub', async () => {
    await mk('about', ['X', 'Y']);
    await moveNode(form({ id: await id('A'), dir: 'down' }));
    expect(await order('about')).toEqual(['X', 'Y']);
  });
  it('renumbers positions contiguously after a move', async () => {
    await moveNode(form({ id: await id('C'), dir: 'up' }));
    expect((await db.select().from(nodes).orderBy(asc(nodes.position))).map((n) => n.position)).toEqual([0, 1, 2]);
  });
});

describe('reorderNodes', () => {
  beforeEach(async () => { await signIn(); await mk('work', ['A', 'B', 'C']); });
  const ids = async () => (await db.select().from(nodes).orderBy(asc(nodes.id))).map((n) => n.id);

  it('applies the given order and audits it', async () => {
    const [a, b, c] = await ids();
    await reorderNodes('work', [c, a, b]);
    expect(await order()).toEqual(['C', 'A', 'B']);
    expect(await actions()).toContain('node.reorder');
  });
  it('ignores ids that belong to another hub', async () => {
    await mk('about', ['X']);
    const x = (await db.select().from(nodes).where(eq(nodes.title, 'X')))[0];
    await reorderNodes('work', [x.id]);
    expect(x.position).toBe(0);
    expect((await db.select().from(nodes).where(eq(nodes.id, x.id)))[0].position).toBe(0);
  });
  it('rejects an unknown hub', async () => { await expect(reorderNodes('blog', [1])).rejects.toThrow(); });
  it('rejects non-integer ids', async () => { await expect(reorderNodes('work', [1.5])).rejects.toThrow(); });
  it('rejects more than 500 ids', async () => { await expect(reorderNodes('work', Array.from({ length: 501 }, (_, i) => i))).rejects.toThrow(); });
  it('accepts an empty list', async () => { await reorderNodes('work', []); expect(await order()).toEqual(['A', 'B', 'C']); });
});

describe('saveSettings', () => {
  beforeEach(async () => { await signIn(); });
  const hubs = (over: Record<string, string> = {}) => {
    const f: Record<string, string> = {};
    for (const [h, c] of Object.entries(DEFAULT_HUBS)) { f[`${h}.name`] = c.name; f[`${h}.blurb`] = c.blurb; f[`${h}.color`] = c.color; }
    return { ...f, ...over };
  };
  const fields = (over: Record<string, string> = {}) => form({ siteName: 'Yashu', tagline: 'hi', resumeUrl: 'https://cdn.dev/r.pdf', ...hubs(), ...over });

  it('inserts the settings row on first save and audits', async () => {
    await saveSettings(fields());
    expect(await db.select().from(settings)).toMatchObject([{ id: 1, siteName: 'Yashu', tagline: 'hi', resumeUrl: 'https://cdn.dev/r.pdf' }]);
    expect(await actions()).toEqual(['settings.update']);
    expect(revalidated).toEqual(['/', '/admin']);
  });
  it('updates the same row on later saves (upsert)', async () => {
    await saveSettings(fields());
    await saveSettings(fields({ siteName: 'Renamed', 'work.color': '#112233' }));
    const rows = await db.select().from(settings);
    expect(rows).toHaveLength(1);
    expect(rows[0].siteName).toBe('Renamed');
    expect(rows[0].hubs.work.color).toBe('#112233');
  });
  it('allows an empty tagline and empty resume', async () => {
    await saveSettings(fields({ tagline: '', resumeUrl: '' }));
    expect(await db.select().from(settings)).toMatchObject([{ tagline: '', resumeUrl: '' }]);
  });
  it.each([
    ['empty site name', { siteName: ' ' }],
    ['site name over 80', { siteName: 'x'.repeat(81) }],
    ['tagline over 300', { tagline: 'x'.repeat(301) }],
    ['non-https resume', { resumeUrl: 'http://x.dev/r.pdf' }],
    ['bad colour (no #)', { 'work.color': '112233' }],
    ['bad colour (3 digits)', { 'work.color': '#123' }],
    ['bad colour (non-hex)', { 'about.color': '#zzzzzz' }],
    ['empty hub name', { 'skills.name': '' }],
    ['hub name over 30', { 'skills.name': 'x'.repeat(31) }],
    ['hub blurb over 300', { 'contact.blurb': 'x'.repeat(301) }],
  ])('rejects %s', async (_n, over) => {
    await expect(saveSettings(fields(over))).rejects.toThrow();
    expect(await db.select().from(settings)).toHaveLength(0);
  });
});

describe('changePassword', () => {
  const NEW = 'a-brand-new-password';
  it('rejects a short new password before checking the old one', async () => {
    await signIn();
    expect(await changePassword(null, form({ current: 'whatever', next: 'short' }))).toEqual({ err: 'New password must be at least 12 characters.' });
  });
  it('rejects a wrong current password and leaves the hash alone', async () => {
    const a = await signIn();
    expect(await changePassword(null, form({ current: 'wrong-wrong-wrong', next: NEW }))).toEqual({ err: 'Current password is wrong.' });
    expect((await db.select().from(admins).where(eq(admins.id, a.id)))[0].passwordHash).toBe(a.passwordHash);
  });
  it('changes the password, bumps the session version, audits, and keeps this device signed in', async () => {
    const a = await signIn();
    const oldCookie = jar.get('sid')!.value;
    expect(await changePassword(null, form({ current: PASSWORD, next: NEW }))).toEqual({ ok: 'Password changed. Other sessions were signed out.' });
    const row = (await db.select().from(admins).where(eq(admins.id, a.id)))[0];
    expect(await verify(row.passwordHash, NEW)).toBe(true);
    expect(await verify(row.passwordHash, PASSWORD)).toBe(false);
    expect(row.sessionVersion).toBe(1);
    expect(await actions()).toContain('password.change');
    expect(await verifyToken(jar.get('sid')!.value)).toEqual({ sub: String(a.id), v: 1 });
    expect((await requireAdmin()).id).toBe(a.id); // this device still works…
    jar.set('sid', { value: oldCookie });
    expect(await redirectOf(requireAdmin())).toBe('/admin/login'); // …the old token does not
  });
  it('treats missing form fields as an error, not a crash', async () => {
    await signIn();
    expect(await changePassword(null, form({}))).toMatchObject({ err: expect.any(String) });
  });
});

describe('signOutEverywhere', () => {
  it('bumps the version, audits, clears the cookie and redirects', async () => {
    const a = await signIn();
    expect(await redirectOf(signOutEverywhere())).toBe('/admin/login');
    expect((await db.select().from(admins).where(eq(admins.id, a.id)))[0].sessionVersion).toBe(1);
    expect(await actions()).toEqual(['session.revoke_all']);
    expect(jar.has('sid')).toBe(false);
  });
});

describe('two-factor auth', () => {
  const row = (id: number) => db.select().from(admins).where(eq(admins.id, id)).then((r) => r[0]);

  it('beginTotp stores a pending (not yet enabled) secret', async () => {
    const a = await signIn();
    await beginTotp();
    const r = await row(a.id);
    expect(r.totpSecret).toBeTruthy();
    expect(r.totpEnabled).toBe(false);
    expect(revalidated).toEqual(['/admin/security']);
  });
  it('beginTotp restarts setup with a new secret and turns 2FA off', async () => {
    const a = await signIn({ totpSecret: newSecret(), totpEnabled: true });
    const before = (await row(a.id)).totpSecret;
    await beginTotp();
    const r = await row(a.id);
    expect(r.totpSecret).not.toBe(before);
    expect(r.totpEnabled).toBe(false);
  });
  it('confirmTotp fails when setup was never started', async () => {
    await signIn();
    expect(await confirmTotp(null, form({ code: '123456' }))).toEqual({ err: 'Code did not match. Try the next one.' });
  });
  it('confirmTotp rejects a wrong code and keeps 2FA off', async () => {
    const a = await signIn({ totpSecret: newSecret() });
    expect(await confirmTotp(null, form({ code: '000000' }))).toMatchObject({ err: expect.any(String) });
    expect((await row(a.id)).totpEnabled).toBe(false);
  });
  it('confirmTotp enables 2FA with the right code and audits', async () => {
    const secret = newSecret();
    const a = await signIn({ totpSecret: secret });
    expect(await confirmTotp(null, form({ code: generateSync({ secret }) }))).toEqual({ ok: '2FA enabled.' });
    expect((await row(a.id)).totpEnabled).toBe(true);
    expect(await actions()).toEqual(['2fa.enable']);
  });
  it('disableTotp needs the password', async () => {
    const a = await signIn({ totpSecret: newSecret(), totpEnabled: true });
    expect(await disableTotp(null, form({ password: 'wrong-wrong-wrong' }))).toEqual({ err: 'Password is wrong.' });
    expect((await row(a.id)).totpEnabled).toBe(true);
  });
  it('disableTotp clears the secret with the right password and audits', async () => {
    const a = await signIn({ totpSecret: newSecret(), totpEnabled: true });
    expect(await disableTotp(null, form({ password: PASSWORD }))).toEqual({ ok: '2FA disabled.' });
    expect(await row(a.id)).toMatchObject({ totpSecret: null, totpEnabled: false });
    expect(await actions()).toEqual(['2fa.disable']);
  });
});
