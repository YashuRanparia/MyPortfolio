// Creates the admin account (from ADMIN_EMAIL / ADMIN_PASSWORD) and starter content on a fresh DB.
// Safe to re-run: existing admin password is reset only with --reset-admin; content is seeded only if empty.
// --reseed-content replaces the old placeholder content with the Morph starter content (refuses if you wrote
// content yourself, unless --force).
import { hashPassword } from '../src/lib/password';
import { db } from '../src/db';
import { admins } from '../src/db/schema';
import { seedContent } from './seed-content';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) first');

const passwordHash = await hashPassword(password);
if (process.argv.includes('--reset-admin')) {
  await db.insert(admins).values({ email, passwordHash }).onConflictDoUpdate({ target: admins.email, set: { passwordHash, totpSecret: null, totpEnabled: false } });
} else {
  await db.insert(admins).values({ email, passwordHash }).onConflictDoNothing();
}

const r = await seedContent({ reseed: process.argv.includes('--reseed-content'), force: process.argv.includes('--force') });
if (r.status === 'refused') {
  console.log(`Refusing: ${r.custom} node(s) look hand-written. Re-run with --force to replace everything.`);
  process.exit(1);
}
if (r.status === 'reseeded') console.log('Content replaced with the Morph starter content.');
console.log('Seed done for', email);
process.exit(0);
