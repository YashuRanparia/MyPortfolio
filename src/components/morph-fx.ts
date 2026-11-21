// Particle engine for the Morph home page: one fixed canvas whose particles re-form into a
// different shape for whichever [data-shape] section is at mid-screen. Framework-free so Morph.tsx stays declarative.
const TAU = Math.PI * 2;

type Shape = { a: Float32Array; hw: number; spin: boolean; rx: number; dx: number; dy: number; al: number };

/** Hue (0-360) of a #rrggbb colour; used to tint the particles with each hub's colour. */
export function hueOf(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 30;
  const n = parseInt(m[1], 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (!d) return 30;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

export function startFx(cv: HTMLCanvasElement, root: HTMLElement, o: { word: string; cap: HTMLElement | null; prog: HTMLElement | null; cur: HTMLElement | null }): () => void {
  const cx = cv.getContext('2d');
  if (!cx) return () => {}; // no canvas (jsdom / very old browser): the page is still fully usable as plain HTML

  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const small = innerWidth < 700;
  const N = small ? 3000 : 9000;
  const rnd = Math.random;
  let dead = false;

  /* ---------- particle targets ---------- */
  const arr = (fn: (i: number) => number[]) => { const a = new Float32Array(N * 3); for (let i = 0; i < N; i++) a.set(fn(i), i * 3); return a; };
  // draw into a hidden canvas, then pick N random filled pixels as points
  function sample(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.fillStyle = g.strokeStyle = '#fff'; draw(g);
    const d = g.getImageData(0, 0, w, h).data, pts: number[][] = [];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 128) pts.push([(x - w / 2) / (h / 2), (y - h / 2) / (h / 2)]);
    if (!pts.length) pts.push([0, 0]);
    let hw = 1; for (const p of pts) hw = Math.max(hw, Math.abs(p[0])); // a loop: spreading ~100k points into Math.max overflows the stack
    return { hw, a: arr(() => { const p = pts[(rnd() * pts.length) | 0]; return [p[0] + (rnd() - .5) * .012, p[1] + (rnd() - .5) * .012, (rnd() - .5) * .1]; }) };
  }
  const text = (t: string) => sample(1500, 460, (g) => {
    const size = Math.min(330, 1350 / Math.max(3, t.length * .72)); // long names shrink to fit
    g.font = `700 ${size}px "Space Grotesk",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 750, 230 + size * .04);
  });

  const build = (): Record<string, Shape> => ({
    name: { ...text(o.word), spin: false, rx: 0, dx: 0, dy: -.17, al: 1 },
    sphere: { hw: 1, a: arr((i) => { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), t = i * 2.39996, k = .98 + rnd() * .04; return [Math.cos(t) * r * k, y * k, Math.sin(t) * r * k]; }), spin: true, rx: .3, dx: .25, dy: 0, al: .6 },
    shield: { ...sample(640, 640, (g) => {
      g.lineWidth = 26; g.lineJoin = g.lineCap = 'round';
      g.beginPath(); g.moveTo(320, 50); g.lineTo(545, 130); g.lineTo(545, 320); g.bezierCurveTo(545, 450, 440, 545, 320, 595); g.bezierCurveTo(200, 545, 95, 450, 95, 320); g.lineTo(95, 130); g.closePath(); g.stroke();
      g.lineWidth = 34; g.beginPath(); g.moveTo(210, 330); g.lineTo(290, 410); g.lineTo(440, 240); g.stroke();
    }), spin: false, rx: 0, dx: .25, dy: 0, al: .65 },
    knot: { hw: 1, a: arr(() => { const t = rnd() * TAU, r = Math.cos(3 * t) + 2, j = .07; return [(r * Math.cos(2 * t)) / 3 + (rnd() - .5) * j, (r * Math.sin(2 * t)) / 3 + (rnd() - .5) * j, -Math.sin(3 * t) / 3 + (rnd() - .5) * j]; }), spin: true, rx: .4, dx: 0, dy: 0, al: .32 },
    galaxy: { hw: 1.25, a: arr(() => { const arm = (rnd() * 3) | 0, r = Math.pow(rnd(), .6), th = r * 6.5 + arm * TAU / 3 + (rnd() - .5) * .5 * (1 - r * .4); return [Math.cos(th) * r * 1.25, (rnd() - .5) * .14 * (1 - r), Math.sin(th) * r * 1.25]; }), spin: true, rx: .95, dx: 0, dy: 0, al: .4 },
    helix: { hw: 1, a: arr(() => { const y = rnd() * 2 - 1, a = y * 3 * TAU / 2, s = rnd() < .5 ? 0 : Math.PI, rung = rnd() < .18, k = rung ? rnd() * 2 - 1 : 1, j = .025; return [.5 * Math.cos(a + (rung ? 0 : s)) * k + (rnd() - .5) * j, y * 1.15, .5 * Math.sin(a + (rung ? 0 : s)) * k + (rnd() - .5) * j]; }), spin: true, rx: 0, dx: .25, dy: 0, al: .65 },
    hello: { ...text('Hello'), spin: false, rx: 0, dx: 0, dy: -.3, al: .6 },
  });

  /* ---------- engine ---------- */
  let W = 0, H = 0, dpr = 1;
  const resize = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; };
  resize(); addEventListener('resize', resize);

  const cur = new Float32Array(N * 3), ox = new Float32Array(N), oy = new Float32Array(N), sp = new Float32Array(N);
  const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N);
  for (let i = 0; i < N; i++) { // start as a scattered cloud that converges into the name
    const r = 1.2 + rnd() * 1.2, th = rnd() * TAU, ph = Math.acos(2 * rnd() - 1);
    cur.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)], i * 3);
    sp[i] = reduce ? 1 : .018 + rnd() * .045;
  }

  let shapes: Record<string, Shape> | undefined, tgt: Float32Array, meta: Shape;
  let hue = 30, hueT = 30, al = 0, scaleCur = 200, dxCur = 0, dyCur = 0, yaw = 0, pitch = 0, mx = -999, my = -999, nx = 0, ny = 0, last = performance.now(), raf = 0;

  const setSection = (el: HTMLElement) => {
    if (!shapes) return;
    meta = shapes[el.dataset.shape ?? ''] ?? shapes.sphere; tgt = meta.a; hueT = Number(el.dataset.hue) || 30;
    const cap = o.cap, text = el.dataset.cap;
    if (cap && text && cap.textContent !== text) { cap.classList.add('fade'); setTimeout(() => { cap.textContent = text; cap.classList.remove('fade'); }, 250); }
  };
  const secs = [...root.querySelectorAll<HTMLElement>('[data-shape]')];
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setSection(e.target as HTMLElement); }), { rootMargin: '-50% 0px -50% 0px' });
  secs.forEach((s) => io.observe(s));

  function frame(now: number) {
    if (dead) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const wide = W > 900;
    scaleCur += (Math.min(H * (meta.hw > 1.5 ? .34 : .36), W * .44 / meta.hw) - scaleCur) * .06;
    dxCur += ((wide ? meta.dx * W : 0) - dxCur) * .06;
    dyCur += (meta.dy * H - dyCur) * .06;
    al += ((wide ? meta.al : meta.al * .55) - al) * .05;
    hue += (hueT - hue) * .04;
    if (meta.spin && !reduce) yaw += dt * .28; else { yaw -= Math.round(yaw / TAU) * TAU; yaw *= .93; }
    pitch += (meta.rx - pitch) * .05;

    const cy = Math.cos(yaw + nx * .35), sY = Math.sin(yaw + nx * .35), cp = Math.cos(pitch + ny * .2), sP = Math.sin(pitch + ny * .2);
    const cxp = W / 2 + dxCur, cyp = H / 2 + dyCur, R = 110;
    for (let i = 0, j = 0; i < N; i++, j += 3) {
      const k = Math.min(1, sp[i] * dt * 60); // frame-rate independent easing
      cur[j] += (tgt[j] - cur[j]) * k; cur[j + 1] += (tgt[j + 1] - cur[j + 1]) * k; cur[j + 2] += (tgt[j + 2] - cur[j + 2]) * k;
      const x = cur[j], y = cur[j + 1], z = cur[j + 2];
      const x1 = x * cy + z * sY, z1 = -x * sY + z * cy, y1 = y * cp - z1 * sP, z2 = y * sP + z1 * cp;
      const p = 3 / Math.max(1.2, 3 + z2), px = cxp + x1 * scaleCur * p, py = cyp + y1 * scaleCur * p;
      const ddx = px - mx, ddy = py - my, d2 = ddx * ddx + ddy * ddy; // mouse pushes particles away
      if (d2 < R * R) { const d = Math.sqrt(d2) + .01, f = (1 - d / R) * 9; ox[i] += ddx / d * f; oy[i] += ddy / d * f; }
      ox[i] *= .9; oy[i] *= .9;
      sx[i] = px + ox[i]; sy[i] = py + oy[i]; sz[i] = p;
    }
    cx!.globalCompositeOperation = 'source-over';
    cx!.fillStyle = 'rgba(12,14,20,.32)'; cx!.fillRect(0, 0, W * dpr, H * dpr);
    cx!.globalCompositeOperation = 'lighter'; cx!.globalAlpha = al;
    for (let b = 0; b < 48; b++) { // 48 colour buckets: one fillStyle change per bucket, not per particle
      cx!.fillStyle = `hsl(${hue + (b - 24) * .9} 70% ${54 + (b % 5) * 2}%)`;
      for (let i = b; i < N; i += 48) { const s = (1 + (sz[i] - .75) * 2.2) * dpr * (small ? 1.2 : 1); cx!.fillRect(sx[i] * dpr, sy[i] * dpr, s, s); }
    }
    raf = requestAnimationFrame(frame);
  }

  const onMove = (e: PointerEvent) => {
    mx = e.clientX; my = e.clientY; nx = mx / W - .5; ny = my / H - .5;
    if (o.cur) o.cur.style.transform = `translate(${mx}px,${my}px)`;
  };
  const onOut = (e: MouseEvent) => { if (!e.relatedTarget) mx = my = -999; };
  const onOver = (e: Event) => o.cur?.classList.toggle('big', !!(e.target as Element).closest?.('a,button,summary'));
  const onScroll = () => { const m = document.documentElement.scrollHeight - innerHeight; if (o.prog) o.prog.style.width = (m > 0 ? scrollY / m * 100 : 0) + '%'; };
  addEventListener('pointermove', onMove); addEventListener('mouseout', onOut); document.addEventListener('pointerover', onOver); addEventListener('scroll', onScroll, { passive: true });

  // reveal blocks as they scroll into view
  const rv = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }), { threshold: .1 });
  root.querySelectorAll('[data-rv]').forEach((el) => { el.classList.add('mp-rv'); rv.observe(el); });

  // count figures up from 0 when they scroll into view ("35–50" -> animates 35, keeps "–50"; no-op for text)
  const cnt = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    cnt.unobserve(e.target);
    const el = e.target as HTMLElement, m = /^(\D*)(\d+(?:\.\d+)?)(.*)$/.exec(el.textContent ?? '');
    if (!m || reduce) return;
    const to = Number(m[2]), dec = (m[2].split('.')[1] ?? '').length, t0 = performance.now();
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1300); el.textContent = m[1] + (to * (1 - Math.pow(1 - k, 3))).toFixed(dec) + (k === 1 ? m[3] : ''); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: .6 });
  root.querySelectorAll('[data-count]').forEach((el) => cnt.observe(el));

  // wait for the display font (max 1.2s) so the name is sampled in the right typeface
  Promise.race([document.fonts?.load('700 300px "Space Grotesk"'), new Promise((r) => setTimeout(r, 1200))]).catch(() => {}).then(() => {
    if (dead) return;
    shapes = build(); meta = shapes.name; tgt = meta.a;
    last = performance.now(); raf = requestAnimationFrame(frame);
    const first = secs.find((s) => s.getBoundingClientRect().top < innerHeight / 2 && s.getBoundingClientRect().bottom > innerHeight / 2);
    if (first) setSection(first);
  });

  return () => {
    dead = true; cancelAnimationFrame(raf); io.disconnect(); rv.disconnect(); cnt.disconnect();
    removeEventListener('resize', resize); removeEventListener('pointermove', onMove); removeEventListener('mouseout', onOut);
    document.removeEventListener('pointerover', onOver); removeEventListener('scroll', onScroll);
  };
}
