import Link from 'next/link';
import { cookies } from 'next/headers';
import { sql } from 'drizzle-orm';
import { db } from '../../db';
import { HUBS, nodes } from '../../db/schema';
import { withDefaults } from '../../lib/hubs';
import { logout } from '../../lib/admin-actions';
import { COOKIE, verifyToken } from '../../lib/session';
import AdminNav from './AdminNav';
import './admin.css';

const FONTS = 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Space+Grotesk:wght@400;500;700&display=swap';

// Chrome only when signed in (the login page renders inside the same themed shell, without the sidebar).
// Each page/action still calls requireAdmin().
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const fonts = <link rel="stylesheet" href={FONTS} precedence="default" />;
  if (!(await verifyToken((await cookies()).get(COOKIE)?.value))) return <div className="adm">{fonts}{children}</div>;
  const [s, rows] = await Promise.all([
    db.query.settings.findFirst(),
    db.select({ hub: nodes.hub, n: sql<number>`count(*)::int` }).from(nodes).groupBy(nodes.hub),
  ]);
  const cfg = withDefaults(s?.hubs), count = Object.fromEntries(rows.map((r) => [r.hub, r.n]));
  const initials = (s?.siteName ?? 'A').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="adm panel">
      {fonts}
      <aside>
        <Link href="/admin" className="brand"><span>{initials}</span><b>Admin</b></Link>
        <AdminNav groups={[
          { label: 'Content', items: HUBS.map((h) => ({ href: `/admin/nodes/${h}`, label: cfg[h].name, color: cfg[h].color, count: count[h] ?? 0 })) },
          { label: 'Site', items: [{ href: '/admin/settings', label: 'Settings' }, { href: '/admin/activity', label: 'Activity' }, { href: '/admin/security', label: 'Security' }] },
        ]} />
        <div className="foot">
          <Link href="/" target="_blank" className="visit">View site ↗</Link>
          <form action={logout}><button className="ghost">Sign out</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
