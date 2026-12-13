'use server';
import { and, eq, gt, sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '../../../db';
import { admins, auditLog, loginAttempts } from '../../../db/schema';
import { verifyAdminLogin } from '../../../lib/env-auth';
import { startSession } from '../../../lib/session';
import { checkCode } from '../../../lib/totp';

const MAX_FAILS = 5;
const WINDOW_MIN = 15;

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const code = String(form.get('code') ?? '');
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  const key = `${ip}|${email}`;

  const since = new Date(Date.now() - WINDOW_MIN * 60_000);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gt(loginAttempts.at, since)));
  if (n >= MAX_FAILS) return `Too many attempts. Try again in ${WINDOW_MIN} minutes.`;

  const passOk = verifyAdminLogin(email, password);
  let admin = await db.query.admins.findFirst({ where: eq(admins.email, email) });
  const totpOk = !admin?.totpEnabled || (!!admin.totpSecret && checkCode(admin.totpSecret, code));

  if (!passOk || !totpOk) {
    await db.insert(loginAttempts).values({ key });
    return admin?.totpEnabled && passOk ? 'Invalid authenticator code.' : 'Invalid email or password.';
  }
  if (!admin) {
    // First sign-in with the env credentials: create the row that stores 2FA + session version.
    const [created] = await db.insert(admins).values({ email }).onConflictDoNothing().returning();
    admin = created ?? (await db.query.admins.findFirst({ where: eq(admins.email, email) }));
  }
  if (!admin) {
    await db.insert(loginAttempts).values({ key });
    return 'Invalid email or password.';
  }
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
  await db.insert(auditLog).values({ action: 'login', detail: ip });
  await startSession(admin.id, admin.sessionVersion);
  redirect('/admin');
}
