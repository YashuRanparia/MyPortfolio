// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Morph from '../src/components/Morph';
import { DEFAULT_HUBS } from '../src/lib/hubs';

// The particle canvas needs a real browser; here it must degrade to a plain, fully working page.
vi.mock('../src/components/Chat', () => ({ default: ({ onNode }: { onNode: (id: number) => void }) => <button onClick={() => onNode(7)}>cite-7</button> }));
beforeEach(() => { HTMLCanvasElement.prototype.getContext = (() => null) as never; Element.prototype.scrollIntoView = vi.fn(); });
afterEach(cleanup);

type Id = 'about' | 'highlights' | 'work' | 'projects' | 'skills' | 'education' | 'contact';
const node = (id: number, o: Partial<{ title: string; summary: string; body: string; url: string; imageUrl: string; tags: string[] }> = {}) =>
  ({ id, title: `T${id}`, summary: '', body: '', url: '', imageUrl: '', tags: [], ...o });
const hub = (id: Id, nodes: ReturnType<typeof node>[]) => ({ id, ...DEFAULT_HUBS[id], x: 0, y: 0, nodes });
const many = (n: number, o: Parameters<typeof node>[1] = {}) => Array.from({ length: n }, (_, i) => node(i + 1, { title: `Item ${i + 1}`, ...o }));
const show = (hubs: ReturnType<typeof hub>[], extra: Partial<Parameters<typeof Morph>[0]> = {}) =>
  render(<Morph hubs={hubs} siteName="Yashu Ranparia" tagline="" role="" resumeUrl="" chatEnabled={false} {...extra} />);
const hiddenIn = (el: ParentNode) => [...el.querySelectorAll('[hidden]')];

describe('experience rows', () => {
  const rows = () => [...document.querySelectorAll<HTMLButtonElement>('.mp-row-h')];
  it('opens the first row and toggles rows independently', () => {
    show([hub('work', many(3, { body: 'body' }))]);
    expect(rows().map((b) => b.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false']);
    fireEvent.click(rows()[1]);
    expect(rows().map((b) => b.getAttribute('aria-expanded'))).toEqual(['true', 'true', 'false']);
    fireEvent.click(rows()[0]);
    expect(rows().map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false']);
  });
  it('keeps collapsed bodies out of the tab order (inert) but in the DOM', () => {
    show([hub('work', many(2, { body: 'secret text', url: 'https://x.dev' }))]);
    const bodies = [...document.querySelectorAll<HTMLElement>('.mp-row-b')];
    expect(bodies.map((b) => b.hasAttribute('inert'))).toEqual([false, true]); // jsdom has no .inert property: check the attribute
    expect(screen.getAllByText('secret text')).toHaveLength(2);
    fireEvent.click(rows()[1]);
    expect(bodies[1].hasAttribute('inert')).toBe(false);
  });
  it('splits "Company · Dates" into the company line and the date', () => {
    show([hub('work', [node(1, { title: 'Dev', summary: 'Acme Corp · Jan 2025 → now' }), node(2, { title: 'Intern', summary: 'No date here' }), node(3, { title: 'A', summary: 'X · Y · Z' })])]);
    const [a, b, c] = [...document.querySelectorAll('.mp-row')];
    expect(a.querySelector('em')!.textContent).toBe('Acme Corp');
    expect(a.querySelector('.mp-d')!.textContent).toBe('Jan 2025 → now');
    expect(b.querySelector('em')!.textContent).toBe('No date here');
    expect(b.querySelector('.mp-d')!.textContent).toBe('');
    expect(c.querySelector('.mp-d')!.textContent).toBe('Y · Z'); // only the first separator splits
  });
  it('numbers rows 01, 02, … and survives an empty body', () => {
    show([hub('work', many(2))]);
    expect([...document.querySelectorAll('.mp-n')].map((e) => e.textContent)).toEqual(['01', '02']);
  });
});

describe('"Show more" folding', () => {
  const roleRows = () => [...document.querySelectorAll('.mp-row')];
  it('hides rows past the limit and toggles them with one button', () => {
    show([hub('work', many(7))]);
    expect(hiddenIn(document.body)).toHaveLength(3);
    const btn = screen.getByRole('button', { name: 'Show 3 more roles' });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn);
    expect(hiddenIn(document.body)).toHaveLength(0);
    expect(roleRows()).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(hiddenIn(document.body)).toHaveLength(3);
  });
  it('uses the singular for exactly one hidden item', () => {
    show([hub('work', many(5))]);
    expect(screen.getByRole('button', { name: 'Show 1 more role' })).toBeTruthy();
  });
  it('shows no button when the list is exactly at the limit', () => {
    show([hub('work', many(4)), hub('projects', many(4)), hub('skills', many(6)), hub('education', many(4))]);
    expect(document.querySelector('.mp-more')).toBeNull();
  });
  it('folds each list independently', () => {
    show([hub('work', many(6)), hub('projects', many(6))]);
    fireEvent.click(screen.getByRole('button', { name: 'Show 2 more roles' }));
    expect(hiddenIn(document.getElementById('work')!)).toHaveLength(0);
    expect(hiddenIn(document.getElementById('projects')!)).toHaveLength(2);
  });
  it('handles very long lists without dropping items from the page', () => {
    show([hub('projects', many(200))]);
    expect(document.querySelectorAll('.mp-proj')).toHaveLength(200);
    expect(hiddenIn(document.getElementById('projects')!)).toHaveLength(196);
    expect(screen.getByRole('button', { name: 'Show 196 more projects' })).toBeTruthy();
  });
});

describe('tag chips', () => {
  const tags = Array.from({ length: 12 }, (_, i) => `tag${i}`);
  it('shows 8 tags then a +N toggle that reveals and re-hides the rest', () => {
    show([hub('projects', [node(1, { tags })])]);
    const chips = () => [...document.querySelectorAll<HTMLElement>('.mp-chips span')];
    expect(chips().filter((c) => c.hidden)).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: '+4' }));
    expect(chips().filter((c) => c.hidden)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'less' }));
    expect(chips().filter((c) => c.hidden)).toHaveLength(4);
  });
  it('shows no toggle at exactly 8 tags and nothing at all for none', () => {
    show([hub('projects', [node(1, { tags: tags.slice(0, 8) }), node(2)])]);
    expect(document.querySelector('.mp-chip-more')).toBeNull();
    expect(document.querySelectorAll('.mp-chips')).toHaveLength(1);
  });
  it('keeps each card\'s toggle separate', () => {
    show([hub('projects', [node(1, { tags }), node(2, { tags })])]);
    fireEvent.click(screen.getAllByRole('button', { name: '+4' })[0]);
    expect(screen.getAllByRole('button', { name: '+4' })).toHaveLength(1);
  });
});

