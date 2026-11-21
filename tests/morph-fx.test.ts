// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hueOf, startFx } from '../src/components/morph-fx';

// ---- fakes for the browser APIs the engine needs ----
type IO = { cb: IntersectionObserverCallback; opts?: IntersectionObserverInit; els: Element[]; disconnected: boolean };
let observers: IO[] = [];
let rafQueue: FrameRequestCallback[] = [];
let calls: Record<string, number>;
let fillStyles: string[];
let reduce: boolean;
let stop: (() => void) | undefined;

const fakeCtx = () => new Proxy({} as Record<string, unknown>, {
  get(t, k: string) {
    if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) });
    if (k in t) return t[k];
    return () => { calls[k] = (calls[k] ?? 0) + 1; };
  },
  set(t, k: string, v) { if (k === 'fillStyle') fillStyles.push(String(v)); t[k] = v; return true; },
});

beforeEach(() => {
  observers = []; rafQueue = []; calls = {}; fillStyles = []; reduce = false; stop = undefined;
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class {
    rec: IO;
    constructor(cb: IntersectionObserverCallback, opts?: IntersectionObserverInit) { this.rec = { cb, opts, els: [], disconnected: false }; observers.push(this.rec); }
    observe(el: Element) { this.rec.els.push(el); }
    unobserve(el: Element) { this.rec.els = this.rec.els.filter((e) => e !== el); }
    disconnect() { this.rec.disconnected = true; }
  });
  vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { rafQueue.push(cb); return rafQueue.length; });
  vi.stubGlobal('cancelAnimationFrame', () => { rafQueue = []; });
  HTMLCanvasElement.prototype.getContext = (() => fakeCtx()) as never;
  document.body.innerHTML = '';
});
afterEach(() => { stop?.(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const flush = () => vi.advanceTimersByTimeAsync(0); // lets the font-wait promise resolve
let clock = 1000;
const frames = (n: number, step = 16) => { for (let i = 0; i < n; i++) { const q = rafQueue; rafQueue = []; clock += step; q.forEach((f) => f(clock)); } };
const intersect = (rec: IO, el: Element) => rec.cb([{ isIntersecting: true, target: el } as IntersectionObserverEntry], rec as never);
const ioWith = (pred: (o: IO) => boolean) => observers.find(pred)!;

function page(html: string) {
  const root = document.createElement('div');
  root.innerHTML = `<canvas></canvas><div id="cap">Hello</div><div id="prog"></div><div id="cur"></div>${html}`;
  document.body.appendChild(root);
  const q = (s: string) => root.querySelector<HTMLElement>(s)!;
  return { root, cv: q('canvas') as HTMLCanvasElement, cap: q('#cap'), prog: q('#prog'), cur: q('#cur'), q };
}
const start = (p: ReturnType<typeof page>, word = 'YASHU') => { stop = startFx(p.cv, p.root, { word, cap: p.cap, prog: p.prog, cur: p.cur }); return stop; };

describe('hueOf', () => {
  it.each([['#ff0000', 0], ['#ffff00', 60], ['#00ff00', 120], ['#00ffff', 180], ['#0000ff', 240], ['#ff00ff', 300], ['#FF0000', 0], ['ff0000', 0]])('%s -> %i', (c, h) => expect(hueOf(c)).toBe(h));
  it.each(['', 'red', '#fff', '#12345', '#1234567', '#gggggg', '#ffcf6b ', undefined as never])('falls back to 30 for %j', (c) => expect(hueOf(c)).toBe(30));
  it('returns 30 for greys (no hue)', () => { expect(hueOf('#808080')).toBe(30); expect(hueOf('#000000')).toBe(30); expect(hueOf('#ffffff')).toBe(30); });
  it('rounds just-below-360 hues back to 0', () => { expect(hueOf('#ff0001')).toBe(0); });
  it('is always within 0-359', () => { for (let i = 0; i < 200; i++) { const h = hueOf('#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(360); } });
});

describe('startFx', () => {
  it('does nothing and returns a safe cleanup when there is no 2D context', () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
    const p = page('<section data-shape="sphere"></section>');
    const off = start(p);
    expect(observers).toHaveLength(0);
    expect(() => off()).not.toThrow();
  });

  it('draws particles once the shapes are built, and keeps animating', async () => {
    const p = page('<section id="a" data-shape="name"></section>');
    start(p); await flush(); frames(2);
    expect(calls.fillRect).toBeGreaterThan(9000); // 9000 particles + the fade rectangle, per frame
    const before = calls.fillRect; frames(1);
    expect(calls.fillRect).toBeGreaterThan(before);
  });

  it('survives long names, empty names and odd characters', async () => {
    for (const word of ['MONTGOMERY', '', 'ねこ🐈', 'A']) {
      document.body.innerHTML = ''; observers = []; rafQueue = [];
      const p = page('<section data-shape="name"></section>');
      const off = start(p, word); await flush();
      expect(() => frames(2)).not.toThrow();
      off();
    }
  });

  it('retints particles toward the active section hue', async () => {
    const p = page('<section id="a" data-shape="name" data-hue="30"></section><section id="b" data-shape="sphere" data-hue="200" data-cap="Globe"></section>');
    start(p); await flush(); frames(1);
    intersect(ioWith((o) => o.opts?.rootMargin === '-50% 0px -50% 0px'), p.q('#b'));
    frames(240);
    const last = fillStyles.at(-1)!;
    const hue = Number(/hsl\(([\d.]+)/.exec(last)![1]);
    expect(hue).toBeGreaterThan(160); expect(hue).toBeLessThan(240);
  });

  it('fades the caption out, swaps the text, and fades it back in', async () => {
    const p = page('<section id="a" data-shape="name"></section><section id="b" data-shape="sphere" data-cap="About"></section>');
    start(p); await flush();
    intersect(ioWith((o) => o.opts?.rootMargin === '-50% 0px -50% 0px'), p.q('#b'));
    expect(p.cap.classList.contains('fade')).toBe(true);
    expect(p.cap.textContent).toBe('Hello');
    vi.advanceTimersByTime(260);
    expect(p.cap.textContent).toBe('About');
    expect(p.cap.classList.contains('fade')).toBe(false);
  });

  it('does not flash the caption when the same text is already shown', async () => {
    const p = page('<section id="b" data-shape="sphere" data-cap="Hello"></section>');
    start(p); await flush();
    intersect(ioWith((o) => o.opts?.rootMargin === '-50% 0px -50% 0px'), p.q('#b'));
    expect(p.cap.classList.contains('fade')).toBe(false);
  });

  it('falls back to the sphere for an unknown shape name', async () => {
    const p = page('<section id="a" data-shape="name"></section><section id="b" data-shape="no-such-shape"></section>');
    start(p); await flush();
    expect(() => { intersect(ioWith((o) => o.opts?.rootMargin === '-50% 0px -50% 0px'), p.q('#b')); frames(5); }).not.toThrow();
  });

  it('ignores section changes that arrive before the shapes exist', () => {
    const p = page('<section id="b" data-shape="sphere" data-cap="X"></section>');
    start(p); // no flush: font wait not resolved yet
    expect(() => intersect(ioWith((o) => o.opts?.rootMargin === '-50% 0px -50% 0px'), p.q('#b'))).not.toThrow();
    expect(p.cap.textContent).toBe('Hello');
  });

  it('updates the progress bar from the scroll position, clamped to the page', async () => {
    const p = page('<section data-shape="name"></section>');
    start(p); await flush();
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 2000, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 616, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    expect(parseFloat(p.prog.style.width)).toBeCloseTo(50, 0);
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 100, configurable: true }); // shorter than the viewport
    window.dispatchEvent(new Event('scroll'));
    expect(p.prog.style.width).toBe('0%');
  });

  it('moves the cursor ring with the pointer and grows it over links and buttons', async () => {
    const p = page('<a id="l" href="#">x</a><span id="s">y</span>');
    start(p); await flush();
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 120, clientY: 80 }));
    expect(p.cur.style.transform).toMatch(/^translate\(120px,\s?80px\)$/);
    p.q('#l').dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(p.cur.classList.contains('big')).toBe(true);
    p.q('#s').dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(p.cur.classList.contains('big')).toBe(false);
  });

  it('works without optional elements (no caption, progress bar or cursor)', async () => {
    const p = page('<section data-shape="name"></section>');
    stop = startFx(p.cv, p.root, { word: 'X', cap: null, prog: null, cur: null }); await flush();
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 1, clientY: 1 }));
    window.dispatchEvent(new Event('scroll'));
    expect(() => frames(2)).not.toThrow();
  });

  it('reveals [data-rv] blocks when they scroll into view, once', async () => {
    const p = page('<p id="r" data-rv>hi</p>');
    start(p); await flush();
    expect(p.q('#r').classList.contains('mp-rv')).toBe(true);
    expect(p.q('#r').classList.contains('in')).toBe(false);
    const rv = ioWith((o) => o.els.includes(p.q('#r')));
    intersect(rv, p.q('#r'));
    expect(p.q('#r').classList.contains('in')).toBe(true);
    expect(rv.els).not.toContain(p.q('#r')); // no longer observed
  });

  describe('figure counters', () => {
    const counter = async (text: string, motion = true) => {
      reduce = !motion;
      const p = page(`<b id="n" data-count>${text}</b>`);
      start(p); await flush();
      const io = ioWith((o) => o.opts?.threshold === 0.6);
      vi.spyOn(performance, 'now').mockReturnValue(0);
      intersect(io, p.q('#n'));
      return { el: p.q('#n'), at: (ms: number) => { const q = rafQueue; rafQueue = []; q.forEach((f) => f(ms)); } };
    };

    it('counts up and ends on the exact original text, keeping suffixes', async () => {
      const { el, at } = await counter('35–50');
      at(650); expect(el.textContent).not.toBe('35–50'); expect(parseInt(el.textContent!)).toBeLessThan(35);
      at(2000);
      expect(el.textContent).toBe('35–50');
    });
    it('keeps prefixes and decimals', async () => {
      const a = await counter('≈9.54'); a.at(650);
      expect(a.el.textContent).toMatch(/^≈8\.\d\d$/);
    });
    it('handles a plus suffix', async () => {
      const a = await counter('500+'); a.at(2000);
      expect(a.el.textContent).toBe('500+');
    });
    it('leaves non-numeric figures alone', async () => {
      const a = await counter('Hello'); expect(a.el.textContent).toBe('Hello');
    });
    it('does not animate when the visitor prefers reduced motion', async () => {
      const a = await counter('35–50', false);
      expect(a.el.textContent).toBe('35–50');
    });
    it('animates only once per figure', async () => {
      const a = await counter('10'); const io = ioWith((o) => o.opts?.threshold === 0.6);
      expect(io.els).not.toContain(a.el);
    });
  });

  it('cleanup stops the animation, removes listeners and disconnects every observer', async () => {
    const p = page('<section data-shape="name"></section><b data-count>5</b><i data-rv></i>');
    const off = start(p); await flush(); frames(1);
    const removed = vi.spyOn(window, 'removeEventListener');
    const drawn = calls.fillRect;
    off();
    expect(removed.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['resize', 'pointermove', 'mouseout', 'scroll']));
    expect(observers.every((o) => o.disconnected)).toBe(true);
    frames(3);
    expect(calls.fillRect).toBe(drawn); // nothing drawn after cleanup
    p.prog.style.width = '7%'; window.dispatchEvent(new Event('scroll'));
    expect(p.prog.style.width).toBe('7%'); // scroll listener gone
  });

  it('cleanup before the font wait resolves never starts drawing', async () => {
    const p = page('<section data-shape="name"></section>');
    const off = start(p); off(); await flush(); frames(3);
    expect(calls.fillRect ?? 0).toBe(0);
  });

  it('is safe to run twice (React strict mode mounts, unmounts, mounts)', async () => {
    const p = page('<section data-shape="name"></section>');
    const a = startFx(p.cv, p.root, { word: 'A', cap: p.cap, prog: p.prog, cur: p.cur }); a();
    stop = startFx(p.cv, p.root, { word: 'A', cap: p.cap, prog: p.prog, cur: p.cur }); await flush();
    expect(() => frames(3)).not.toThrow();
  });

  it('uses fewer particles on small screens', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    const p = page('<section data-shape="name"></section>');
    start(p); await flush(); frames(1);
    expect(calls.fillRect).toBeLessThan(4000);
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
  });
});
