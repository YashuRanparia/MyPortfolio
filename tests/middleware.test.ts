import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, middleware } from '../src/middleware';

const key = new TextEncoder().encode(process.env.SESSION_SECRET);
const token = (exp: string | number = '1h') => new SignJWT({ v: 0 }).setProtectedHeader({ alg: 'HS256' }).setSubject('1').setExpirationTime(exp).sign(key);
const req = (path: string, cookie?: string) => new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie: `sid=${cookie}` } : {} });

describe('admin middleware', () => {
  it('only matches admin pages and admin API', () => expect(config.matcher).toEqual(['/admin/:path*', '/api/admin/:path*']));
  it('lets the login page through', async () => expect((await middleware(req('/admin/login'))).status).toBe(200));
  it('redirects signed-out admin pages to login', async () => {
    const res = await middleware(req('/admin/settings'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/admin/login');
  });
  it('redirects the bare /admin and nested paths too', async () => {
    for (const p of ['/admin', '/admin/nodes/work', '/admin/security']) expect((await middleware(req(p))).status).toBe(307);
  });
  it('answers signed-out admin API calls with 401 JSON', async () => {
    const res = await middleware(req('/api/admin/upload-signature'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });
  it('lets a valid session through', async () => expect((await middleware(req('/admin', await token()))).status).toBe(200));
  it('lets a valid session reach the admin API', async () => expect((await middleware(req('/api/admin/upload-signature', await token()))).status).toBe(200));
  it('rejects a forged cookie', async () => expect((await middleware(req('/admin', 'forged'))).status).toBe(307));
  it('rejects an expired token', async () => expect((await middleware(req('/admin', await token(Math.floor(Date.now() / 1000) - 60)))).status).toBe(307));
});
