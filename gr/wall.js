// Guardrails: the wall, shown in a small pop-up when the quest key on the home page is pressed.
// A fragment of brickwork under a gallery lamp. Every brick is painted here, once, from noise:
// no image files. The nine whole bricks push in and spring back; the wall opens
// when the pattern of pushed bricks passes sesame(). The answer is deliberately not written anywhere
// in this repository: this file only holds a scrambled fingerprint of it.
const SEAL = 251024592;
function sesame(m) {
  let n = Math.imul(m ^ 0x5bd1e995, 0x9E3779B1); n ^= n >>> 15;
  n = Math.imul(n, 0x85EBCA6B); n ^= n >>> 13;
  return (n >>> 0) === SEAL;
}
const WORDS = {
  en: { name: 'The wall', kick: 'Hidden quest', brick: 'Brick', close: 'Close', plaque: 'It belongs in a museum' },
  es: { name: 'El muro', kick: 'Misión oculta', brick: 'Ladrillo', close: 'Cerrar', plaque: 'Debería estar en un museo' }
};
const CSS = `
.gr-pop{position:fixed;inset:0;z-index:2147481000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(4,12,8,.74);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;transition:opacity .22s linear;overflow:auto;overscroll-behavior:contain}
.gr-pop.in{opacity:1}
.gr-case{position:relative;box-sizing:border-box;max-width:100%;padding:16px 16px 20px;border-radius:18px;background:linear-gradient(180deg,#143024,#0C1C15);border:1px solid rgba(242,236,217,.16);box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 1px rgba(242,236,217,.08);transform:translateY(26px) scale(.9);transition:transform .55s cubic-bezier(.2,1.5,.4,1)}
.gr-pop.in .gr-case{transform:none}
.gr-top{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin:-6px -6px 4px 2px}
.gr-kick{margin:0;font:600 11px/1 'JetBrains Mono',ui-monospace,Menlo,monospace;letter-spacing:.16em;text-transform:uppercase;color:#E8FF3A}
.gr-x{-webkit-appearance:none;appearance:none;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#D8F3DC;font:400 26px/1 'Space Grotesk',sans-serif;cursor:pointer}
.gr-x:hover{color:#E8FF3A}
.gr-x:focus-visible{outline:2px solid #E8FF3A;outline-offset:-4px}
.gr-stage{position:relative;border-radius:10px;overflow:hidden;background:#0A1511}
.gr-stage canvas{display:block}
#gr-wall{position:absolute}
#gr-wall button{-webkit-appearance:none;appearance:none;position:absolute;margin:0;padding:0;border:0;border-radius:3px;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#gr-wall button:focus-visible{outline:2px solid #E8FF3A;outline-offset:2px}
.gr-plq{width:max-content;max-width:100%;box-sizing:border-box;margin:14px auto 0;padding:8px 18px;border-radius:3px;background:linear-gradient(170deg,#D9C078,#A8873C 45%,#C9AE62 60%,#8E6F2C);box-shadow:inset 0 1px rgba(255,255,255,.5),inset 0 -1px rgba(0,0,0,.35),0 3px 8px rgba(0,0,0,.45);font:600 11px/1.3 'JetBrains Mono',ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase;text-align:center;color:#2E2208;text-shadow:0 1px rgba(255,240,190,.55)}
@media(max-width:640px){.gr-pop{align-items:flex-start;padding-top:max(12px,5vh)}.gr-case{padding:10px 12px 16px}}
@media(prefers-reduced-motion:reduce){.gr-pop,.gr-case{transition:none}.gr-case{transform:none}}
`;

