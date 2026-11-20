// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Constellation, { type HubData } from '../src/components/Constellation';

// next/dynamic needs Next's compiler; resolve straight to the real component instead.
vi.mock('next/dynamic', async () => {
  const Md = (await import('../src/components/Md')).default;
  return { default: () => Md };
});

const hubs: HubData[] = [
  { id: 'about', name: 'About', blurb: 'The person behind the stars.', color: '#ffcf6b', x: -520, y: -260, nodes: [
    { id: 1, title: 'Origin', summary: 'Where it started', body: 'Born **curious**', url: '', imageUrl: '', tags: [] },
  ] },
  { id: 'work', name: 'Work', blurb: 'Selected projects.', color: '#7ee0ff', x: 520, y: -200, nodes: [
    { id: 2, title: 'Alpha', summary: 'pitch', body: '', url: 'https://alpha.dev', imageUrl: 'https://img.dev/a.png', tags: ['ts', 'pg'] },
    { id: 3, title: 'Beta', summary: '', body: '', url: '', imageUrl: '', tags: [] },
    { id: 4, title: 'Gamma', summary: '', body: '', url: '', imageUrl: '', tags: [] },
  ] },
  { id: 'skills', name: 'Skills', blurb: 'Tools.', color: '#c79bff', x: -420, y: 380, nodes: [] },
  { id: 'contact', name: 'Contact', blurb: "Let's build.", color: '#ff8fa3', x: 460, y: 400, nodes: [
    { id: 5, title: 'Email', summary: 'me@x.dev', body: '', url: 'mailto:me@x.dev', imageUrl: '', tags: [] },
  ] },
];

// A no-op 2D context so the animation loop can run inside jsdom.
const ctx = new Proxy({}, {
  get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
  set: (t: Record<string, unknown>, k: string, v) => { t[k] = v; return true; },
});
let rafCallbacks: FrameRequestCallback[] = [];
const runFrames = () => act(() => { const cbs = rafCallbacks; rafCallbacks = []; cbs.forEach((cb) => cb(0)); });

const props = { hubs, siteName: 'Yashu Ranparia', tagline: 'drag to explore', resumeUrl: '', chatEnabled: false };
const view = (over: Partial<typeof props> = {}) => render(<Constellation {...props} {...over} />);
const side = () => document.querySelector('aside.side') as HTMLElement;

beforeEach(() => {
  rafCallbacks = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => rafCallbacks.push(cb));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never;
  HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Constellation: static content', () => {
  it('shows the name, tagline and a hint that disappears on first pointer move', () => {
    view();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yashu Ranparia');
    expect(screen.getByText('drag to explore')).toBeTruthy();
    expect(screen.getByText(/Every point of light/)).toBeTruthy();
    fireEvent.pointerMove(document.querySelector('canvas')!);
    expect(screen.queryByText(/Every point of light/)).toBeNull();
  });
  it('falls back to a default tagline', () => {
    view({ tagline: '' });
    expect(screen.getByText('drag to explore · click a star')).toBeTruthy();
  });
  it('shows the resume link only when a URL is set, opening safely in a new tab', () => {
    view();
    expect(screen.queryByText(/Résumé/)).toBeNull();
    cleanup();
    view({ resumeUrl: 'https://cdn.dev/r.pdf' });
    const a = screen.getByText(/Résumé/) as HTMLAnchorElement;
    expect(a.href).toBe('https://cdn.dev/r.pdf');
    expect(a.rel).toBe('noopener noreferrer');
    expect(a.target).toBe('_blank');
  });
  it('shows the chat button only when enabled', () => {
    view();
    expect(screen.queryByRole('button', { name: /✦ Ask/ })).toBeNull();
    cleanup();
    view({ chatEnabled: true });
    expect(screen.getByRole('button', { name: /✦ Ask/ })).toBeTruthy();
  });
  it('mirrors all content as plain text for crawlers and screen readers', () => {
    view();
    const mirror = document.querySelector('.sr-only')!;
    expect(mirror.querySelectorAll('section')).toHaveLength(4);
    expect(mirror.textContent).toContain('Alpha');
    expect(mirror.querySelector('a[href="https://alpha.dev"]')).toBeTruthy();
    expect(mirror.textContent).toContain('ts, pg');
  });
  it('has a dock with Overview plus one button per hub, Overview active initially', () => {
    view();
    const dock = document.querySelector('.dock')!;
    expect([...dock.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['✦ Overview', 'About', 'Work', 'Skills', 'Contact']);
    expect(screen.getByRole('button', { name: '✦ Overview' }).className).toBe('on');
  });
  it('keeps the side panel closed and inert initially', () => {
    view();
    expect(side().classList.contains('open')).toBe(false);
    expect(side().hasAttribute('inert')).toBe(true);
  });
});

