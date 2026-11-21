'use client';
import { useEffect, useRef, useState } from 'react';
import Chat from './Chat';
import Md from './Md';
import type { HubData, NodeData } from './Constellation';
import { hueOf, startFx } from './morph-fx';
import './morph.css';

// Particle shape per section; sections are in the order the hubs arrive. 'highlights' has no section: its figures sit under About.
const SHAPE: Record<string, string> = { about: 'sphere', work: 'shield', projects: 'knot', skills: 'galaxy', education: 'helix', contact: 'hello' };
const SIDE = new Set(['about', 'work', 'education']); // text on the left, particles on the right

// Admin-entered links: only http(s), mailto and tel ever reach an href.
const safe = (u: string) => (/^(https?:|mailto:|tel:)/i.test(u) ? u : undefined);
// Images must be https (the admin enforces it on save; this guards rows written any other way).
const safeImg = (u: string) => /^https:\/\//i.test(u);
const ext = (u: string) => (u.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {});

// "a *b* c" -> a <i>b</i> c : the italic accent used in headings and the tagline.
function Em({ t }: { t: string }) {
  return <>{t.split(/\*([^*]+)\*/).map((p, i) => (i % 2 ? <i key={i}>{p}</i> : p))}</>;
}

// How many items each list shows before a "show more" button; everything stays in the page for search engines and find-in-page.
const LIMIT = { work: 4, projects: 4, skills: 6, education: 4, chips: 8, figures: 6, marquee: 16 };