describe('project filter', () => {
  const projects = () => ({ h: hub('projects', [
    ...many(4).map((n, i) => ({ ...n, id: i + 1, tags: ['Python', `p${i}`] })),
    ...many(3).map((n, i) => ({ ...n, id: 10 + i, title: `Go ${i}`, tags: ['Go'] })),
  ]) });
  const titles = () => [...document.querySelectorAll('.mp-proj:not([hidden]) h3')].map((e) => e.textContent);
  const pill = (name: string) => within(document.querySelector('.mp-filter') as HTMLElement).getByRole('button', { name });

  it('appears only above the fold limit, with All selected first', () => {
    show([projects().h]);
    expect(pill('All').getAttribute('aria-pressed')).toBe('true');
    cleanup(); show([hub('projects', many(4, { tags: ['a', 'b'] }))]);
    expect(document.querySelector('.mp-filter')).toBeNull();
  });
  it('is skipped when there is only one distinct tag (nothing to filter by)', () => {
    show([hub('projects', many(6, { tags: ['Same'] }))]);
    expect(document.querySelector('.mp-filter')).toBeNull();
  });
  it('filters by tag, marks the active pill, and All restores everything', () => {
    show([projects().h]);
    fireEvent.click(pill('Go'));
    expect(titles()).toEqual(['Go 0', 'Go 1', 'Go 2']);
    expect(pill('Go').getAttribute('aria-pressed')).toBe('true');
    expect(pill('All').getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('.mp-more')).toBeNull(); // 3 matches fit: no fold button
    fireEvent.click(pill('All'));
    expect(titles()).toHaveLength(4);
  });
  it('folds the filtered result too', () => {
    show([hub('projects', many(9, { tags: ['A', 'B'] }).map((n, i) => ({ ...n, tags: i < 6 ? ['A'] : ['B'] })))]);
    fireEvent.click(pill('A'));
    expect(screen.getByRole('button', { name: 'Show 2 more projects' })).toBeTruthy();
  });
  it('lists at most 8 pills, the most-used tags first', () => {
    const nodes = many(10).map((n, i) => ({ ...n, tags: [`t${i % 10}`, 'common'] }));
    show([hub('projects', nodes)]);
    const pills = [...document.querySelector('.mp-filter')!.querySelectorAll('button')].map((b) => b.textContent);
    expect(pills).toHaveLength(9); // All + 8
    expect(pills[1]).toBe('common');
  });
});

