'use client';
import { Children, useRef } from 'react';
import Sortable from '../../../../components/Sortable';
import { reorderNodes } from '../../../../lib/admin-actions';

// Past a handful of entries a filter box appears; it just hides non-matching cards (clear it to drag-reorder).
export default function SortableNodes({ hub, children }: { hub: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const filter = (q: string) => box.current!.querySelectorAll<HTMLElement>('[data-id]').forEach((el) => { el.hidden = !!q && !(el.textContent ?? '').toLowerCase().includes(q.toLowerCase()); });
  return (
    <div ref={box}>
      {Children.count(children) > 6 && (
        <input type="search" className="filter" placeholder="Filter entries…" aria-label="Filter entries" onChange={(e) => filter(e.target.value.trim())} />
      )}
      <Sortable onReorder={(ids) => reorderNodes(hub, ids)}>{children}</Sortable>
    </div>
  );
}
