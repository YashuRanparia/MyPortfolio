import { eq } from 'drizzle-orm';
import { generateSync } from 'otplib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../src/app/admin/login/actions';
import { db } from '../src/db';
import { admins, auditLog, loginAttempts } from '../src/db/schema';
import { newSecret } from '../src/lib/totp';
import { verifyToken } from '../src/lib/session';
import { PASSWORD, form, jar, redirectOf, reqHeaders, resetNext, seedAdmin } from './helpers/next';
import { resetDb } from './helpers/testdb';

const creds = (over: Record<string, string> = {}) => form({ email: 'admin@example.com', password: PASSWORD, ...over });
const attempts = (key = 'local|admin@example.com') => db.select().from(loginAttempts).where(eq(loginAttempts.key, key));

beforeEach(async () => { resetNext(); await resetDb(db); });
afterEach(() => vi.unstubAllEnvs());

describe('login', () => {
  it('creates the admin row on first login when the database has none', async () => {
    expect(await redirectOf(login(null, creds()))).toBe('/admin');
    const [row] = await db.select().from(admins);
    expect(row.email).toBe('admin@example.com');
  });
  it('fails closed when ADMIN_EMAIL / ADMIN_PASSWORD are missing', async () => {
    vi.stubEnv('ADMIN_EMAIL', '');
    vi.stubEnv('ADMIN_PASSWORD', '');
    expect(await login(null, creds())).toBe('Invalid email or password.');
    expect(await db.select().from(admins)).toHaveLength(0);
  });
  it('signs in with correct credentials: redirects to /admin and sets a session cookie', async () => {
    const a = await seedAdmin();
    expect(await redirectOf(login(null, creds()))).toBe('/admin');
    expect(await verifyToken(jar.get('sid')!.value)).toEqual({ sub: String(a.id), v: 0 });
  });
  it('writes an audit entry with the client ip', async () => {
    await seedAdmin();
    reqHeaders.set('x-forwarded-for', '9.9.9.9, 10.0.0.1');
    await redirectOf(login(null, creds()));
    const [row] = await db.select().from(auditLog);
    expect(row).toMatchObject({ action: 'login', detail: '9.9.9.9' });
  });
  it('normalises email case and whitespace', async () => {
    await seedAdmin();
    expect(await redirectOf(login(null, creds({ email: '  ADMIN@Example.COM ' })))).toBe('/admin');
  });
  it('rejects a wrong password without setting a cookie, and records the failure', async () => {
    await seedAdmin();
    expect(await login(null, creds({ password: 'nope-nope-nope' }))).toBe('Invalid email or password.');
    expect(jar.has('sid')).toBe(false);
    expect(await attempts()).toHaveLength(1);
  });
  it('gives the same message for an unknown email (no account enumeration)', async () => {
    await seedAdmin();
    expect(await login(null, creds({ email: 'ghost@example.com' }))).toBe('Invalid email or password.');
    expect(await attempts('local|ghost@example.com')).toHaveLength(1);
  });
  it('treats missing fields as a failed login', async () => {
    expect(await login(null, new FormData())).toBe('Invalid email or password.');
  });
  it('locks out after 5 failures, even for the right password', async () => {
    await seedAdmin();
    for (let i = 0; i < 5; i++) expect(await login(null, creds({ password: 'wrong-wrong-wrong' }))).toBe('Invalid email or password.');
    expect(await login(null, creds())).toMatch(/Too many attempts/);
    expect(jar.has('sid')).toBe(false);
  });
  it('ignores failures older than the 15 minute window', async () => {
    await seedAdmin();
    const old = new Date(Date.now() - 16 * 60_000);
    await db.insert(loginAttempts).values(Array.from({ length: 5 }, () => ({ key: 'local|admin@example.com', at: old })));
    expect(await redirectOf(login(null, creds()))).toBe('/admin');
  });
  it('limits per ip+email: another ip is not locked out', async () => {
    await seedAdmin();
    reqHeaders.set('x-forwarded-for', '1.1.1.1');
    for (let i = 0; i < 5; i++) await login(null, creds({ password: 'wrong-wrong-wrong' }));
    expect(await login(null, creds())).toMatch(/Too many/);
    reqHeaders.set('x-forwarded-for', '2.2.2.2');
    expect(await redirectOf(login(null, creds()))).toBe('/admin');
  });
  it('clears recorded failures after a successful login', async () => {
    await seedAdmin();
    await login(null, creds({ password: 'wrong-wrong-wrong' }));
    await redirectOf(login(null, creds()));
    expect(await attempts()).toHaveLength(0);
  });

  describe('with 2FA enabled', () => {
    const setup = async () => { const secret = newSecret(); await seedAdmin({ totpSecret: secret, totpEnabled: true }); return secret; };

    it('requires a code: right password but no code → authenticator message', async () => {
      await setup();
      expect(await login(null, creds())).toBe('Invalid authenticator code.');
      expect(jar.has('sid')).toBe(false);
    });
    it('rejects a wrong code', async () => {
      await setup();
      expect(await login(null, creds({ code: '000000' }))).toBe('Invalid authenticator code.');
    });
    it('accepts the current code, with or without spaces', async () => {
      const secret = await setup();
      const code = generateSync({ secret });
      expect(await redirectOf(login(null, creds({ code })))).toBe('/admin');
      jar.clear();
      expect(await redirectOf(login(null, creds({ code: `${code.slice(0, 3)} ${code.slice(3)}` })))).toBe('/admin');
    });
    it('does not reveal a valid code check when the password is wrong', async () => {
      const secret = await setup();
      expect(await login(null, creds({ password: 'wrong-wrong-wrong', code: generateSync({ secret }) }))).toBe('Invalid email or password.');
    });
    it('fails closed when 2FA is enabled but the secret is missing', async () => {
      await seedAdmin({ totpEnabled: true, totpSecret: null });
      expect(await login(null, creds({ code: '123456' }))).toBe('Invalid authenticator code.');
    });
    it('counts bad codes toward the lockout', async () => {
      await setup();
      for (let i = 0; i < 5; i++) await login(null, creds({ code: '000000' }));
      expect(await login(null, creds({ code: '000000' }))).toMatch(/Too many/);
    });
  });
});