describe('AI guide citations', () => {
  it('expands a folded row and opens it', async () => {
    show([hub('work', many(8, { body: 'b' }).map((n, i) => ({ ...n, id: i + 1 })))], { chatEnabled: true });
    expect(document.getElementById('n7')!.hidden).toBe(true);
    fireEvent.click(screen.getByText('cite-7'));
    await waitFor(() => expect(document.getElementById('n7')!.hidden).toBe(false));
    expect(document.getElementById('n7')!.classList.contains('open')).toBe(true);
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });
  it('clears an active project filter that hides the cited project', async () => {
    const nodes = many(8).map((n, i) => ({ ...n, id: i + 1, tags: i === 6 ? ['Rare'] : ['Common', 'x'] }));
    show([hub('projects', nodes)], { chatEnabled: true });
    fireEvent.click(within(document.querySelector('.mp-filter') as HTMLElement).getByRole('button', { name: 'Common' }));
    expect(document.getElementById('n7')).toBeNull(); // filtered out, not even rendered
    fireEvent.click(screen.getByText('cite-7'));
    await waitFor(() => expect(document.getElementById('n7')).not.toBeNull());
    await waitFor(() => expect(document.getElementById('n7')!.hidden).toBe(false)); // and unfolded
  });
  it('does nothing harmful when the cited node does not exist', async () => {
    show([hub('work', many(2))], { chatEnabled: true });
    fireEvent.click(screen.getByText('cite-7'));
    await new Promise((r) => setTimeout(r, 300));
    expect(document.querySelectorAll('.mp-row')).toHaveLength(2);
  });
});

