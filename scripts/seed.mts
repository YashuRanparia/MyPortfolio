// Creates the admin row (2FA state + session version) and starter content on a fresh DB.
// Credentials themselves come from ADMIN_EMAIL / ADMIN_PASSWORD at runtime, not from this table.
// Safe to re-run: --reset-admin clears 2FA and signs out every session; content is seeded only if empty.
// --reseed-content replaces the old placeholder content with the Morph starter content (refuses if you wrote
// content yourself, unless --force).
import { sql } from 'drizzle-orm';
import { db } from '../src/db';
import { admins } from '../src/db/schema';
import { seedContent } from './seed-content';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
if (!email) throw new Error('Set ADMIN_EMAIL first (ADMIN_PASSWORD is also needed at runtime)');

if (process.argv.includes('--reset-admin')) {
  await db.insert(admins).values({ email }).onConflictDoUpdate({
    target: admins.email,
    set: { totpSecret: null, totpEnabled: false, sessionVersion: sql`${admins.sessionVersion} + 1` },
  });
} else {
  await db.insert(admins).values({ email }).onConflictDoNothing();
}

const r = await seedContent({ reseed: process.argv.includes('--reseed-content'), force: process.argv.includes('--force') });
if (r.status === 'refused') {
  console.log(`Refusing: ${r.custom} node(s) look hand-written. Re-run with --force to replace everything.`);
  process.exit(1);
}
if (r.status === 'reseeded') console.log('Content replaced with the Morph starter content.');
console.log('Seed done for', email);
process.exit(0);
