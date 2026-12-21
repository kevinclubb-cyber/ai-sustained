// Guardrails: the takeover. Unlock, the stray agent, the tunnel, the breakthrough.
// Runs once per solve, in under five seconds, and can be skipped.
import { drawBot, wallBrick, brickPx, hash, PAL } from './art.js';
import * as audio from './audio.js?v=3';

const T_ROBOT = 400, T_SWALLOW = 1000, T_FULL = 1420, T_TUNNEL = 1600, T_BREAK = 3300, T_END = 4900;
const DARK = '#07150F';
const SPEED = 0.34;          // tunnel scroll, px per ms
const U = window.innerWidth > 700 ? 3 : 2;   // size of one robot unit on screen, px
const MAX_RUBBLE = 150;

const clamp = (p) => p < 0 ? 0 : p > 1 ? 1 : p;
const ease = (p) => { p = clamp(p); return p * p * (3 - 2 * p); };
const out3 = (p) => 1 - Math.pow(1 - clamp(p), 3);

export function runIntro({ wall, ov, reduced, swallow, covered, target, reveal, done }) {
  const bricks = [].slice.call(wall.querySelectorAll('button'));
  const lit = bricks.filter(b => b.getAttribute('aria-pressed') === 'true');
  const t0 = performance.now();
  let raf = 0, over = false, swallowed = false, isCovered = false, pushing = false, journey = false;
  let bot = null, cv = null, ctx = null, geo = null, strip = null, said = {}, rubble = null;
  const timers = [];

  // The pop-up wall (wall.js) lights its own bricks.
  const own = !!wall.dataset.own;
  if (!own) lit.forEach(b => { b.style.background = PAL.lime; b.style.boxShadow = '0 0 16px 3px ' + PAL.lime; b.style.filter = 'none'; });
  audio.stop('brick'); audio.play('unlock');

  function tidy() {
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    audio.loop('push_loop', false);
    lit.forEach(b => { b.style.background = ''; b.style.boxShadow = ''; b.style.filter = ''; });
    wall.style.transform = '';
    if (bot) bot.remove();
    if (cv) cv.remove();
  }
  function finish(skipped) {
    if (over) return;
    over = true;
    if (skipped) audio.stop('tunnel_journey');
    if (!swallowed) { swallowed = true; swallow(); }
    if (!isCovered) { isCovered = true; covered(); }
    reveal(1);
    tidy();
    done();
  }
  function stop() { if (!over) { over = true; audio.stop('tunnel_journey'); tidy(); } }

  if (reduced) {
    swallowed = isCovered = true; swallow(); covered(); reveal(1);
    ov.style.opacity = '0';
    ov.style.transition = 'opacity .4s linear';
    requestAnimationFrame(() => { ov.style.opacity = '1'; });
    timers.push(setTimeout(() => { ov.style.transition = ''; ov.style.opacity = ''; finish(); }, 420));
    return { skip: () => finish(true), stop };
  }

  function makeBot() {
    const r = wall.getBoundingClientRect();
    const travel = Math.max(0, Math.min(70, r.left - 22 * U - 4));
    bot = document.createElement('canvas');
    bot.width = travel + 22 * U; bot.height = 27 * U;
    bot.setAttribute('aria-hidden', 'true');
    bot.style.cssText = 'position:absolute;z-index:2147482000;pointer-events:none;left:' +
      (r.left + window.scrollX - bot.width + U) + 'px;top:' + (r.bottom + window.scrollY - bot.height) + 'px;width:' +
      bot.width + 'px;height:' + bot.height + 'px';
    bot.travel = travel;
    document.body.appendChild(bot);
  }

  function measure() {
    const r = wall.getBoundingClientRect();
    const vw = ov.clientWidth, vh = ov.clientHeight;
    const floor = Math.round(vh * 0.62);
    const band = Math.round(Math.max(r.height * 1.9, Math.min(vh * 0.5, 300)));
    geo = {
      vw, vh, floor, band, top: floor - band, x0: r.left, y0: r.top, w: r.width, h: r.height,
      x1: Math.round(vw * 0.46 - r.width / 2), y1: floor - r.height,
      cells: bricks.map(b => { const q = b.getBoundingClientRect(); return { x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height, lit: lit.indexOf(b) >= 0 }; }),
      block: vw > 900 ? 24 : 16
    };
    cv = document.createElement('canvas');
    cv.className = 'gr-intro'; cv.width = vw; cv.height = vh;
    cv.setAttribute('aria-hidden', 'true');
    ov.appendChild(cv);
    ctx = cv.getContext('2d');
    // The tunnel lining, painted once: the game's own bricks in shadow.
    strip = document.createElement('canvas'); strip.width = 96; strip.height = band + 48;
    const sc = strip.getContext('2d'), img = sc.createImageData(strip.width, strip.height), d = img.data;
    for (let y = 0; y < strip.height; y++) for (let x = 0; x < 96; x++) {
      const c = brickPx(x >> 1, y >> 1), o = (y * 96 + x) * 4;
      const k = 0.30 + 0.16 * Math.sin(y / strip.height * Math.PI);
      d[o] = c[0] * k * 0.7 + 4; d[o + 1] = c[1] * k * 0.9 + 14; d[o + 2] = c[2] * k * 0.9 + 10; d[o + 3] = 255;
    }
    sc.putImageData(img, 0, 0);
    // Rubble: every brick breaks into chunks that fly out from the middle of the wall.
    rubble = [];
    geo.cells.forEach((c, i) => {
      const n = 4, q = c.w / n;
      for (let j = 0; j < n * n && rubble.length < MAX_RUBBLE; j++) {
        const big = j % 5 === 0;
        const ox = c.x + (j % n) * q, oy = c.y + ((j / n) | 0) * q;
        const ang = Math.atan2(oy - r.height / 2, ox - r.width / 2) + (hash(i, j) - 0.5) * 1.2;
        const sp = 260 + hash(j, i + 50) * 620;
        rubble.push({ x: ox, y: oy, s: big ? q * 1.6 : q * (0.5 + hash(i + 9, j) * 0.6), vx: Math.cos(ang) * sp + 120, vy: Math.sin(ang) * sp - 260, rot: (hash(i, j + 7) - 0.5) * 14, lit: c.lit, tone: (hash(j, i) * 3) | 0 });
      }
    });
  }

  function drawWall(x, y) {
    ctx.fillStyle = PAL.mortar; ctx.fillRect(x, y, geo.w, geo.h);
    ctx.fillStyle = PAL.ivory; ctx.fillRect(x, y, geo.w, 4);
    ctx.fillStyle = PAL.lime; ctx.fillRect(x, y + 4, geo.w, 1);
    for (const c of geo.cells) wallBrick(ctx, x + c.x, y + c.y, c.w, c.h, c.lit);
  }

  function drawTunnel(cam, t) {
    const { vw, vh, floor, band, top } = geo;
    ctx.fillStyle = DARK; ctx.fillRect(0, 0, vw, vh);
    // rock above and below the bore: the same bricks, almost lost in the dark
    ctx.globalAlpha *= 0.32;
    for (let y = top - 26 - strip.height; y > -strip.height; y -= strip.height)
      for (let x = -((cam * 0.45) % 96); x < vw; x += 96) ctx.drawImage(strip, Math.round(x), y);
    for (let y = floor + 54; y < vh; y += strip.height)
      for (let x = -(cam % 96); x < vw; x += 96) ctx.drawImage(strip, Math.round(x), y);
    ctx.globalAlpha /= 0.32;
    // far wall, slow
    for (let x = -((cam * 0.45) % 96); x < vw; x += 96) ctx.drawImage(strip, Math.round(x), top);
    // ceiling and its pipes
    ctx.fillStyle = '#0B1F17'; ctx.fillRect(0, top - 26, vw, 30);
    ctx.fillStyle = PAL.steelD; ctx.fillRect(0, top + 8, vw, 6);
    ctx.fillStyle = '#7B8A83'; ctx.fillRect(0, top + 8, vw, 2);
    ctx.fillStyle = '#34423C'; ctx.fillRect(0, top + 18, vw, 4);
    for (let x = -(cam % 130); x < vw; x += 130) { ctx.fillStyle = PAL.ink; ctx.fillRect(Math.round(x), top + 6, 6, 10); ctx.fillStyle = PAL.steel; ctx.fillRect(Math.round(x) + 1, top + 6, 2, 10); }
    // floor: slabs, two rails and their sleepers
    ctx.fillStyle = '#1A130F'; ctx.fillRect(0, floor, vw, vh - floor);
    for (let x = -((cam) % 96); x < vw; x += 96) ctx.drawImage(strip, 0, 0, 96, 40, Math.round(x), floor + 14, 96, 40);
    ctx.fillStyle = PAL.shade; ctx.fillRect(0, floor, vw, 3);
    ctx.fillStyle = '#6E6956'; ctx.fillRect(0, floor + 3, vw, 3);
    ctx.fillStyle = '#2A2019'; ctx.fillRect(0, floor + 6, vw, 8);
    for (let x = -(cam % 34); x < vw; x += 34) { ctx.fillStyle = PAL.woodD; ctx.fillRect(Math.round(x), floor + 6, 12, 6); ctx.fillStyle = PAL.wood; ctx.fillRect(Math.round(x), floor + 6, 12, 2); }
    ctx.fillStyle = PAL.steel; ctx.fillRect(0, floor + 7, vw, 2);
    // lamps, with a cone of light under each
    for (let x = -(cam % 300) + 150; x < vw + 80; x += 300) {
      const lx = Math.round(x);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(232,255,58,' + (0.022 + i * 0.01) + ')'; ctx.fillRect(lx - 70 + i * 16, top + 34, 168 - i * 32, band - 34); }
      ctx.fillStyle = 'rgba(232,255,58,.10)'; ctx.fillRect(lx - 40, floor, 108, 6);
      ctx.fillStyle = PAL.ink; ctx.fillRect(lx + 12, top + 14, 4, 10);
      ctx.fillStyle = PAL.steelD; ctx.fillRect(lx - 2, top + 22, 32, 6);
      ctx.fillStyle = PAL.lime; ctx.fillRect(lx + 2, top + 28, 24, 6);
      ctx.fillStyle = '#F6FFA6'; ctx.fillRect(lx + 6, top + 28, 16, 2);
    }
    // near arches, fast
    for (let x = -((cam * 1.35) % 420) + 300; x < vw + 60; x += 420) {
      const ax = Math.round(x);
      ctx.fillStyle = '#050D0A'; ctx.fillRect(ax, top - 26, 34, band + 26);
      ctx.fillStyle = '#12261D'; ctx.fillRect(ax, top - 26, 4, band + 26);
      ctx.fillStyle = '#050D0A'; ctx.fillRect(ax - 22, top - 26, 78, 22); ctx.fillRect(ax - 10, top - 4, 54, 12);
      ctx.fillStyle = PAL.lime; ctx.fillRect(ax + 12, top + 40, 10, 3); ctx.fillStyle = PAL.ink; ctx.fillRect(ax + 12, top + 43, 10, 3);
    }
    // daylight at the far end
    if (t > T_BREAK - 800) {
      const p = clamp((t - (T_BREAK - 800)) / 800);
      const edge = vw - Math.floor(p * p * (vw - (geo.x1 + geo.w + 10)) / 8) * 8;
      for (let i = 4; i >= 1; i--) { ctx.fillStyle = 'rgba(242,236,217,' + (0.09 * (5 - i)) + ')'; ctx.fillRect(edge - i * 28, top - 26, vw, band + 40); }
      ctx.fillStyle = '#FFFBEA'; ctx.fillRect(edge, top - 26, vw - edge, band + 40);
      ctx.fillStyle = 'rgba(242,236,217,.25)'; ctx.fillRect(Math.max(0, edge - 220), floor, 220, 6);
    }
    // the dark closes in at the sides
    for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(7,21,15,' + (0.5 - i * 0.1) + ')'; ctx.fillRect(i * 26, 0, 26, vh); }
  }

  function drawSparks(t, x, y) {
    for (let i = 0; i < 14; i++) {
      const life = ((t * (0.6 + hash(i, 3) * 0.8) + hash(i, 4) * 400) % 400) / 400;
      const sx = x - life * (40 + hash(i, 5) * 90), sy = y - Math.sin(life * Math.PI) * (10 + hash(i, 6) * 34);
      ctx.fillStyle = life < 0.3 ? '#FFF6C8' : life < 0.6 ? PAL.amber : '#A3200C';
      const s = life < 0.5 ? 4 : 2;
      ctx.fillRect(Math.round(sx / 2) * 2, Math.round(sy / 2) * 2, s, s);
    }
    for (let i = 0; i < 5; i++) {
      const life = ((t * 0.5 + i * 97) % 500) / 500, s = 6 + life * 14;
      ctx.fillStyle = 'rgba(196,188,160,' + (0.28 * (1 - life)) + ')';
      ctx.fillRect(Math.round(x - 30 - geo.w * 0 - life * 60 - i * 8), Math.round(y - 4 - s - life * 10), Math.round(s), Math.round(s));
    }
  }

  function drawMouth(t) {
    const { vw, vh, block: B } = geo;
    const cx = geo.x0 + geo.w / 2, cy = geo.y0 + geo.h / 2;
    const p = clamp((t - T_SWALLOW) / (T_FULL - T_SWALLOW));
    const R = Math.floor((geo.w * 0.8 + p * p * (Math.hypot(vw, vh) - geo.w * 0.8)) / B) * B;
    for (let pass = 0; pass < 2; pass++) {
      const rr = pass ? R : R + B * 2;
      ctx.fillStyle = pass ? DARK : PAL.lime;
      for (let y = 0; y < vh; y += B) {
        const dy = y + B / 2 - cy;
        if (Math.abs(dy) >= rr) continue;
        const dx = Math.sqrt(rr * rr - dy * dy);
        const a = Math.floor((cx - dx) / B) * B, b = Math.ceil((cx + dx) / B) * B;
        if (pass) ctx.fillRect(a, y, b - a, B);
        else { ctx.fillRect(a, y, B / 2, B); ctx.fillRect(b - B / 2, y, B / 2, B); }
      }
    }
  }

  // Cut a stepped circle out of the tunnel so the level shows through, with a lime rim.
  function iris(u) {
    const { vw, vh } = geo, B = 12;
    const cx = geo.x1 + geo.w / 2, cy = geo.y1 + geo.h / 2;
    const R = Math.floor(out3(u / 950) * (Math.hypot(vw, vh) + 60) / B) * B;
    if (R <= 0) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    const rows = [];
    for (let y = 0; y < vh; y += B) {
      const dy = y + B / 2 - cy;
      if (Math.abs(dy) >= R) continue;
      const dx = Math.sqrt(R * R - dy * dy);
      const a = Math.floor((cx - dx) / B) * B, b = Math.ceil((cx + dx) / B) * B;
      ctx.fillRect(a, y, b - a, B); rows.push(y, a, b);
    }
    ctx.globalCompositeOperation = 'source-over';
    const fade = clamp(1 - u / 900);
    for (let i = 0; i < rows.length; i += 3) {
      ctx.fillStyle = 'rgba(232,255,58,' + fade + ')'; ctx.fillRect(rows[i + 1] - B, rows[i], B, B); ctx.fillRect(rows[i + 2], rows[i], B, B);
      ctx.fillStyle = 'rgba(255,251,234,' + fade * 0.6 + ')'; ctx.fillRect(rows[i + 1] - B * 2, rows[i], B, B); ctx.fillRect(rows[i + 2] + B, rows[i], B, B);
    }
  }

  function drawRubble(u) {
    const s = u / 1000, tones = [PAL.brick, PAL.brickB, PAL.brickBL];
    for (const p of rubble) {
      const x = geo.x1 + p.x + p.vx * s, y = geo.y1 + p.y + p.vy * s + 1500 * s * s;
      if (y > geo.vh + 40) continue;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(p.rot * s);
      const h = p.s * 0.6;
      ctx.fillStyle = p.lit ? PAL.lime : tones[p.tone]; ctx.fillRect(-p.s / 2, -h / 2, p.s, h);
      ctx.fillStyle = p.lit ? '#F6FFA6' : PAL.brickL; ctx.fillRect(-p.s / 2, -h / 2, p.s, 2);
      ctx.fillStyle = p.lit ? '#8FA01E' : PAL.brickD; ctx.fillRect(-p.s / 2, h / 2 - 2, p.s, 2);
      ctx.restore();
    }
    // dust rolling out from the break
    for (let i = 0; i < 12; i++) {
      const life = clamp(u / (500 + hash(i, 8) * 500));
      if (life >= 1) continue;
      const a = hash(i, 9) * Math.PI * 2, d = out3(life) * (80 + hash(i, 10) * 160), sz = Math.round(10 + life * 26);
      ctx.fillStyle = 'rgba(226,214,188,' + (0.5 * (1 - life)) + ')';
      ctx.fillRect(Math.round(geo.x1 + geo.w / 2 + Math.cos(a) * d - sz / 2), Math.round(geo.y1 + geo.h / 2 + Math.sin(a) * d * 0.6 - sz / 2), sz, sz);
    }
  }

  function cue(name, fn) { if (!said[name]) { said[name] = 1; fn(); } }

  function frame(now) {
    if (over) return;
    raf = requestAnimationFrame(frame);
    const t = now - t0, tick = (t / 16.7) | 0;

    if (t < T_ROBOT) {
      wall.style.transform = t < 300 ? 'translateX(' + (((t / 40) | 0) % 2 ? 2 : -2) + 'px)' : '';
      return;
    }
    if (t < T_SWALLOW) {
      wall.style.transform = '';
      cue('robot', () => { makeBot(); audio.play('robot'); });
      const c = bot.getContext('2d'), p = ease((t - T_ROBOT) / 480);
      c.clearRect(0, 0, bot.width, bot.height);
      drawBot(c, 9 * U + p * bot.travel, 27 * U, 1, p < 1 ? 'walk' : 'push', p < 1 ? tick : 0, U);
      return;
    }
    if (t >= T_END) return finish();

    cue('swallow', () => {
      if (!bot) makeBot();
      swallowed = true; swallow(); measure();
      bot.remove(); bot = null;
      journey = audio.has('tunnel_journey');
      audio.play(journey ? 'tunnel_journey' : 'tunnel_open');
    });
    const g = geo;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, g.vw, g.vh);
    const m = ease((t - (T_FULL - 100)) / (T_TUNNEL - T_FULL + 100));
    let wx = g.x0 + (g.x1 - g.x0) * m, wy = g.y0 + (g.y1 - g.y0) * m;
    const botX = () => Math.round(wx) - 12 * U, botY = () => Math.round(wy + g.h);

    if (t < T_FULL) {
      drawMouth(t);
    } else if (t < T_BREAK) {
      cue('covered', () => { isCovered = true; covered(); reveal(0); });
      const run = Math.max(0, t - T_TUNNEL);
      // ease into the run, then hold speed
      const cam = run < 300 ? run * run / 600 * SPEED : (run - 150) * SPEED;
      if (t >= T_TUNNEL) { const k = ((t / 50) | 0) % 2; ctx.translate(0, k); wx += ((t / 70) | 0) % 2; }
      drawTunnel(cam, t);
      if (t >= T_TUNNEL) {
        if (!pushing) { pushing = true; if (!journey) audio.loop('push_loop', true); }
        drawSparks(t, Math.round(wx) + 6, g.floor);
      }
    } else {
      const u = t - T_BREAK;
      cue('crumble', () => { audio.loop('push_loop', false); if (!journey) audio.play('crumble'); });
      reveal(clamp((u - 120) / 1150));
      // the impact shakes everything, then settles
      const shake = Math.max(0, 1 - u / 380) * 10;
      ctx.translate(Math.round((hash(tick, 1) - 0.5) * shake), Math.round((hash(tick, 2) - 0.5) * shake));
      if (u < 1000) { drawTunnel((T_BREAK - T_TUNNEL - 150) * SPEED, T_BREAK); iris(u); }
      drawRubble(u);
      // the robot cheers, then flies to the hatch and drops in
      const tg = target(), bx0 = g.x1 - 12 * U, by0 = g.y1 + g.h;
      if (u < 520) drawBot(ctx, bx0, by0, 1, 'cheer', tick, U);
      else {
        const p = ease((u - 520) / 880), unit = U + (Math.max(1, tg.u) - U) * p;
        const x = bx0 + (tg.x - bx0) * p, y = by0 + (tg.y + 27 * unit - by0) * p - Math.sin(p * Math.PI) * 120;
        if (u < 1500) {
          for (let i = 1; i <= 4; i++) {
            const q = ease((u - 520 - i * 40) / 880);
            ctx.fillStyle = 'rgba(232,255,58,' + (0.5 - i * 0.1) + ')';
            ctx.fillRect(Math.round(bx0 + (tg.x - bx0) * q) - 3, Math.round(by0 + (tg.y - by0) * q - Math.sin(q * Math.PI) * 120 - 14), 6, 6);
          }
          ctx.globalAlpha = clamp((1500 - u) / 100);
          drawBot(ctx, Math.round(x), Math.round(y), tg.x < bx0 ? -1 : 1, 'fall', tick, Math.max(1, Math.round(unit * 2) / 2));
          ctx.globalAlpha = 1;
        }
      }
      // a flash of daylight on impact
      if (u < 320) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(255,251,234,' + (1 - u / 320) + ')'; ctx.fillRect(0, 0, g.vw, g.vh); }
      return;
    }
    drawWall(Math.round(wx), Math.round(wy));
    drawBot(ctx, botX(), botY(), 1, 'push', t >= T_TUNNEL ? tick : 0, U);
  }
  raf = requestAnimationFrame(frame);

  return { skip: () => { if (swallowed) finish(true); }, stop };
}
