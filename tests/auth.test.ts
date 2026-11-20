import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db';
import { admins } from '../src/db/schema';
import { requireAdmin } from '../src/lib/auth';
import { jar, redirectOf, resetNext, signIn, tokenFor } from './helpers/next';
import { resetDb } from './helpers/testdb';
import { eq } from 'drizzle-orm';

beforeEach(async () => { resetNext(); await resetDb(db); });

describe('requireAdmin', () => {
  it('redirects to login without a cookie', async () => expect(await redirectOf(requireAdmin())).toBe('/admin/login'));
  it('redirects on a forged cookie', async () => {
    jar.set('sid', { value: 'forged' });
    expect(await redirectOf(requireAdmin())).toBe('/admin/login');
  });
  it('returns the admin row for a valid session', async () => {
    const a = await signIn();
    expect((await requireAdmin()).id).toBe(a.id);
  });
  it('redirects when the session version is stale (password change / sign-out-everywhere)', async () => {
    const a = await signIn();
    await db.update(admins).set({ sessionVersion: 1 }).where(eq(admins.id, a.id));
    expect(await redirectOf(requireAdmin())).toBe('/admin/login');
  });
  it('redirects when the admin no longer exists', async () => {
    jar.set('sid', { value: await tokenFor(999) });
    expect(await redirectOf(requireAdmin())).toBe('/admin/login');
  });
});
