import { hashPassword as hash } from '../../src/lib/password';
import { SignJWT } from 'jose';
import { db } from '../../src/db';
import { admins } from '../../src/db/schema';

// Shared state behind the mocked next/headers + next/navigation (see tests/setup.ts).
export const jar = new Map<string, { value: string; opts?: Record<string, unknown> }>();
export const reqHeaders = new Map<string, string>();
export const revalidated: string[] = [];

export class RedirectError extends Error {
  constructor(public url: string) { super(`REDIRECT:${url}`); }
}

// Every clearing Set-Cookie (empty value / maxAge 0), so tests can assert its attributes.
export const cleared: { name: string; opts?: Record<string, unknown> }[] = [];

export const cookieStore = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
  // Like a browser: a Set-Cookie with an empty value / maxAge 0 removes the cookie.
  set: (name: string, value: string, opts?: Record<string, unknown>) => {
    if (value === '' || opts?.maxAge === 0) { jar.delete(name); cleared.push({ name, opts }); } else jar.set(name, { value, opts });
  },
  // A bare delete(name) carries no attributes (no Secure), which is exactly what browsers reject for __Host- cookies.
  delete: (name: string) => void (jar.delete(name), cleared.push({ name })),
};
export const headerStore = { get: (k: string) => reqHeaders.get(k.toLowerCase()) ?? null };

export const resetNext = () => { jar.clear(); reqHeaders.clear(); revalidated.length = 0; cleared.length = 0; };

// Awaits a call that is expected to redirect and returns the target URL.
export async function redirectOf(p: Promise<unknown>) {
  try { await p; } catch (e) { if (e instanceof RedirectError) return e.url; throw e; }
  return null;
}

export const PASSWORD = 'correct-horse-battery';
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET);

export async function seedAdmin(over: Partial<typeof admins.$inferInsert> = {}) {
  const [row] = await db.insert(admins).values({ email: 'admin@example.com', passwordHash: await hash(PASSWORD), ...over }).returning();
  return row;
}

export const tokenFor = (id: number, v = 0) =>
  new SignJWT({ v }).setProtectedHeader({ alg: 'HS256' }).setSubject(String(id)).setIssuedAt().setExpirationTime('1h').sign(key());

// Puts a valid session cookie in the jar and returns the admin row.
export async function signIn(over: Partial<typeof admins.$inferInsert> = {}) {
  const admin = await seedAdmin(over);
  jar.set('sid', { value: await tokenFor(admin.id, admin.sessionVersion) });
  return admin;
}

export const form = (fields: Record<string, string | number | boolean | undefined>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) f.set(k, String(v));
  return f;
};
