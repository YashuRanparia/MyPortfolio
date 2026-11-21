'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavGroup = { label: string; items: { href: string; label: string; color?: string; count?: number }[] };

// Sidebar links; the current page is marked so you always know where you are.
export default function AdminNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin">
      {groups.map((g) => (
        <div key={g.label} className="grp">
          <p>{g.label}</p>
          {g.items.map((i) => (
            <Link key={i.href} href={i.href} aria-current={path === i.href ? 'page' : undefined}>
              {i.color && <i style={{ background: i.color }} />}{i.label}{i.count !== undefined && <small>{i.count}</small>}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