describe('Constellation: navigation', () => {
  const dock = (name: string) => within_dock(name);
  const within_dock = (name: string) => [...document.querySelectorAll('.dock button')].find((b) => b.textContent === name) as HTMLElement;

  it('opens a hub panel with its blurb and node list from the dock', async () => {
    view();
    await userEvent.setup().click(dock('Work'));
    expect(side().classList.contains('open')).toBe(true);
    expect(side().hasAttribute('inert')).toBe(false);
    expect(side().textContent).toContain('Selected projects.');
    expect([...side().querySelectorAll('li button')].map((b) => b.textContent)).toEqual(['Alphapitch', 'Beta', 'Gamma']);
    expect(dock('Work').className).toBe('on');
  });
  it('colours the panel with the hub colour', async () => {
    view();
    await userEvent.setup().click(dock('Work'));
    expect(side().style.getPropertyValue('--col')).toBe('#7ee0ff');
  });
  it('shows an empty node list for a hub without stars', async () => {
    view();
    await userEvent.setup().click(dock('Skills'));
    expect(side().querySelectorAll('li')).toHaveLength(0);
  });
  it('opens a node from the hub list with summary, rendered markdown, tags, image and external link', async () => {
    view();
    const u = userEvent.setup();
    await u.click(dock('Work'));
    await u.click(within(side()).getByText('Alpha'));
    expect(side().querySelector('h2')!.textContent).toBe('Alpha');
    expect(side().querySelector('.lead')!.textContent).toBe('pitch');
    expect([...side().querySelectorAll('.chips span')].map((s) => s.textContent)).toEqual(['ts', 'pg']);
    expect(side().querySelector('img')!.getAttribute('src')).toBe('https://img.dev/a.png');
    const cta = side().querySelector('a.cta') as HTMLAnchorElement;
    expect(cta.href).toBe('https://alpha.dev/');
    expect(cta.target).toBe('_blank');
    expect(cta.rel).toBe('noopener noreferrer');
  });
  it('renders node details as markdown', async () => {
    view();
    const u = userEvent.setup();
    await u.click(dock('About'));
    await u.click(within(side()).getByText('Origin'));
    await waitFor(() => expect(side().querySelector('.md strong')!.textContent).toBe('curious'));
  });
  it('omits optional detail blocks and does not force mailto links into a new tab', async () => {
    view();
    const u = userEvent.setup();
    await u.click(dock('Work'));
    await u.click(within(side()).getByText('Beta'));
    expect(side().querySelector('.lead')).toBeNull();
    expect(side().querySelector('.chips')).toBeNull();
    expect(side().querySelector('img')).toBeNull();
    expect(side().querySelector('a.cta')).toBeNull();
    await u.click(dock('Contact'));
    await u.click(within(side()).getByText('Email'));
    expect((side().querySelector('a.cta') as HTMLAnchorElement).target).toBe('');
  });
  it('"← Hub" goes back to the hub list', async () => {
    view();
    const u = userEvent.setup();
    await u.click(dock('Work'));
    await u.click(within(side()).getByText('Alpha'));
    await u.click(screen.getByText('← Work'));
    expect(side().textContent).toContain('Selected projects.');
  });
  it('closes with the × button, the Overview button and Escape', async () => {
    view();
    const u = userEvent.setup();
    for (const close of [() => u.click(screen.getByRole('button', { name: 'Close' })), () => u.click(dock('✦ Overview')), () => u.keyboard('{Escape}')]) {
      await u.click(dock('Work'));
      expect(side().classList.contains('open')).toBe(true);
      await close();
      expect(side().classList.contains('open')).toBe(false);
    }
  });
  it('switching hubs replaces the panel content', async () => {
    view();
    const u = userEvent.setup();
    await u.click(dock('Work'));
    await u.click(dock('About'));
    expect(side().textContent).toContain('The person behind the stars.');
  });
});

