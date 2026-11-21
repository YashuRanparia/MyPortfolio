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
const ext = (u: string) => (u.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {});

// "a *b* c" -> a <i>b</i> c : the italic accent used in headings and the tagline.
function Em({ t }: { t: string }) {
  return <>{t.split(/\*([^*]+)\*/).map((p, i) => (i % 2 ? <i key={i}>{p}</i> : p))}</>;
}

function Chips({ tags }: { tags: string[] }) {
  return tags.length ? <p className="mp-chips">{tags.map((t) => <span key={t}>{t}</span>)}</p> : null;
}

function Link({ n, label }: { n: NodeData; label: string }) {
  const href = safe(n.url);
  return href ? <a className="mp-btn" href={href} {...ext(href)}>{label} ↗</a> : null;
}

// Experience row. Summary reads "Company · Dates"; the details are Markdown (### project, > gist, bullets, `tags`).
function Row({ n, i, open, toggle }: { n: NodeData; i: number; open: boolean; toggle: () => void }) {
  const [org, ...rest] = n.summary.split(' · '), date = rest.join(' · ');
  return (
    <article id={`n${n.id}`} className={`mp-row${open ? ' open' : ''}`}>
      <button className="mp-row-h" aria-expanded={open} aria-controls={`b${n.id}`} onClick={toggle}>
        <span className="mp-n">{String(i + 1).padStart(2, '0')}</span>
        <span className="mp-t"><b>{n.title}</b>{org && <em>{org}</em>}</span>
        <span className="mp-d">{date}</span>
        <i className="mp-plus" />
      </button>
      {/* always in the DOM (crawlers, find-in-page); inert while collapsed so keyboard focus skips it */}
      <div className="mp-row-b" id={`b${n.id}`} inert={!open}><div>
        {n.imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img className="mp-img" src={n.imageUrl} alt="" />}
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

  useEffect(() => startFx(cv.current!, root.current!, { word, cap: cap.current, prog: prog.current, cur: cur.current }), [word]);

  // the AI guide cites a node: open it and scroll there
  const goto = (id: number) => { setOpen((s) => new Set(s).add(id)); setTimeout(() => document.getElementById(`n${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); };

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
              {h.nodes.map((n, i) => <Row key={n.id} n={n} i={i} open={openIds.has(n.id)} toggle={() => toggle(n.id)} />)}
            </section>
          );

          if (h.id === 'projects') return (
            <section key={h.id} {...attrs}>
              {eye}{head}
              <div className="mp-duo">
                {h.nodes.map((n) => (
                  <article key={n.id} id={`n${n.id}`} className="mp-glass mp-proj" data-rv>
                    <h3>{n.title}</h3>
                    {n.summary && <p className="mp-gist">{n.summary}</p>}
                    {n.imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img className="mp-img" src={n.imageUrl} alt="" />}
                    {n.body && <Md>{n.body}</Md>}
                    <Chips tags={n.tags} />
                    <Link n={n} label="Open" />
                  </article>
                ))}
              </div>
            </section>
          );

          if (h.id === 'skills') {
            const tags = [...new Set(h.nodes.flatMap((n) => n.tags))], words = tags.length ? tags : h.nodes.map((n) => n.title);
            const half = Math.ceil(words.length / 2), rows = [words.slice(0, half), words.slice(half).length ? words.slice(half) : words.slice(0, half)];
            return (
              <section key={h.id} {...attrs}>
                {eye}{head}
                <div className="mp-marq" aria-hidden>
                  {rows.map((r, k) => <div key={k} className={k ? 'rev' : ''}>{[...r, ...r, ...r].map((w, j) => <span key={j}>{w}</span>)}</div>)}
                </div>
                <div className="mp-grid">
                  {h.nodes.map((n) => (
                    <div key={n.id} id={`n${n.id}`} className="mp-glass" data-rv>
                      <h4>{n.title}</h4>
                      {n.summary && <p>{n.summary}</p>}
                      <Chips tags={n.tags} />
                    </div>
                  ))}
                </div>
              </section>
            );
          }

          if (h.id === 'education') return (
            <section key={h.id} {...attrs} className={cls}>
              {eye}{head}
              <div className="mp-tiles">
                {h.nodes.map((n) => (
                  <div key={n.id} id={`n${n.id}`} className="mp-glass" data-rv>
                    <b>{n.title}</b>
                    {n.summary && <h4>{n.summary}</h4>}
                    {n.body && <Md>{n.body}</Md>}
                  </div>
                ))}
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
                  {figures.map((n) => <li key={n.id} data-rv><b data-count>{n.title}</b><span>{n.summary}</span></li>)}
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
