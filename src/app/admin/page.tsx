import { requireAdmin } from '../../lib/auth';
import Link from 'next/link';
import { desc, sql } from 'drizzle-orm';
import { db } from '../../db';
import { auditLog, HUBS, nodes } from '../../db/schema';
import { HINTS, withDefaults } from '../../lib/hubs';

export default async function Dashboard() {
  await requireAdmin();
  const [rows, s, recent] = await Promise.all([
    db.select({ hub: nodes.hub, n: sql<number>`count(*)::int`, drafts: sql<number>`count(*) filter (where not ${nodes.published})::int` }).from(nodes).groupBy(nodes.hub),
    db.query.settings.findFirst(),
    db.select().from(auditLog).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(5),
  ]);
  const count = Object.fromEntries(rows.map((r) => [r.hub, r])), cfg = withDefaults(s?.hubs);
  return (
    <>
      <p className="eye">Overview</p>
      <h1>Welcome back{s?.siteName ? `, ${s.siteName.split(/\s+/)[0]}` : ''}.</h1>
      <p className="sub">Pick a section to edit. Changes appear on the live site within about 30 seconds.</p>
      <div className="grid">
        {HUBS.map((h) => {
          const r = count[h];
          return (
            <Link key={h} href={`/admin/nodes/${h}`} className="card hubcard" style={{ ['--col' as string]: cfg[h].color }}>
              <h2>{cfg[h].name}</h2>
              <p className="big">{r?.n ?? 0}</p>
              <p className="dim">{(r?.n ?? 0) === 1 ? 'entry' : 'entries'}{r?.drafts ? ` · ${r.drafts} draft` : ''}</p>
              <p className="note">{HINTS[h].note}</p>
            </Link>
          );
        })}
      </div>
      <section className="card">
        <h2>Recent activity</h2>
        {recent.length === 0 ? <p className="dim">Nothing yet.</p> : (
          <table className="log"><tbody>{recent.map((r) => (
            <tr key={r.id}><td>{r.at.toISOString().replace('T', ' ').slice(0, 16)}</td><td><code>{r.action}</code></td><td>{r.detail}</td></tr>
          ))}</tbody></table>
        )}
        <p><Link href="/admin/activity" className="more">All activity →</Link></p>
      </section>
    </>
  );
}
