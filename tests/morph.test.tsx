import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Morph from '../src/components/Morph';
import { hueOf } from '../src/components/morph-fx';
import { DEFAULT_HUBS } from '../src/lib/hubs';

const node = (id: number, o: Partial<{ title: string; summary: string; body: string; url: string; tags: string[] }> = {}) =>
  ({ id, title: `T${id}`, summary: '', body: '', url: '', imageUrl: '', tags: [], ...o });
const hub = (id: 'about' | 'highlights' | 'work' | 'projects' | 'skills' | 'education' | 'contact', nodes: ReturnType<typeof node>[]) => ({ id, ...DEFAULT_HUBS[id], x: 0, y: 0, nodes });
const render = (hubs: ReturnType<typeof hub>[], extra = {}) =>
  renderToStaticMarkup(<Morph hubs={hubs} siteName="Yashu Ranparia" tagline="builds *things*" role="Engineer" resumeUrl="" chatEnabled={false} {...extra} />);

describe('Morph home page', () => {
  it('renders the name, tagline and a section per hub with its shape', () => {
    const html = render((['about', 'highlights', 'work', 'projects', 'skills', 'education', 'contact'] as const).map((id) => hub(id, [node(1)])));
    expect(html).toContain('<h1 class="sr-only">Yashu Ranparia</h1>');
    expect(html).toContain('builds <i>things</i>'); // *word* becomes the italic accent
    expect(html).toContain('>Engineer<');
    for (const [id, shape] of [['about', 'sphere'], ['work', 'shield'], ['projects', 'knot'], ['skills', 'galaxy'], ['education', 'helix'], ['contact', 'hello']]) expect(html).toMatch(new RegExp(`id="${id}"[^>]*data-shape="${shape}"`));
    expect(html).not.toContain('id="highlights"'); // figures live inside About, not in a section of their own
  });
  it('opens the first work item and keeps the others collapsed but in the DOM', () => {
    const html = render([hub('work', [node(1, { body: 'first body' }), node(2, { body: 'second body' })])]);
    expect(html).toContain('first body');
    expect(html).toContain('second body');
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(1);
    expect(html.match(/inert=""/g)).toHaveLength(1);
  });
  it('only lets http(s), mailto and tel links through', () => {
    const html = render([hub('work', [node(1, { url: 'javascript:alert(1)' }), node(2, { url: 'https://ok.dev' })]), hub('contact', [node(3, { url: 'data:text/html,x', summary: 'x@y.co' })])]);
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('data:text');
    expect(html).toContain('href="https://ok.dev"');
  });
  it('features the mailto contact and lists the other contacts as buttons', () => {
    const html = render([hub('contact', [node(1, { title: 'GitHub', url: 'https://github.com/x' }), node(2, { title: 'Email', summary: 'me@x.dev', url: 'mailto:me@x.dev' })])]);
    expect(html).toMatch(/class="mp-mail" href="mailto:me@x.dev">me@x.dev</);
    expect(html).toContain('>GitHub ↗<');
  });
  it('shows a résumé link instead of "Say hello" when a résumé is set', () => {
    expect(render([], { resumeUrl: 'https://cdn.dev/r.pdf' })).toContain('Résumé');
    expect(render([])).toContain('Say hello');
  });
});

describe('Morph with many entries', () => {
  const many = (n: number, o: Parameters<typeof node>[1] = {}) => Array.from({ length: n }, (_, i) => node(i + 1, { title: `Item ${i + 1}`, ...o }));
  const hiddenCount = (html: string) => (html.match(/ hidden=""/g) ?? []).length;

  it('shows 4 experience rows, hides the rest, and offers one Show more button', () => {
    const html = render([hub('work', many(7))]);
    expect(hiddenCount(html)).toBe(3);
    expect(html).toContain('Show 3 more roles');
    expect(html).toContain('Item 7'); // still in the page for search engines / find-in-page
  });
  it('shows no button when the list fits', () => {
    const html = render([hub('work', many(4)), hub('projects', many(4)), hub('skills', many(6)), hub('education', many(4))]);
    expect(html).not.toContain('mp-more');
    expect(hiddenCount(html)).toBe(0);
  });
  it('folds projects, skill groups and education tiles', () => {
    const html = render([hub('projects', many(6)), hub('skills', many(8)), hub('education', many(5))]);
    expect(html).toContain('Show 2 more projects');
    expect(html).toContain('Show 2 more skill groups');
    expect(html).toContain('Show 1 more item');
  });
  it('shows tag filters only for long project lists, using the most-used tags', () => {
    const tagged = many(6).map((n, i) => ({ ...n, tags: i < 4 ? ['Python', `x${i}`] : ['Go'] }));
    expect(render([hub('projects', tagged)])).toMatch(/class="mp-filter"[\s\S]*>All<[\s\S]*>Python<[\s\S]*>Go</);
    expect(render([hub('projects', many(3))])).not.toContain('mp-filter');
  });
  it('limits tags per card to 8 with a +N toggle', () => {
    const tags = Array.from({ length: 12 }, (_, i) => `t${i}`);
    const html = render([hub('projects', [node(1, { tags })])]);
    expect(hiddenCount(html)).toBe(4);
    expect(html).toContain('>+4<');
  });
  it('keeps the skills banner to the 16 most-used tags', () => {
    const tags = Array.from({ length: 40 }, (_, i) => `s${i}`);
    const html = render([hub('skills', [node(1, { tags })])]);
    const banner = html.slice(html.indexOf('mp-marq'), html.indexOf('mp-grid'));
    expect(new Set(banner.match(/<span>s\d+<\/span>/g)).size).toBe(16);
  });
  it('shows at most 6 highlight figures', () => {
    const html = render([hub('about', []), hub('highlights', many(9))]);
    expect(html.match(/data-count/g)).toHaveLength(6);
  });
});

describe('hueOf', () => {
  it('maps hub colours to particle hues', () => {
    expect(hueOf('#ff0000')).toBe(0);
    expect(hueOf('#00ff00')).toBe(120);
    expect(hueOf('#0000ff')).toBe(240);
    expect(hueOf('nope')).toBe(30);
  });
});
