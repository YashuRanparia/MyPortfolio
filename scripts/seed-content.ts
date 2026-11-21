// Seeds the starter content. Kept apart from seed.mts (which also creates the admin and calls process.exit) so tests can run it.
import { count, notInArray, sql } from 'drizzle-orm';
import { db } from '../src/db';
import { nodes, settings } from '../src/db/schema';
import { DEFAULT_HUBS, withDefaults } from '../src/lib/hubs';
import { NODES, SETTINGS } from './portfolio-content';

// Titles and wording of the first starter content; --reseed-content only replaces a DB that still holds just these.
const PLACEHOLDERS = ['Origin', 'Now', 'Project Alpha', 'Project Beta', 'Frontend', 'Backend', 'Email'];
const OLD_BLURBS = new Set(['The person behind the stars.', 'Selected projects. Click a star to read the story behind it.', 'Tools I reach for, grouped by how I use them.', "Let's build something.",
  // previous Morph starter wording
  'Most of great software is *invisible*.', "Where I've been *trusted* with real systems.", 'Always *learning*.', "Have an idea? *Let's build it.*"]);
const OLD_TAGLINES = new Set(['drag to explore · click a star', 'I build the invisible parts of apps — the *secure*, *smart* and *reliable* parts — so everything you see just works.']);

export type SeedResult = { status: 'seeded' | 'kept' | 'reseeded' | 'refused'; custom?: number };

export async function seedContent({ reseed = false, force = false } = {}): Promise<SeedResult> {
  await db.insert(settings).values({ id: 1, ...SETTINGS, hubs: DEFAULT_HUBS }).onConflictDoNothing();
  const rows = NODES.map((n, position) => ({ ...n, position }));

  if (!reseed) {
    if (await db.query.nodes.findFirst()) return { status: 'kept' };
    await db.insert(nodes).values(rows);
    return { status: 'seeded' };
  }

  const [{ n: custom }] = await db.select({ n: count() }).from(nodes).where(notInArray(nodes.title, PLACEHOLDERS));
  if (custom > 0 && !force) return { status: 'refused', custom };
  await db.transaction(async (tx) => {
    await tx.delete(nodes);
    await tx.execute(sql`alter sequence nodes_id_seq restart with 1`);
    await tx.insert(nodes).values(rows);
    // keep any settings you edited: only replace the old starter wording
    const cur = await tx.query.settings.findFirst();
    const hubs = withDefaults(cur?.hubs);
    for (const h of Object.keys(hubs) as (keyof typeof hubs)[]) if (OLD_BLURBS.has(hubs[h].blurb)) hubs[h] = DEFAULT_HUBS[h];
    const fresh = !cur?.tagline || OLD_TAGLINES.has(cur.tagline);
    await tx.update(settings).set({ hubs, ...(fresh ? SETTINGS : { role: cur?.role || SETTINGS.role }) });
  });
  return { status: 'reseeded' };
}