describe('content edge cases', () => {
  it('renders just the hero when there are no sections at all', () => {
    show([]);
    expect(document.querySelectorAll('section')).toHaveLength(1);
    expect(screen.getByText('Say hello')).toBeTruthy();
  });
  it('falls back to the name when there is no role line, and skips an empty tagline', () => {
    show([]);
    expect(document.querySelector('.mp-role')!.textContent).toBe('Yashu Ranparia');
    expect(document.querySelector('.mp-heroline')).toBeNull();
  });
  it('renders *word* as an italic accent and leaves a lone asterisk alone', () => {
    show([], { tagline: 'Build *secure* things' });
    expect(document.querySelector('.mp-heroline i')!.textContent).toBe('secure');
    cleanup(); show([], { tagline: 'Rating: 5* only' });
    expect(document.querySelector('.mp-heroline')!.textContent).toBe('Rating: 5* only');
    expect(document.querySelector('.mp-heroline i')).toBeNull();
  });
  it('escapes HTML in titles, summaries and bodies', () => {
    show([hub('projects', [node(1, { title: '<img src=x onerror=alert(1)>', summary: '<script>alert(2)</script>', body: '<script>alert(3)</script> **ok**' })])]);
    expect(document.querySelector('img[onerror]')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('.mp-proj h3')!.textContent).toBe('<img src=x onerror=alert(1)>');
  });
  it('never renders unsafe link schemes', () => {
    const bad = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', '//evil.test', '/relative', ''];
    show([hub('projects', bad.map((url, i) => node(i + 1, { url }))), hub('contact', bad.map((url, i) => node(i + 20, { url, title: `C${i}` })))]);
    expect([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => h && !h.startsWith('#'))).toEqual([]);
  });
  it('allows http, https, mailto and tel links, opening web links in a new tab safely', () => {
    show([hub('projects', [node(1, { url: 'https://a.dev' }), node(2, { url: 'http://b.dev' })]), hub('contact', [node(3, { url: 'mailto:a@b.co', summary: 'a@b.co' }), node(4, { url: 'tel:+911234', title: 'Call' })])]);
    const a = (h: string) => document.querySelector<HTMLAnchorElement>(`a[href="${h}"]`)!;
    expect(a('https://a.dev').rel).toBe('noopener noreferrer');
    expect(a('https://a.dev').target).toBe('_blank');
    expect(a('http://b.dev').target).toBe('_blank');
    expect(a('mailto:a@b.co').target).toBe('');
    expect(a('tel:+911234').target).toBe('');
  });
  it('only renders https images', () => {
    show([hub('projects', [node(1, { imageUrl: 'http://insecure/a.png' }), node(2, { imageUrl: 'javascript:alert(1)' }), node(3, { imageUrl: 'https://ok/a.png' })])]);
    expect([...document.querySelectorAll('.mp-proj img')].map((i) => i.getAttribute('src'))).toEqual(['https://ok/a.png']);
  });
  it('contact: features the mailto entry, else the first, and copes with none', () => {
    show([hub('contact', [node(1, { title: 'GH', summary: 'gh', url: 'https://gh.dev' }), node(2, { summary: 'me@x.dev', url: 'mailto:me@x.dev' })])]);
    expect(document.querySelector('.mp-mail')!.getAttribute('href')).toBe('mailto:me@x.dev');
    cleanup(); show([hub('contact', [node(1, { title: 'GH', summary: 'gh', url: 'https://gh.dev' })])]);
    expect(document.querySelector('.mp-mail')!.textContent).toBe('gh');
    cleanup(); show([hub('contact', [])]);
    expect(document.querySelector('.mp-mail')).toBeNull();
    expect(document.getElementById('contact')).not.toBeNull();
  });
  it('contact: a featured entry without a usable link still renders as text', () => {
    show([hub('contact', [node(1, { summary: 'hello@x.dev', url: '' })])]);
    expect(document.querySelector('.mp-mail')!.textContent).toBe('hello@x.dev');
    expect(document.querySelector('.mp-mail')!.hasAttribute('href')).toBe(false);
  });
  it('about: renders lead + body, and the highlight figures only inside About', () => {
    show([hub('about', [node(1, { summary: 'Lead line', body: 'Body **bold**' })]), hub('highlights', many(3).map((n, i) => ({ ...n, title: `${i}0+` })))]);
    expect(screen.getByText('Lead line').className).toBe('mp-big');
    expect(document.querySelector('.mp-about strong')!.textContent).toBe('bold');
    expect(document.querySelectorAll('#about [data-count]')).toHaveLength(3);
    expect(document.getElementById('highlights')).toBeNull();
  });
  it('about without figures renders no empty figure list', () => {
    show([hub('about', [node(1)]), hub('highlights', [])]);
    expect(document.querySelector('.mp-nums')).toBeNull();
  });
  it('caps highlight figures at 6', () => {
    show([hub('about', []), hub('highlights', many(10))]);
    expect(document.querySelectorAll('.mp-nums li')).toHaveLength(6);
  });
  it('skills: banner uses the most-used tags (max 16) and falls back to titles when no tags', () => {
    show([hub('skills', [node(1, { tags: Array.from({ length: 40 }, (_, i) => `s${i}`) })])]);
    expect(new Set([...document.querySelectorAll('.mp-marq span')].map((s) => s.textContent)).size).toBe(16);
    cleanup(); show([hub('skills', [node(1, { title: 'Alpha' }), node(2, { title: 'Beta' })])]);
    expect([...document.querySelectorAll('.mp-marq span')].some((s) => s.textContent === 'Alpha')).toBe(true);
  });
  it('skills: banner speed scales with the number of words (never faster than 30s per loop)', () => {
    show([hub('skills', [node(1, { tags: ['a', 'b'] })])]);
    expect((document.querySelector('.mp-marq div') as HTMLElement).style.animationDuration).toBe('30s');
    cleanup(); show([hub('skills', [node(1, { tags: Array.from({ length: 16 }, (_, i) => `t${i}`) })])]);
    expect((document.querySelector('.mp-marq div') as HTMLElement).style.animationDuration).toBe('48s');
  });
  it('skills: a single skill does not crash the two-row banner', () => {
    show([hub('skills', [node(1, { tags: ['Only'] })])]);
    expect(document.querySelectorAll('.mp-marq > div')).toHaveLength(2);
  });
  it('handles unicode, very long words and 5000-character bodies', () => {
    const body = 'x'.repeat(5000), title = 'ねこ 🐈 ' + 'W'.repeat(300);
    show([hub('projects', [node(1, { title, body })])]);
    expect(document.querySelector('.mp-proj h3')!.textContent).toBe(title);
  });
  it('a hub with a custom colour tints its section; a bad colour falls back instead of crashing', () => {
    show([{ ...hub('work', many(1)), color: '#ff0000' }, { ...hub('skills', many(1)), color: 'not-a-colour' }]);
    expect(document.getElementById('work')!.dataset.hue).toBe('0');
    expect(document.getElementById('skills')!.dataset.hue).toBe('30');
  });
  it('résumé link replaces "Say hello" and opens safely', () => {
    show([], { resumeUrl: 'https://cdn.dev/r.pdf' });
    const a = screen.getByText('Résumé ↗') as HTMLAnchorElement;
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByText('Say hello')).toBeNull();
  });
  it('builds initials and the particle word from the name, even for odd names', () => {
    show([], { siteName: 'Ada' });
    expect(screen.getByLabelText('Top').textContent).toBe('A');
    cleanup(); show([], { siteName: 'Jean-Luc Picard Of Starfleet' });
    expect(screen.getByLabelText('Top').textContent).toBe('JP');
  });
  it('section eyebrows are numbered in order, skipping highlights', () => {
    show([hub('about', []), hub('highlights', []), hub('work', []), hub('contact', [])]);
    expect([...document.querySelectorAll('.mp-eye')].map((e) => e.textContent)).toEqual(['01 — About', '02 — Experience', '03 — Contact']);
  });
  it('education tiles: figure, heading and detail', () => {
    show([hub('education', [node(1, { title: '9.54', summary: 'BTech', body: 'College · 2025' })])]);
    const tile = document.querySelector('#education .mp-glass')!;
    expect(tile.querySelector('b')!.textContent).toBe('9.54');
    expect(tile.querySelector('h4')!.textContent).toBe('BTech');
    expect(tile.textContent).toContain('College · 2025');
  });
});
