import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endSession, startSession, verifyToken } from '../src/lib/session';
import { cleared, jar, resetNext } from './helpers/next';

const key = new TextEncoder().encode(process.env.SESSION_SECRET);
const sign = (exp: string | number, secret = key) =>
  new SignJWT({ v: 3 }).setProtectedHeader({ alg: 'HS256' }).setSubject('7').setIssuedAt().setExpirationTime(exp).sign(secret);

beforeEach(resetNext);
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('verifyToken', () => {
  it('accepts a valid token and returns its claims', async () => {
    expect(await verifyToken(await sign('1h'))).toEqual({ sub: '7', v: 3 });
  });
  it('rejects missing, garbage, expired, tampered and wrongly-signed tokens', async () => {
    const good = await sign('1h');
    expect(await verifyToken(undefined)).toBeNull();
    expect(await verifyToken('')).toBeNull();
    expect(await verifyToken('not-a-jwt')).toBeNull();
    expect(await verifyToken(await sign(Math.floor(Date.now() / 1000) - 60))).toBeNull();
    expect(await verifyToken(good.slice(0, -2) + 'xx')).toBeNull();
    expect(await verifyToken(await sign('1h', new TextEncoder().encode('another-secret-another-secret-12345')))).toBeNull();
  });
  it('rejects tokens signed with a different algorithm (alg confusion)', async () => {
    const hs512 = await new SignJWT({ v: 1 }).setProtectedHeader({ alg: 'HS512' }).setSubject('1').setExpirationTime('1h').sign(key);
    expect(await verifyToken(hs512)).toBeNull();
  });
  it('rejects an unsigned (alg:none) token', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    expect(await verifyToken(`${b64({ alg: 'none' })}.${b64({ sub: '1', v: 0 })}.`)).toBeNull();
  });
  it('rejects everything when SESSION_SECRET is missing or too short', async () => {
    const good = await sign('1h');
    vi.stubEnv('SESSION_SECRET', 'short');
    expect(await verifyToken(good)).toBeNull();
    vi.stubEnv('SESSION_SECRET', '');
    expect(await verifyToken(good)).toBeNull();
  });
});

describe('startSession / endSession', () => {
  it('sets an httpOnly, SameSite=Strict cookie holding a verifiable token for 12h', async () => {
    await startSession(5, 2);
    const c = jar.get('sid')!;
    expect(await verifyToken(c.value)).toEqual({ sub: '5', v: 2 });
    expect(c.opts).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/', maxAge: 43200, secure: false });
  });
  it('refuses to issue a token without a strong secret', async () => {
    vi.stubEnv('SESSION_SECRET', 'short');
    await expect(startSession(1, 0)).rejects.toThrow(/SESSION_SECRET/);
  });
  it('endSession deletes the cookie', async () => {
    await startSession(1, 0);
    await endSession();
    expect(jar.has('sid')).toBe(false);
  });
  // Regression: logout did nothing in production because the clearing cookie lacked Secure,
  // and browsers ignore updates to a __Host- cookie that isn't Secure.
  it('clears the cookie with the same Secure/path/SameSite attributes as it was set with (production)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const prod = await import('../src/lib/session');
    await prod.startSession(1, 0);
    await prod.endSession();
    expect(jar.has('__Host-sid')).toBe(false);
    expect(cleared).toEqual([{ name: '__Host-sid', opts: { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 0 } }]);
  });
  it('uses the __Host- cookie name and Secure flag in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const prod = await import('../src/lib/session');
    expect(prod.COOKIE).toBe('__Host-sid');
    await prod.startSession(1, 0);
    expect(jar.get('__Host-sid')!.opts).toMatchObject({ secure: true });
  });
});
