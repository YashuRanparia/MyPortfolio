// Creates the admin account (from ADMIN_EMAIL / ADMIN_PASSWORD) and sample content on a fresh DB.
// Safe to re-run: existing admin password is reset only with --reset-admin; content is seeded only if empty.
import { hash } from '@node-rs/argon2';
import { db } from '../src/db';
import { count, notInArray, sql } from 'drizzle-orm';
import { admins, nodes, settings } from '../src/db/schema';
import { DEFAULT_HUBS, withDefaults } from '../src/lib/hubs';
import { NODES, SETTINGS } from './portfolio-content';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) first');

const passwordHash = await hash(password);
if (process.argv.includes('--reset-admin')) {
  await db.insert(admins).values({ email, passwordHash }).onConflictDoUpdate({ target: admins.email, set: { passwordHash, totpSecret: null, totpEnabled: false } });
} else {
  await db.insert(admins).values({ email, passwordHash }).onConflictDoNothing();
}

await db.insert(settings).values({ id: 1, ...SETTINGS, hubs: DEFAULT_HUBS }).onConflictDoNothing();
const rows = NODES.map((n, position) => ({ ...n, position }));

// --reseed-content: replace the old starter placeholders with the Morph starter content. Refuses to touch
// anything you wrote yourself (any node whose title is not a known placeholder) unless --force is also given.
const PLACEHOLDERS = ['Origin', 'Now', 'Project Alpha', 'Project Beta', 'Frontend', 'Backend', 'Email'];
if (process.argv.includes('--reseed-content')) {
  const [{ n: custom }] = await db.select({ n: count() }).from(nodes).where(notInArray(nodes.title, PLACEHOLDERS));
  if (custom > 0 && !process.argv.includes('--force')) {
    console.log(`Refusing: ${custom} node(s) look hand-written. Re-run with --force to replace everything.`);
    process.exit(1);
  }
  await db.transaction(async (tx) => {
    await tx.delete(nodes);
    await tx.execute(sql`alter sequence nodes_id_seq restart with 1`);
    await tx.insert(nodes).values(rows);
    // keep any settings you edited: only replace the old starter wording
    const cur = await tx.query.settings.findFirst();
    const oldBlurbs = new Set(['The person behind the stars.', 'Selected projects. Click a star to read the story behind it.', 'Tools I reach for, grouped by how I use them.', "Let's build something."]);
    const hubs = withDefaults(cur?.hubs);
    for (const h of Object.keys(hubs) as (keyof typeof hubs)[]) if (oldBlurbs.has(hubs[h].blurb)) hubs[h] = DEFAULT_HUBS[h];
    const fresh = !cur?.tagline || cur.tagline === 'drag to explore · click a star';
    await tx.update(settings).set({ hubs, ...(fresh ? SETTINGS : { role: cur?.role || SETTINGS.role }) });
  });
  console.log('Content replaced with the Morph starter content.');
} else if ((await db.query.nodes.findFirst()) === undefined) {
  await db.insert(nodes).values(rows);
}
console.log('Seed done for', email);
process.exit(0);