// Tags: the first few, then "+N" to reveal the rest, so one long tag list can't blow up a card.
function Chips({ tags, limit = LIMIT.chips }: { tags: string[]; limit?: number }) {
  const [all, setAll] = useState(false);
  if (!tags.length) return null;
  const extra = tags.length - limit;
  return (
    <p className="mp-chips">
      {tags.map((t, i) => <span key={t} hidden={!all && i >= limit}>{t}</span>)}
      {extra > 0 && <button className="mp-chip-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'less' : `+${extra}`}</button>}
    </p>
  );
}

// Renders items, hides those past `limit` (still in the DOM), and adds one Show more / Show less button.
function Fold<T>({ items, limit, noun, children }: { items: T[]; limit: number; noun: string; children: (item: T, i: number, hide: boolean) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  const extra = items.length - limit;
  return (
    <>
      {items.map((it, i) => children(it, i, !all && i >= limit))}
      {extra > 0 && <button className="mp-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show ${extra} more ${noun}${extra > 1 ? 's' : ''}`}</button>}
    </>
  );
}

function Link({ n, label }: { n: NodeData; label: string }) {
  const href = safe(n.url);
  return href ? <a className="mp-btn" href={href} {...ext(href)}>{label} ↗</a> : null;
}

// Experience row. Summary reads "Company · Dates"; the details are Markdown (### project, > gist, bullets, `tags`).
function Row({ n, i, open, hide, toggle }: { n: NodeData; i: number; open: boolean; hide: boolean; toggle: () => void }) {
  const [org, ...rest] = n.summary.split(' · '), date = rest.join(' · ');
  return (
    <article id={`n${n.id}`} className={`mp-row${open ? ' open' : ''}`} hidden={hide}>
      <button className="mp-row-h" aria-expanded={open} aria-controls={`b${n.id}`} onClick={toggle}>
        <span className="mp-n">{String(i + 1).padStart(2, '0')}</span>
        <span className="mp-t"><b>{n.title}</b>{org && <em>{org}</em>}</span>
        <span className="mp-d">{date}</span>
        <i className="mp-plus" />
      </button>
      {/* always in the DOM (crawlers, find-in-page); inert while collapsed so keyboard focus skips it */}
      <div className="mp-row-b" id={`b${n.id}`} inert={!open}><div>
        {safeImg(n.imageUrl) && /* eslint-disable-next-line @next/next/no-img-element */ <img className="mp-img" src={n.imageUrl} alt="" />}
        {n.body && <Md>{n.body}</Md>}
        <Chips tags={n.tags} />
        <Link n={n} label="Open" />
      </div></div>
    </article>
  );
}

export default function Morph({ hubs, siteName, tagline, role, resumeUrl, chatEnabled }: { hubs: HubData[]; siteName: string; tagline: string; role: string; resumeUrl: string; chatEnabled: boolean }) {
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const cap = useRef<HTMLParagraphElement>(null), prog = useRef<HTMLElement>(null), cur = useRef<HTMLDivElement>(null);
  const firstWork = hubs.find((h) => h.id === 'work')?.nodes[0]?.id;
  const [openIds, setOpen] = useState<Set<number>>(new Set(firstWork === undefined ? [] : [firstWork]));
  const toggle = (id: number) => setOpen((s) => { const t = new Set(s); if (!t.delete(id)) t.add(id); return t; });
  const initials = siteName.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const word = (siteName.split(/\s+/)[0] || siteName).toUpperCase().slice(0, 10);
  const figures = hubs.find((h) => h.id === 'highlights')?.nodes ?? [];
  const sections = hubs.filter((h) => h.id !== 'highlights');
  const [tag, setTag] = useState('');

  useEffect(() => startFx(cv.current!, root.current!, { word, cap: cap.current, prog: prog.current, cur: cur.current }), [word]);

  // the AI guide cites a node: open it and scroll there
  const goto = (id: number) => {
    setOpen((s) => new Set(s).add(id));
    const el = () => document.getElementById(`n${id}`);
    if (!el() || el()!.hidden) { // filtered out (not rendered) or folded (hidden): clear the filter, then expand the list
      setTag('');
      setTimeout(() => el()?.closest('section')?.querySelector<HTMLButtonElement>('.mp-more[aria-expanded=false]')?.click(), 60);
    }
    setTimeout(() => el()?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
  };

  return (
    <div className="mp" ref={root}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Space+Grotesk:wght@400;500;700&display=swap" precedence="default" />
      <canvas ref={cv} aria-hidden />
      <div className="mp-prog"><i ref={prog as React.RefObject<HTMLElement>} /></div>
      <div className="mp-cur" ref={cur} aria-hidden />

      <header className="mp-bar">
        <a className="mp-mono" href="#top" aria-label="Top">{initials}</a>
        <p className="mp-cap" ref={cap} aria-hidden>Hello, world.</p>
        {resumeUrl ? <a className="mp-pill" href={resumeUrl} target="_blank" rel="noopener noreferrer">Résumé ↗</a> : <a className="mp-pill" href="#contact">Say hello</a>}
      </header>

      <main>
        <section id="top" className="mp-hero" data-shape="name" data-hue="30" data-cap="Hello, world.">
          <h1 className="sr-only">{siteName}</h1>
          <p className="mp-role">{role || siteName}</p>
          {tagline && <p className="mp-heroline"><Em t={tagline} /></p>}
          <p className="mp-scroll">Move your mouse through the particles · scroll to continue ↓</p>
        </section>

        {sections.map((h, hi) => {
          const eye = <p className="mp-eye" data-rv>{String(hi + 1).padStart(2, '0')} — {h.name}</p>;
          const head = <h2 data-rv><Em t={h.blurb} /></h2>;
          const attrs = { id: h.id, 'data-shape': SHAPE[h.id] ?? 'sphere', 'data-hue': hueOf(h.color), 'data-cap': h.name };
          const cls = SIDE.has(h.id) ? 'mp-side' : '';

          if (h.id === 'work') return (
            <section key={h.id} {...attrs} className={cls}>
              {eye}{head}
              <div className="mp-rows">
                <Fold items={h.nodes} limit={LIMIT.work} noun="role">{(n, i, hide) => <Row key={n.id} n={n} i={i} open={openIds.has(n.id)} hide={hide} toggle={() => toggle(n.id)} />}</Fold>
              </div>
            </section>
          );

          if (h.id === 'projects') {
            // With many projects, offer filter pills for the most-used tags.
            const freq = new Map<string, number>();
            for (const n of h.nodes) for (const t of n.tags) freq.set(t, (freq.get(t) ?? 0) + 1);
            const top = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
            const list = tag ? h.nodes.filter((n) => n.tags.includes(tag)) : h.nodes;
            return (
              <section key={h.id} {...attrs}>
                {eye}{head}
                {h.nodes.length > LIMIT.projects && top.length > 1 && (
                  <div className="mp-filter" role="group" aria-label="Filter projects by technology">
                    <button data-all aria-pressed={!tag} onClick={() => setTag('')}>All</button>
                    {top.map((t) => <button key={t} aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
                  </div>
                )}
                <div className="mp-duo">
                  <Fold items={list} limit={LIMIT.projects} noun="project">{(n, _i, hide) => (
                    <article key={n.id} id={`n${n.id}`} className="mp-glass mp-proj" hidden={hide} data-rv>
                      <h3>{n.title}</h3>
                      {n.summary && <p className="mp-gist">{n.summary}</p>}
                      {safeImg(n.imageUrl) && /* eslint-disable-next-line @next/next/no-img-element */ <img className="mp-img" src={n.imageUrl} alt="" loading="lazy" />}
                      {n.body && <Md>{n.body}</Md>}
                      <Chips tags={n.tags} />
                      <Link n={n} label="Open" />
                    </article>
                  )}</Fold>
                </div>
              </section>
            );
          }

          if (h.id === 'skills') {
            const freq = new Map<string, number>();
            for (const n of h.nodes) for (const t of n.tags) freq.set(t, (freq.get(t) ?? 0) + 1);
            const tags = [...freq.keys()].sort((a, b) => freq.get(b)! - freq.get(a)!).slice(0, LIMIT.marquee); // most-used first (stable for ties), capped so the banner stays readable
            const words = tags.length ? tags : h.nodes.map((n) => n.title).slice(0, LIMIT.marquee);
            const half = Math.ceil(words.length / 2), rows = [words.slice(0, half), words.slice(half).length ? words.slice(half) : words.slice(0, half)];
            return (
              <section key={h.id} {...attrs}>
                {eye}{head}
                <div className="mp-marq" aria-hidden>
                  {rows.map((r, k) => <div key={k} className={k ? 'rev' : ''} style={{ animationDuration: `${Math.max(30, r.length * 6)}s` }}>{[...r, ...r, ...r].map((w, j) => <span key={j}>{w}</span>)}</div>)}
                </div>
                <div className="mp-grid">
                  <Fold items={h.nodes} limit={LIMIT.skills} noun="skill group">{(n, _i, hide) => (
                    <div key={n.id} id={`n${n.id}`} className="mp-glass" hidden={hide} data-rv>
                      <h4>{n.title}</h4>
                      {n.summary && <p>{n.summary}</p>}
                      <Chips tags={n.tags} />
                    </div>
                  )}</Fold>
                </div>
              </section>
            );
          }

          if (h.id === 'education') return (
            <section key={h.id} {...attrs} className={cls}>
              {eye}{head}
              <div className="mp-tiles">
                <Fold items={h.nodes} limit={LIMIT.education} noun="item">{(n, _i, hide) => (
                  <div key={n.id} id={`n${n.id}`} className="mp-glass" hidden={hide} data-rv>
                    <b>{n.title}</b>
                    {n.summary && <h4>{n.summary}</h4>}
                    {n.body && <Md>{n.body}</Md>}
                  </div>
                )}</Fold>
              </div>
            </section>
          );

          if (h.id === 'contact') {
            const main = h.nodes.find((n) => n.url.startsWith('mailto:')) ?? h.nodes[0];
            const rest = h.nodes.filter((n) => n !== main);
            return (
              <section key={h.id} {...attrs} className="mp-contact">
                {eye}{head}
                {main && <a id={`n${main.id}`} className="mp-mail" href={safe(main.url)}>{main.summary || main.title}</a>}
                <p className="mp-links">{rest.map((n) => <Link key={n.id} n={n} label={n.title} />)}</p>
              </section>
            );
          }

          // about (and any future hub): lead line + text beside the globe, then the animated figures
          return (
            <section key={h.id} {...attrs} className={cls}>
              {eye}{head}
              {h.nodes.map((n) => (
                <div key={n.id} id={`n${n.id}`} className="mp-about" data-rv>
                  {n.summary && <p className="mp-big">{n.summary}</p>}
                  {n.body && <Md>{n.body}</Md>}
                  <Chips tags={n.tags} />
                  <Link n={n} label="Open" />
                </div>
              ))}
              {h.id === 'about' && figures.length > 0 && (
                <ul className="mp-nums">
                  {figures.slice(0, LIMIT.figures).map((n) => <li key={n.id} data-rv><b data-count>{n.title}</b><span>{n.summary}</span></li>)}
                </ul>
              )}
            </section>
          );
        })}
      </main>

      <footer className="mp-foot">© {siteName} · Every dot on this page is moving for a reason.</footer>
      {chatEnabled && <Chat onNode={goto} />}
    </div>
  );
}