// ---------- noise ----------
function h2(x, y, s) {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vn(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const CLAY = [[172, 86, 58], [152, 72, 50], [186, 102, 68], [138, 64, 48], [164, 94, 70], [124, 58, 46], [178, 110, 80], [158, 78, 52]];

// One fired clay face: blotches from the kiln, wire-cut lines, grit, pits, a worn bevel and chipped edges.
function brickFace(w, h, p, seed) {
  const W = Math.max(2, Math.round(w * p)), H = Math.max(2, Math.round(h * p));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const base = CLAY[(h2(seed, 7, 1) * CLAY.length) | 0], tone = 0.92 + h2(seed, 9, 2) * 0.16;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const x = px / p, y = py / p, o = (py * W + px) * 4;
    const e = Math.min(x, y, w - x, h - y);
    const rag = 0.5 + 2.4 * vn((x + y) * 0.16, (x - y) * 0.16, seed + 7) * vn(x * 0.5, y * 0.5, seed + 8);
    const cx = Math.min(x, w - x), cy = Math.min(y, h - y), corner = cx < 3 && cy < 3 && Math.hypot(3 - cx, 3 - cy) > 3;
    if (e < rag || corner) { d[o + 3] = 0; continue; }
    const blot = vn(x * 0.045, y * 0.09, seed) * 0.6 + vn(x * 0.13, y * 0.21, seed + 1) * 0.4;
    let v = 0.78 + 0.3 * blot + 0.1 * (vn(x * 0.03, y * 1.1, seed + 2) - 0.5) + 0.1 * (h2(px, py, seed + 3) - 0.5);
    v += (vn(x * 0.022, y * 0.03, seed + 4) - 0.5) * 0.3;
    const sp = h2(px >> 1, py >> 1, seed + 5);
    if (sp > 0.992) v *= 0.55; else if (sp < 0.006) v *= 1.32;
    if (vn(x * 0.55, y * 0.55, seed + 6) > 0.8) v *= 0.8;
    const b = e - rag;
    if (b < 3.4) {
      const t = 1 - b / 3.4;
      v *= (Math.min(x, y) <= Math.min(w - x, h - y) ? 1 + 0.3 * t : 1 - 0.36 * t);
    }
    v *= tone;
    const soot = Math.max(0, vn(x * 0.06, y * 0.08, seed + 11) - 0.62) * 1.6;
    d[o] = Math.min(255, base[0] * v * (1 - soot * 0.5));
    d[o + 1] = Math.min(255, base[1] * v * (1 - soot * 0.42));
    d[o + 2] = Math.min(255, base[2] * v * (1 - soot * 0.3));
    d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// The bed of mortar the bricks sit in, with a shadow baked into every joint.
function mortarBed(w, h, p, slots) {
  const W = Math.round(w * p), H = Math.round(h * p);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const x = px / p, y = py / p, o = (py * W + px) * 4;
    const e = Math.min(x, y, w - x, h - y);
    if (e < 0.4 + 2.2 * vn(x * 0.21, y * 0.21, 91)) { d[o + 3] = 0; continue; }
    const v = 0.8 + 0.22 * vn(x * 0.2, y * 0.2, 92) + 0.2 * (h2(px, py, 93) - 0.5) - (vn(x * 0.04, y * 0.05, 94) > 0.66 ? 0.14 : 0);
    d[o] = 178 * v; d[o + 1] = 168 * v; d[o + 2] = 148 * v; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.save(); g.scale(p, p); g.globalCompositeOperation = 'source-atop';
  g.shadowColor = 'rgba(30,18,10,.75)'; g.shadowBlur = 5 * p; g.shadowOffsetX = 1.5 * p; g.shadowOffsetY = 2.5 * p;
  g.fillStyle = '#5a4636';
  slots.forEach(s => g.fillRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2));
  g.restore();
  return c;
}

let pop = null;
export const isOpen = () => !!pop;

export function open(key) {
  if (pop) return;
  const T = WORDS[(document.documentElement.lang || 'en').slice(0, 2)] || WORDS.en;
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const p = Math.min(2, window.devicePixelRatio || 1);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };

  // ---------- size ----------
  const SW = Math.round(Math.max(264, Math.min(520, window.innerWidth - 58)));
  const ww = Math.round(SW * 0.9), j = Math.max(4, Math.round(ww * 0.02));
  const bw = (ww - 4.5 * j) / 3.5, bh = Math.max(44, Math.round(bw * 0.45)), half = (bw - j) / 2;
  const wh = 3 * bh + 4 * j, TOPGAP = Math.round(SW * 0.13), PLINTH = 30;
  const SH = TOPGAP + wh + PLINTH, wx = Math.round((SW - ww) / 2), wy = TOPGAP;

  // Nine whole bricks (the ones that move) and three halves that finish the bond.
  const bricks = [], halves = [];
  for (let r = 0; r < 3; r++) {
    const y = j + r * (bh + j);
    let x = j;
    if (r === 1) { halves.push({ x, y, w: half, h: bh }); x += half + j; }
    for (let c = 0; c < 3; c++) { bricks.push({ x, y, w: bw, h: bh, d: calm ? 0 : 1.15, v: 0, to: 0, wait: 0.12 + r * 0.07 + c * 0.05, hot: 0 }); x += bw + j; }
    if (r !== 1) halves.push({ x, y, w: half, h: bh });
  }
  bricks.forEach((b, i) => { b.tex = brickFace(b.w, b.h, p, 11 + i * 17); });
  halves.forEach((b, i) => { b.tex = brickFace(b.w, b.h, p, 301 + i * 13); });
  const bed = mortarBed(ww, wh, p, bricks.concat(halves));

  // ---------- the pop-up ----------
  const style = el('style'); style.textContent = CSS;
  const root = el('div', 'gr-pop'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', T.name);
  const box = el('div', 'gr-case'), top = el('div', 'gr-top'), x = el('button', 'gr-x', '\u00d7');
  x.type = 'button'; x.setAttribute('aria-label', T.close);
  top.appendChild(el('p', 'gr-kick', T.kick)); top.appendChild(x);
  const stage = el('div', 'gr-stage'); stage.style.width = SW + 'px'; stage.style.height = SH + 'px';
  const cv = el('canvas'); cv.width = SW * p; cv.height = SH * p; cv.style.width = SW + 'px'; cv.style.height = SH + 'px'; cv.setAttribute('aria-hidden', 'true');
  const wall = el('div'); wall.id = 'gr-wall'; wall.dataset.own = '1'; wall.setAttribute('role', 'group'); wall.setAttribute('aria-label', T.name);
  wall.style.cssText = 'left:' + wx + 'px;top:' + wy + 'px;width:' + ww + 'px;height:' + wh + 'px';
  const btn = bricks.map((b, i) => {
    const e = el('button'); e.type = 'button';
    e.setAttribute('aria-pressed', 'false'); e.setAttribute('aria-label', T.brick + ' ' + (1 + (i / 3 | 0)) + 'abc'[i % 3]);
    e.tabIndex = i ? -1 : 0;
    e.style.cssText = 'left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px';
    wall.appendChild(e); return e;
  });
  stage.appendChild(cv); stage.appendChild(wall);
  box.appendChild(top); box.appendChild(stage); box.appendChild(el('p', 'gr-plq', T.plaque));
  root.appendChild(box);

  // ---------- state ----------
  const g = cv.getContext('2d');
  let m = 0, lock = 0, timer = 0, G = null, gp = null, sent = 0, raf = 0, last = 0, t0 = 0, shut = false;
  let glow = 0, shake = 0, lamp = calm ? 1 : 0;
  let won = 0, tries = 0, cool = 0, rest = 6000, coolTimer = 0;   // the pattern that opened it; guesses since the last pause
  const eye = { x: SW / 2, y: SH * 0.3, tx: SW / 2, ty: SH * 0.3 };
  const bits = [];
  const src = import.meta.url;
  const floorY = wy + wh;

  function loadGame() {
    return gp || (gp = import(new URL('game.js' + new URL(src).search, src).href).then(mod => { G = mod; mod.warm(); return mod; }));
  }
  function mark() { btn.forEach((e, i) => e.setAttribute('aria-pressed', m >> i & 1 ? 'true' : 'false')); bricks.forEach((b, i) => { b.to = m >> i & 1; }); }
  function reset() { m = 0; lock = 0; glow = 0; won = 0; clearTimeout(timer); mark(); }
  // Too many guesses: every brick comes back out, the lamp dips and the wall will not move for a while.
  // Each pause is twice the last, up to a minute. It makes trying every pattern by hand a slow job.
  function settle() {
    reset(); lock = 1; cool = 1; tries = 0; shake = 1;
    coolTimer = setTimeout(() => { cool = 0; lock = 0; }, rest);
    rest = Math.min(60000, rest * 2);
  }

  function puff(b, out) {
    if (calm) return;
    const bx = wx + b.x, by = wy + b.y;
    for (let i = 0; i < 16; i++) {
      const side = i % 4, u = Math.random();
      const px = side === 0 ? bx + u * b.w : side === 1 ? bx + b.w : side === 2 ? bx + u * b.w : bx;
      const py = side === 0 ? by : side === 1 ? by + u * b.h : side === 2 ? by + b.h : by + u * b.h;
      bits.push({ k: 0, x: px, y: py, vx: (px - bx - b.w / 2) * 0.5 + (Math.random() - 0.5) * 20, vy: -8 - Math.random() * 22, r: 3 + Math.random() * 5, a: 0, life: 0, max: 0.7 + Math.random() * 0.6 });
    }
    for (let i = 0; i < (out ? 5 : 10); i++) {
      const px = bx + Math.random() * b.w, low = Math.random() < 0.6;
      bits.push({ k: 1, x: px, y: low ? by + b.h : by, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 90, r: 1 + Math.random() * 2.2, c: Math.random() < 0.5 ? '#B9AE98' : '#8E4A34', life: 0, max: 2.2, rest: 0 });
    }
  }

  function push(i) {
    if (lock) return;
    m ^= 1 << i; mark();
    const on = m >> i & 1;
    bricks[i].v += on ? 9 : -7; shake = Math.max(shake, on ? 1 : 0.6); puff(bricks[i], !on);
    clearTimeout(timer); timer = setTimeout(reset, 15000);
    if (G) G.brick(on);
    if (!sent) {
      sent = 1;
      try { if (!sessionStorage.getItem('gr:p')) { sessionStorage.setItem('gr:p', '1'); if (typeof gtag === 'function') gtag('event', 'egg_wall_push'); } } catch (e) {}
    }
    if (!sesame(m)) { if (++tries >= 8) settle(); return; }
    lock = 1; won = m; glow = 0.001; shake = 1.5; clearTimeout(timer);
    const go = mod => mod.open({ wall, reset: done, focus: key });
    if (G) return go(G);
    Promise.race([loadGame(), new Promise((_, no) => setTimeout(no, 3000))]).then(go).catch(() => { gp = null; reset(); });
  }

  // ---------- drawing ----------
  function quad(a, b, c, d, fill) { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fillStyle = fill; g.fill(); }
  function drawBrick(b, lit) {
    const X = wx + b.x, Y = wy + b.y, d = b.d || 0;
    if (Math.abs(d) < 0.004 && !b.hot && !lit) { g.drawImage(b.tex, X, Y, b.w, b.h); return; }
    // The face slides back toward the point the eye is looking at, so the sides of the hole come into view.
    const s = 1 / (1 + d * 0.15), ex = X + b.w / 2 + (eye.x - X - b.w / 2) * 0.3, ey = Y + b.h / 2 + (eye.y - Y - b.h / 2) * 0.3 - b.h * 0.25;
    const x0 = ex + (X - ex) * s, y0 = ey + (Y - ey) * s, x1 = ex + (X + b.w - ex) * s, y1 = ey + (Y + b.h - ey) * s;
    if (d > 0.004) {
      g.fillStyle = '#120a07'; g.fillRect(X, Y, b.w, b.h);
      const L = lit ? glow : 0, mix = (c, k) => 'rgb(' + c.map((v, n) => Math.round(v * k + [232, 255, 58][n] * L * 0.9)) + ')';
      quad([X, Y], [X + b.w, Y], [x1, y0], [x0, y0], mix([44, 24, 18], 1 - L));
      quad([X, Y], [x0, y0], [x0, y1], [X, Y + b.h], mix([62, 34, 25], 1 - L));
      quad([X + b.w, Y], [X + b.w, Y + b.h], [x1, y1], [x1, y0], mix([118, 74, 54], 1 - L));
      quad([X, Y + b.h], [x0, y1], [x1, y1], [X + b.w, Y + b.h], mix([150, 98, 72], 1 - L));
    }
    g.drawImage(b.tex, x0, y0, x1 - x0, y1 - y0);
    if (d > 0.004) {
      const k = Math.min(1, d);
      g.fillStyle = 'rgba(8,4,2,' + (0.3 * k) + ')'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      let sh = g.createLinearGradient(0, y0, 0, y0 + Math.min(y1 - y0, 4 + 16 * k));
      sh.addColorStop(0, 'rgba(0,0,0,' + 0.6 * k + ')'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      sh = g.createLinearGradient(x0, 0, x0 + Math.min(x1 - x0, 3 + 12 * k), 0);
      sh.addColorStop(0, 'rgba(0,0,0,' + 0.45 * k + ')'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    } else if (d < -0.004) {
      g.fillStyle = 'rgba(255,240,220,' + Math.min(0.16, -d * 0.5) + ')'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (b.hot > 0.01) { g.fillStyle = 'rgba(255,236,210,' + 0.09 * b.hot + ')'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    if (lit && glow) { g.fillStyle = 'rgba(232,255,58,' + 0.5 * glow + ')'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
  }

  function draw(t) {
    const sx = shake ? Math.sin(t * 95) * 2.4 * shake : 0, sy = shake ? Math.cos(t * 83) * 1.6 * shake : 0;
    g.setTransform(p, 0, 0, p, 0, 0);
    // the gallery: a dark wall, a cone of light, a plinth
    let gr = g.createLinearGradient(0, 0, 0, SH); gr.addColorStop(0, '#0C1A14'); gr.addColorStop(1, '#070F0C');
    g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
    g.save(); g.globalAlpha = lamp; g.globalCompositeOperation = 'lighter';
    gr = g.createRadialGradient(SW / 2, -SH * 0.25, 4, SW / 2, -SH * 0.25, SH * 1.25);
    gr.addColorStop(0, 'rgba(255,236,196,.42)'); gr.addColorStop(0.45, 'rgba(255,236,196,.13)'); gr.addColorStop(1, 'rgba(255,236,196,0)');
    g.fillStyle = gr; g.fillRect(0, 0, SW, floorY);
    g.restore();
    gr = g.createLinearGradient(0, floorY, 0, SH); gr.addColorStop(0, '#3B4B43'); gr.addColorStop(0.12, '#27352E'); gr.addColorStop(1, '#141D19');
    g.fillStyle = gr; g.fillRect(0, floorY, SW, PLINTH);
    g.fillStyle = 'rgba(255,255,255,' + 0.16 * lamp + ')'; g.fillRect(0, floorY, SW, 1);
    gr = g.createRadialGradient(SW / 2, floorY + 3, 2, SW / 2, floorY + 3, ww * 0.62); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(0, floorY + 3); g.scale(1, 0.09); g.translate(0, -(floorY + 3)); g.fillStyle = gr; g.fillRect(0, floorY - 200, SW, 400); g.restore();

    g.save(); g.translate(sx, sy);
    g.drawImage(bed, wx, wy, ww, wh);
    halves.forEach(b => drawBrick(b, false));
    bricks.forEach((b, i) => drawBrick(b, won >> i & 1));
    // warm light from the lamp across the brickwork, following the eye a little
    g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip(); g.globalCompositeOperation = 'overlay';
    gr = g.createRadialGradient(eye.x, wy + (eye.y - wy) * 0.6, 4, eye.x, wy + wh * 0.3, ww * 0.75);
    gr.addColorStop(0, 'rgba(255,244,214,' + 0.5 * lamp + ')'); gr.addColorStop(0.5, 'rgba(255,244,214,' + 0.12 * lamp + ')'); gr.addColorStop(1, 'rgba(0,0,0,.34)');
    g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
    g.restore();
    if (glow) {
      g.save(); g.globalCompositeOperation = 'lighter';
      bricks.forEach((b, i) => {
        if (!(won >> i & 1)) return;
        const cx = wx + b.x + b.w / 2, cy = wy + b.y + b.h / 2, R = b.w * (0.9 + 0.5 * glow);
        const q = g.createRadialGradient(cx, cy, 2, cx, cy, R); q.addColorStop(0, 'rgba(232,255,58,' + 0.55 * glow + ')'); q.addColorStop(1, 'rgba(232,255,58,0)');
        g.fillStyle = q; g.fillRect(cx - R, cy - R, R * 2, R * 2);
      });
      g.restore();
    }
    g.restore();

    // dust, crumbs and motes
    for (const b of bits) {
      if (b.k === 0) {
        const q = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r); q.addColorStop(0, 'rgba(214,200,176,' + b.a + ')'); q.addColorStop(1, 'rgba(214,200,176,0)');
        g.fillStyle = q; g.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      } else if (b.k === 1) {
        g.globalAlpha = Math.min(1, (b.max - b.life) * 2); g.fillStyle = b.c; g.fillRect(b.x, b.y, b.r, b.r); g.globalAlpha = 1;
      } else {
        g.fillStyle = 'rgba(255,240,205,' + b.a * lamp + ')'; g.fillRect(b.x, b.y, 1.3, 1.3);
      }
    }
    // the lamp itself: everything outside its pool falls away
    g.save(); g.globalCompositeOperation = 'multiply';
    const dim = Math.round(40 + 215 * lamp);
    gr = g.createRadialGradient(SW / 2, wy + wh * 0.35, ww * 0.2, SW / 2, wy + wh * 0.4, SW * 0.78);
    gr.addColorStop(0, 'rgb(' + dim + ',' + dim + ',' + dim + ')'); gr.addColorStop(1, 'rgb(' + Math.round(dim * 0.42) + ',' + Math.round(dim * 0.45) + ',' + Math.round(dim * 0.5) + ')');
    g.fillStyle = gr; g.fillRect(0, 0, SW, SH);
    g.restore();
  }

  function step(dt, t) {
    let busy = false;
    for (const b of bricks) {
      if (calm) { b.d = b.to; continue; }
      if (b.wait > 0) { b.wait -= dt; busy = true; continue; }
      const a = (b.to - b.d) * 520 - b.v * 24;
      b.v += a * dt; b.d += b.v * dt;
      if (Math.abs(b.v) > 0.003 || Math.abs(b.to - b.d) > 0.002) busy = true; else { b.d = b.to; b.v = 0; }
    }
    bricks.forEach(b => { b.hot += ((b.over ? 1 : 0) - b.hot) * Math.min(1, dt * 14); if (b.hot > 0.01 && b.hot < 0.99) busy = true; });
    shake = shake > 0.02 ? shake * Math.pow(0.0006, dt) : 0;
    if (glow) glow = Math.min(1, glow + dt * 3.2);
    if (!calm) {
      // the lamp catches twice before it holds
      lamp = t < 0.1 ? 0 : t < 0.16 ? 0.7 : t < 0.24 ? 0.08 : t < 0.3 ? 0.9 : t < 0.38 ? 0.35 : Math.min(1, 0.6 + (t - 0.38) * 2);
      if (cool) lamp *= 0.42 + 0.06 * Math.sin(t * 40);
      eye.x += (eye.tx - eye.x) * Math.min(1, dt * 7); eye.y += (eye.ty - eye.y) * Math.min(1, dt * 7);
      if (Math.random() < dt * 5 && bits.length < 90) bits.push({ k: 2, x: SW * (0.2 + Math.random() * 0.6), y: Math.random() * floorY, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 5, a: 0, life: 0, max: 3 + Math.random() * 3 });
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]; b.life += dt;
      if (b.life >= b.max) { bits.splice(i, 1); continue; }
      const f = b.life / b.max;
      if (b.k === 0) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - dt * 2.5; b.vy = b.vy * (1 - dt * 2) + 14 * dt; b.r += dt * 16; b.a = 0.34 * Math.sin(Math.PI * Math.min(1, f * 1.15)); }
      else if (b.k === 1) {
        if (!b.rest) { b.vy += 620 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > floorY - b.r) { b.y = floorY - b.r; if (b.vy > 60) { b.vy *= -0.32; b.vx *= 0.5; } else b.rest = 1; } }
      } else { b.x += b.vx * dt; b.y += b.vy * dt; b.a = 0.4 * Math.sin(Math.PI * f); }
    }
    return busy;
  }

  function frame(now) {
    if (shut) return;
    raf = requestAnimationFrame(frame);
    if (!t0) { t0 = now; last = now; }
    if (root.style.visibility === 'hidden') { last = now; return; }   // the game has covered the page
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    step(dt, (now - t0) / 1000);
    draw((now - t0) / 1000);
  }

  // ---------- input ----------
  const offs = [];
  const on = (t, n, f, o) => { t.addEventListener(n, f, o); offs.push(() => t.removeEventListener(n, f, o)); };
  btn.forEach((e, i) => {
    on(e, 'click', () => push(i));
    on(e, 'pointerenter', () => { bricks[i].over = 1; });
    on(e, 'pointerleave', () => { bricks[i].over = 0; });
    on(e, 'keydown', (k) => {
      const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[k.key]; if (!d) return;
      const n = i + d; k.preventDefault();
      if (n < 0 || n > 8 || (d * d === 1 && (n / 3 | 0) !== (i / 3 | 0))) return;
      e.tabIndex = -1; btn[n].tabIndex = 0; btn[n].focus();
    });
  });
  on(stage, 'pointermove', (e) => { if (e.pointerType === 'touch') return; const r = stage.getBoundingClientRect(); eye.tx = e.clientX - r.left; eye.ty = e.clientY - r.top; });
  on(stage, 'pointerleave', () => { eye.tx = SW / 2; eye.ty = SH * 0.3; });
  on(x, 'click', () => done());
  on(root, 'pointerdown', (e) => { if (e.target === root) done(); });
  // Keys pressed inside the pop-up stop here, so the site's own shortcuts stay quiet while it is open.
  on(root, 'keydown', (e) => {
    e.stopPropagation();
    if (e.key !== 'Tab') return;
    const stops = [x, btn.filter(q => q.tabIndex === 0)[0] || btn[0]], at = stops.indexOf(document.activeElement);
    e.preventDefault(); stops[(at + (e.shiftKey ? stops.length - 1 : 1) + stops.length) % stops.length].focus();
  });
  on(window, 'keydown', (e) => {
    if (G && G.isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
    else if (!root.contains(e.target)) { e.stopPropagation(); btn[0].focus(); }
  }, true);
  on(window, 'resize', () => { if (!(G && G.isOpen()) && Math.abs(Math.max(264, Math.min(520, window.innerWidth - 58)) - SW) > 1) { done(); open(key); } });
  on(document, 'visibilitychange', () => { last = performance.now(); });

  // ---------- open and close ----------
  const de = document.documentElement, was = { o: de.style.overflow, p: de.style.paddingRight }, bar = window.innerWidth - de.clientWidth;
  const inerted = [];
  [].forEach.call(document.body.children, (c) => { if (!c.inert) { c.inert = true; inerted.push(c); } });
  de.style.overflow = 'hidden'; if (bar > 0) de.style.paddingRight = bar + 'px';
  document.head.appendChild(style); document.body.appendChild(root);
  if (calm) { step(0, 1); draw(1); }
  raf = requestAnimationFrame(frame);
  requestAnimationFrame(() => root.classList.add('in'));
  btn[0].focus({ preventScroll: true });
  loadGame().catch(() => { gp = null; });
  // Who has got through: the approved names from the visitors' book, under the plaque.
  import(new URL('brag.js' + new URL(src).search, src).href).then(mod => mod.roll(box)).catch(() => {});
  try { if (typeof gtag === 'function') gtag('event', 'egg_quest_open'); } catch (e) {}

  function done() {
    if (shut) return;
    shut = true; pop = null;
    cancelAnimationFrame(raf); clearTimeout(timer); clearTimeout(coolTimer);
    offs.forEach(f => f());
    root.remove(); style.remove();
    inerted.forEach(c => { c.inert = false; });
    de.style.overflow = was.o; de.style.paddingRight = was.p;
    if (key && key.focus) key.focus({ preventScroll: true });
  }
  pop = { close: done, state: () => ({ m, lock, lamp, cool, tries, depth: bricks.map(b => +b.d.toFixed(3)) }) };
}

export function close() { if (pop) pop.close(); }
export function peek() { return pop ? pop.state() : null; }