describe('Constellation: chat integration', () => {
  it('flies to and opens the node a chat reply cites', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ reply: 'Try Alpha. [[node:2]]' }), { status: 200 })));
    Element.prototype.scrollTo = vi.fn() as never;
    view({ chatEnabled: true });
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: /✦ Ask/ }));
    await u.type(screen.getByLabelText('Your question'), 'which project?');
    await u.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(side().querySelector('h2')!.textContent).toBe('Alpha'));
  });
  it('ignores a cited node id that does not exist', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ reply: 'Hm. [[node:999]]' }), { status: 200 })));
    Element.prototype.scrollTo = vi.fn() as never;
    view({ chatEnabled: true });
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: /✦ Ask/ }));
    await u.type(screen.getByLabelText('Your question'), 'q');
    await u.click(screen.getByRole('button', { name: 'Ask' }));
    await screen.findByText('Hm.');
    expect(side().classList.contains('open')).toBe(false);
  });
});

describe('Constellation: canvas', () => {
  const cv = () => document.querySelector('canvas') as HTMLCanvasElement;

  it('sizes the canvas to the window (DPR-aware) and runs an animation frame', () => {
    view();
    expect(cv().style.width).toBe('1000px');
    expect(cv().style.height).toBe('800px');
    expect(rafCallbacks.length).toBeGreaterThan(0);
    runFrames(); // a full frame with stars, comets and trails must not throw
    runFrames();
  });
  it('re-sizes on window resize', () => {
    view();
    vi.stubGlobal('innerWidth', 600);
    fireEvent(window, new Event('resize'));
    expect(cv().style.width).toBe('600px');
  });
  it('respects prefers-reduced-motion (frame still renders)', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    view();
    expect(() => runFrames()).not.toThrow();
  });
  it('uses a grabbing/pointer/grab cursor', () => {
    view();
    runFrames();
    expect(cv().style.cursor).toBe('grab');
  });
  it('wheel zoom is prevented from scrolling the page', () => {
    view();
    expect(fireEvent.wheel(cv(), { deltaY: -100 })).toBe(false);
    expect(fireEvent.wheel(cv(), { deltaY: 100 })).toBe(false);
  });
  it('pointer drag, pinch and release run without errors', () => {
    view();
    const ev = (type: string, init: object) => { const e = new Event(type, { bubbles: true }); Object.assign(e, init); fireEvent(cv(), e); };
    ev('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
    ev('pointermove', { pointerId: 1, clientX: 140, clientY: 120 });
    ev('pointerdown', { pointerId: 2, clientX: 300, clientY: 300 });
    ev('pointermove', { pointerId: 2, clientX: 340, clientY: 340 });
    ev('pointerup', { pointerId: 2, clientX: 340, clientY: 340 });
    ev('pointerup', { pointerId: 1, clientX: 140, clientY: 120 });
    runFrames();
  });
  it('a tap on a hub flies to it and opens its panel', () => {
    view();
    const ev = (type: string, init: object) => { const e = new Event(type, { bubbles: true }); Object.assign(e, init); fireEvent(cv(), e); };
    const z = Math.max(0.3, Math.min(0.8, 1000 / 1300, 800 / 1000)); // homeZ for a 1000x800 window
    const work = hubs[1];
    const sx = work.x * z + 500, sy = work.y * z + 400; // world → screen with camera at origin
    ev('pointerdown', { pointerId: 1, clientX: sx, clientY: sy });
    ev('pointerup', { pointerId: 1, clientX: sx, clientY: sy });
    runFrames(); // frame hit-tests at the tap position…
    runFrames(); // …then the tap handler reads the hover
    expect(side().classList.contains('open')).toBe(true);
    expect(side().textContent).toContain('Selected projects.');
  });
  it('a tap on empty space does nothing', () => {
    view();
    const ev = (type: string, init: object) => { const e = new Event(type, { bubbles: true }); Object.assign(e, init); fireEvent(cv(), e); };
    ev('pointerdown', { pointerId: 1, clientX: 5, clientY: 5 });
    ev('pointerup', { pointerId: 1, clientX: 5, clientY: 5 });
    runFrames(); runFrames();
    expect(side().classList.contains('open')).toBe(false);
  });
  it('removes listeners and cancels the animation on unmount', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = view();
    unmount();
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(remove).toHaveBeenCalledWith('keydown', expect.any(Function));
  });
});
