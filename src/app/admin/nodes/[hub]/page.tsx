import Link from 'next/link';
import { requireAdmin } from '../../../../lib/auth';
import { notFound } from 'next/navigation';
import { asc, eq } from 'drizzle-orm';
import { db } from '../../../../db';
import { HUBS, nodes, type Hub } from '../../../../db/schema';
import Upload from '../../../../components/Upload';
import LivePreview from '../../../../components/LivePreview';
import SortableNodes from './sortable-list';
import { HINTS, withDefaults } from '../../../../lib/hubs';
import { deleteNode, moveNode, saveNode } from '../../../../lib/admin-actions';

type Node = typeof nodes.$inferSelect;

function NodeForm({ hub, node, color }: { hub: Hub; node?: Node; color: string }) {
  const h = HINTS[hub], show = (f: (typeof h.fields)[number]) => h.fields.includes(f);
  return (
    <form action={saveNode} className="stack editor">
      <div className="fields stack">
      {node && <input type="hidden" name="id" value={node.id} />}
      <input type="hidden" name="hub" value={hub} />
      <label>Title<input name="title" required maxLength={120} defaultValue={node?.title} placeholder={h.title} /></label>
      {show('summary') && <label>Summary<input name="summary" maxLength={300} defaultValue={node?.summary} placeholder={h.summary} /></label>}
      {show('body') && <label>Details <small>(Markdown: **bold**, lists, [links](https://…))</small><textarea name="body" rows={10} defaultValue={node?.body} /></label>}
      {show('url') && <label>Link<input name="url" defaultValue={node?.url} placeholder={h.url} pattern="(https?://|mailto:).*" title="Must start with http://, https:// or mailto:" /></label>}
      {show('tags') && <label>Tags<input name="tags" defaultValue={node?.tags.join(', ')} placeholder={h.tags} /></label>}
      {show('image') && <label>Image<Upload name="imageUrl" defaultValue={node?.imageUrl} /></label>}
      <label className="row"><input type="checkbox" name="published" defaultChecked={node?.published ?? true} /> Published</label>
      <button>{node ? 'Save changes' : 'Add entry'}</button>
      </div>
      <LivePreview color={color} hub={hub} />
    </form>
  );
}

export default async function HubPage({ params }: { params: Promise<{ hub: string }> }) {
  await requireAdmin();
  const { hub } = await params;
  if (!HUBS.includes(hub as Hub)) notFound();
  const cfg = withDefaults((await db.query.settings.findFirst())?.hubs);
  const { color, name } = cfg[hub as Hub];
  const list = await db.select().from(nodes).where(eq(nodes.hub, hub as Hub)).orderBy(asc(nodes.position), asc(nodes.id));
  return (
    <>
      <p className="eye"><span className="dot" style={{ background: color }} />{list.length} {list.length === 1 ? 'entry' : 'entries'}</p>
      <h1>{name}</h1>
      <p className="sub">{HINTS[hub as Hub].note} {hub !== 'highlights' && <Link href={`/#${hub}`} target="_blank" className="more">See on site ↗</Link>}</p>
      <SortableNodes hub={hub}>
      {list.map((n) => (
        <details key={n.id} data-id={n.id} className="card">
          <summary><span className="grip" draggable title="Drag to reorder">⋮⋮</span> {n.title} {!n.published && <em>(draft)</em>}</summary>
          <NodeForm hub={hub as Hub} node={n} color={color} />
          <div className="row">
            {/* A hidden input per direction: the clicked button's own name/value is not sent with server actions. */}
            {(['up', 'down'] as const).map((dir) => (
              <form key={dir} action={moveNode}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="dir" value={dir} /><button className="ghost" aria-label={`Move ${dir}`}>{dir === 'up' ? '↑' : '↓'}</button></form>
            ))}
            <form action={deleteNode}><input type="hidden" name="id" value={n.id} /><button className="danger">Delete</button></form>
          </div>
        </details>
      ))}
      </SortableNodes>
      <details className="card" open={list.length === 0}><summary>＋ New entry</summary><NodeForm hub={hub as Hub} color={color} /></details>
    </>
  );
}
