// Guardrails: every picture in the game, drawn in code. No image files.
// The simulation works in 320 x 160 logical pixels; the pictures are drawn at
// three times that (960 x 480), so one logical pixel is a 3 x 3 block of art.
import { W, H, HARD, SOFT, PLANK } from './sim.js';

export const R = 3;
export const PAL = {
  forest: '#1B4332', ivory: '#F2ECD9', lime: '#E8FF3A', deep: '#0F2A1F', red: '#E5484D',
  ink: '#0B1F17', shade: '#C4BCA0', white: '#FFFFFF', steel: '#8A9A93', steelD: '#51605A',
  amber: '#FF9B3D', wood: '#C8964F', woodD: '#7A5527', woodL: '#E2B36E',
  brick: '#B4553A', brickL: '#D07A5A', brickD: '#6B2E1F', brickB: '#A84A33', brickBL: '#C9694B', mortar: '#3A2A22',
  mud: '#6A4A2E'
};
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// A fixed scatter: the same picture every time, on every device.
export function hash(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177 | 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, cell) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy;
  const a = hash(gx, gy), b = hash(gx + 1, gy), c = hash(gx, gy + 1), d = hash(gx + 1, gy + 1);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// ---------- terrain ----------
const BRICKS = [
  [hex('#B4553A'), hex('#D07A5A'), hex('#8E3F2B')],
  [hex('#A84A33'), hex('#C2664A'), hex('#833826')],
  [hex('#C0603F'), hex('#DB8562'), hex('#96472E')],
  [hex('#9C4A3A'), hex('#B86652'), hex('#7A3729')]
];
const MORTAR = hex('#3A2A22'), CAP = hex('#F2ECD9'), CAP2 = hex('#C4BCA0'), CAP3 = hex('#2A1C16');
const MUD = [hex('#54391F'), hex('#6A4A2E'), hex('#7C5A38'), hex('#8E6A42')];
const MUD_WET = hex('#3B2714'), MUD_GLINT = hex('#A98656'), PEBBLE = hex('#B8AE96'), PEBBLE_D = hex('#8C846F');
const WOOD = hex('#C8964F'), WOOD_L = hex('#E2B36E'), WOOD_D = hex('#7A5527'), WOOD_S = hex('#4D3518');

// One brick course is 12 art pixels high, a brick 24 long, laid in running bond.
export function brickPx(X, Y) {
  const course = Math.floor(Y / 12), off = (course & 1) * 12;
  const bx = Math.floor((X + off) / 24), ix = (X + off) % 24, iy = Y % 12;
  if (ix === 0 || iy === 0) return MORTAR;
  const tone = BRICKS[(hash(bx, course) * 4) | 0];
  if (iy === 1 || ix === 1) return tone[1];
  if (iy === 11 || ix === 23) return tone[2];
  const s = hash(X + 911, Y + 577);
  return s < 0.05 ? tone[2] : s > 0.97 ? tone[1] : tone[0];
}
function mudPx(X, Y) {
  const n = noise(X, Y + noise(X, Y, 17) * 10, 9) * 0.7 + noise(X, Y, 4) * 0.3;
  const p = hash((X / 3) | 0, (Y / 3) | 0);
  if (p > 0.985) return (X % 3 === 0 || Y % 3 === 2) ? PEBBLE_D : PEBBLE;
  if (hash(X + 31, Y + 77) > 0.975) return MUD_GLINT;
  if (hash(X + 5, Y + 9) < 0.03) return MUD_WET;
  return MUD[n < 0.34 ? 0 : n < 0.55 ? 1 : n < 0.76 ? 2 : 3];
}

// Paint the whole ground into a 960 x 480 ImageData. Called only when the ground changes.
export function paintTerrain(img, g) {
  const d = img.data, w = W * R;
  for (let ly = 0; ly < H; ly++) for (let lx = 0; lx < W; lx++) {
    const t = g[ly * W + lx];
    const above = ly > 0 ? g[(ly - 1) * W + lx] : 0;
    for (let sy = 0; sy < R; sy++) for (let sx = 0; sx < R; sx++) {
      const X = lx * R + sx, Y = ly * R + sy, o = (Y * w + X) * 4;
      let c = null;
      if (t === HARD) {
        c = above === 0 ? (sy === 0 ? CAP : sy === 1 ? CAP2 : CAP3) : brickPx(X, Y);
      } else if (t === SOFT) {
        c = above === 0 ? (sy === 0 ? (hash(X, 3) > 0.7 ? MUD_GLINT : MUD[1]) : MUD_WET) : mudPx(X, Y);
      } else if (t === PLANK) {
        if (above !== PLANK) c = sy === 0 ? WOOD_L : (X % 12 === 0 ? WOOD_D : (X % 12 === 6 && sy === 1 ? WOOD_D : WOOD));
        else c = sy === 0 ? WOOD_D : (X % 12 < 2 ? WOOD_D : null);
        if (above === PLANK && !c) { d[o] = WOOD_S[0]; d[o + 1] = WOOD_S[1]; d[o + 2] = WOOD_S[2]; d[o + 3] = sy === 1 ? 150 : 60; continue; }
      }
      if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } else d[o + 3] = 0;
    }
  }
}

// ---------- backdrop ----------
// A dark machine room: a dithered fade, faint circuit traces and a few sleeping lights.
export const LEDS = [];
export function paintBackdrop(ctx) {
  const w = W * R, h = H * R;
  const top = hex('#18432F'), bot = hex('#0A1F17');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let p = y / h * 7;
    const band = Math.floor(p), f = p - band;
    const k = Math.min(7, band + (f > (((x & 3) + ((y & 3) * 2 % 4)) / 4 + 0.125) * 0.9 ? 1 : 0)) / 7;
    const o = (y * w + x) * 4;
    d[o] = top[0] + (bot[0] - top[0]) * k; d[o + 1] = top[1] + (bot[1] - top[1]) * k; d[o + 2] = top[2] + (bot[2] - top[2]) * k; d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  LEDS.length = 0;
  for (let i = 0; i < 26; i++) {
    let x = Math.floor(hash(i, 1) * 38) * 24 + 36, y = Math.floor(hash(i, 2) * 15) * 24 + 36;
    const a = 3 + Math.floor(hash(i, 3) * 6), b = 1 + Math.floor(hash(i, 4) * 4), up = hash(i, 5) > 0.5 ? 1 : -1;
    ctx.fillStyle = hash(i, 6) > 0.5 ? '#1D4C39' : '#16402F';
    ctx.fillRect(x, y, a * 24, 3);
    ctx.fillRect(x + a * 24 - 3, up > 0 ? y : y - b * 24, 3, b * 24 + 3);
    ctx.fillRect(x - 3, y - 3, 9, 9);
    const ex = x + a * 24 - 6, ey = y + up * b * 24 - 3;
    ctx.fillRect(ex, ey, 9, 9);
    ctx.fillStyle = '#0A1F17'; ctx.fillRect(x, y, 3, 3);
    if (i % 3 === 0) LEDS.push({ x: ex + 3, y: ey + 3, n: i });
  }
  // Distant vent grilles.
  for (let i = 0; i < 5; i++) {
    const x = 90 + i * 200 + Math.floor(hash(i, 9) * 60), y = 30 + Math.floor(hash(i, 8) * 200);
    ctx.fillStyle = '#123828'; ctx.fillRect(x, y, 42, 30);
    ctx.fillStyle = '#0C2A1E'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 3, y + 4 + k * 7, 36, 3);
  }
}
export function drawLeds(ctx, t) {
  for (const l of LEDS) {
    const on = ((t >> 5) + l.n * 7) % 9;
    ctx.fillStyle = on === 0 ? PAL.lime : on < 3 ? '#7E9A2E' : '#2B5B3B';
    ctx.fillRect(l.x, l.y, 3, 3);
  }
}

// ---------- the robot ----------
// 18 x 27 units. cx is the centre, fy the row its feet stand on, u the size of one unit.
// Poses: walk, fall, dig, lay, ship, lost, push, dust, cheer.
export function drawBot(ctx, cx, fy, dir, pose, t, u = 1) {
  const P = PAL;
  const r = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(cx + ((dir > 0 ? x : 18 - x - w) - 9) * u, fy + (y - 27) * u, w * u, h * u);
  };
  const lost = pose === 'lost';
  const BODY = lost ? '#E88A6E' : P.ivory, SH = lost ? '#B5533F' : P.shade, HI = lost ? '#FFC2A8' : P.white;
  const ph = (t >> 3) & 3;
  let by = 0, lean = 0, la = 0, lb = 0, ra = 0, rb = 0;   // bob, lean, leg x offsets, leg lifts
  if (pose === 'walk' || pose === 'lay' || pose === 'push') {
    la = ph === 0 ? 2 : ph === 2 ? -2 : 0; lb = -la;
    ra = ph === 1 ? 1 : 0; rb = ph === 3 ? 1 : 0; by = ph & 1;
  }
  if (pose === 'push') lean = 2;
  if (pose === 'dig') by = (t >> 1) & 1;
  if (pose === 'ship' || pose === 'cheer') by = -((t >> 2) & 1) * 2;
  if (pose === 'fall') { la = -1; lb = 1; }

  // legs or drill
  if (pose === 'dig') {
    r(5, 21 + by, 8, 2, P.steelD);
    const s = (t >> 1) & 1;
    r(6, 23 + by, 6, 1, s ? P.steel : P.white); r(7, 24 + by, 4, 1, s ? P.white : P.steel);
    r(8, 25 + by, 2, 1, s ? P.steel : P.lime); r(8, 26 + by, 1, 1, P.lime);
    const k = t % 6;
    r(2 - (k >> 1), 24 - k, 1, 1, PAL.mud); r(15 + (k >> 1), 25 - k, 1, 1, '#8E6A42'); r(13, 22 - (k >> 1), 1, 1, PAL.mud);
  } else {
    r(4 + la - (pose === 'push' ? 2 : 0), 22 - ra, 3, 3, P.steelD); r(3 + la - (pose === 'push' ? 2 : 0), 25 - ra, 5, 2, P.ink); r(3 + la - (pose === 'push' ? 2 : 0), 25 - ra, 5, 1, P.steel);
    r(11 + lb, 22 - rb, 3, 3, P.steelD); r(10 + lb, 25 - rb, 5, 2, P.ink); r(10 + lb, 25 - rb, 5, 1, P.steel);
  }
  // body
  const bx = lean >> 1;
  r(2 + bx, 14 + by, 14, 8, P.ink); r(3 + bx, 15 + by, 12, 6, BODY); r(3 + bx, 15 + by, 12, 1, HI); r(3 + bx, 20 + by, 12, 1, SH); r(14 + bx, 16 + by, 1, 4, SH);
  r(6 + bx, 16 + by, 6, 3, P.ink); r(7 + bx, 17 + by, 1, 1, lost ? P.red : P.lime); r(9 + bx, 17 + by, 1, 1, P.amber); r(10 + bx, 17 + by, 1, 1, (t >> 4) & 1 ? P.red : P.steelD);
  r(3 + bx, 21 + by, 2, 1, P.steelD); r(13 + bx, 21 + by, 2, 1, P.steelD);
  // arms
  const sw = (pose === 'walk') ? (ph === 0 ? 1 : ph === 2 ? -1 : 0) : 0;
  if (pose === 'fall' || pose === 'ship' || pose === 'cheer') {
    r(0, 9 + by, 2, 6, P.steel); r(0, 8 + by, 2, 1, P.ink); r(16, 9 + by, 2, 6, P.steel); r(16, 8 + by, 2, 1, P.ink);
  } else if (pose === 'push') {
    r(15 + bx, 15 + by, 5, 2, P.steel); r(15 + bx, 18 + by, 5, 2, P.steel); r(20 + bx, 14 + by, 1, 7, P.ink); r(0 + bx, 15 + by, 2, 4, P.steelD);
  } else if (pose === 'lay') {
    r(15, 16 + by, 4, 2, P.steel); r(0, 15 + by, 2, 5, P.steel);
    r(16, 19 + by + ((t >> 3) & 1), 7, 2, P.wood); r(16, 19 + by + ((t >> 3) & 1), 7, 1, P.woodL);
  } else if (pose === 'dust') {
    const k = (t >> 2) & 1;
    r(14, 15 + k * 2, 4, 2, P.steel); r(14, 19 - k * 2, 4, 2, P.steel); r(0, 15, 2, 5, P.steelD);
    r(19 + k, 14 + k * 3, 1, 1, P.shade); r(20 - k, 18 - k, 1, 1, P.shade); r(18, 12 + k * 2, 1, 1, P.shade);
  } else {
    r(0, 15 + by + sw, 2, 5, P.steel); r(0, 20 + by + sw, 2, 1, P.ink);
    r(16, 15 + by - sw, 2, 5, P.steel); r(16, 20 + by - sw, 2, 1, P.ink);
  }
  // neck and head
  r(7 + lean, 13 + by, 4, 1, P.steelD);
  r(3 + lean, 4 + by, 12, 9, P.ink); r(4 + lean, 5 + by, 10, 7, BODY); r(4 + lean, 5 + by, 10, 1, HI); r(4 + lean, 11 + by, 10, 1, SH);
  r(2 + lean, 7 + by, 1, 3, P.steel); r(15 + lean, 7 + by, 1, 3, P.steel);
  r(6 + lean, 6 + by, 9, 5, P.ink);
  if (lost) {
    r(7 + lean, 7 + by, 7, 3, '#5A1408');
    r(8 + lean, 7 + by, 1, 1, P.red); r(10 + lean, 7 + by, 1, 1, P.red); r(9 + lean, 8 + by, 1, 1, P.red); r(8 + lean, 9 + by, 1, 1, P.red); r(10 + lean, 9 + by, 1, 1, P.red);
    r(12 + lean, 8 + by, 2, 1, P.red);
    const k = t % 5; r(1 + k, 2 + k, 1, 1, P.amber); r(16 - k, 12 - k, 1, 1, P.lime); r(9, 1 - (k >> 1), 1, 1, P.amber);
  } else {
    r(7 + lean, 7 + by, 7, 3, P.lime); r(7 + lean, 7 + by, 7, 1, '#F6FFA6');
    if (pose === 'ship' || pose === 'cheer') { r(9 + lean, 8 + by, 1, 1, P.ink); r(8 + lean, 9 + by, 3, 1, P.ink); r(12 + lean, 8 + by, 1, 1, P.ink); r(11 + lean, 9 + by, 3, 1, P.ink); }
    else if ((t + cx * 7 | 0) % 180 < 6) { r(9 + lean, 9 + by, 2, 1, P.ink); r(12 + lean, 9 + by, 2, 1, P.ink); }
    else { r(9 + lean, 8 + by, 2, 2, P.ink); r(12 + lean, 8 + by, 2, 2, P.ink); }
  }
  // antenna
  r(8 + lean, 1 + by, 2, 3, P.steelD);
  r(7 + lean, 0 + by, 4, 2, lost ? P.red : ((t >> 4) & 1 ? P.lime : '#A9BD2B'));
}

// ---------- signs, doors, posts ----------
const FONT = {
  P: '11110100011000111110100001000010000', R: '11110100011000111110101001001010001',
  O: '01110100011000110001100011000101110', M: '10001110111010110101100011000110001',
  T: '11111001000010000100001000010000100', D: '11110100011000110001100011000111110',
  U: '10001100011000110001100011000101110', C: '01111100001000010000100001000001111',
  I: '11111001000010000100001000010011111', N: '10001110011010110101100111000110001'
};
export function text(ctx, str, x, y, s, colour) {
  ctx.fillStyle = colour;
  for (const ch of str) {
    const f = FONT[ch];
    if (f) for (let i = 0; i < 35; i++) if (f[i] === '1') ctx.fillRect(x + (i % 5) * s, y + ((i / 5) | 0) * s, s, s);
    x += 6 * s;
  }
}
export const textWidth = (str, s) => (str.length * 6 - 1) * s;

function sign(ctx, label, cx, y) {
  const w = textWidth(label, 2) + 12, x = Math.round(cx - w / 2);
  ctx.fillStyle = PAL.ink; ctx.fillRect(x, y, w, 22);
  ctx.fillStyle = PAL.lime; ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y + 20, w, 2); ctx.fillRect(x, y, 2, 22); ctx.fillRect(x + w - 2, y, 2, 22);
  ctx.fillStyle = PAL.steelD; ctx.fillRect(x + 3, y + 3, 1, 1); ctx.fillRect(x + w - 4, y + 3, 1, 1); ctx.fillRect(x + 3, y + 18, 1, 1); ctx.fillRect(x + w - 4, y + 18, 1, 1);
  text(ctx, label, x + 6, y + 4, 2, PAL.lime);
}

// The hatch the agents drop from: a hazard-striped frame with two open flaps.
export function hatch(ctx, b, t) {
  const x = b.x * R, y = b.y * R, w = b.w * R, h = b.h * R;
  sign(ctx, 'PROMPT', x + w / 2, Math.max(1, y - 23));
  ctx.fillStyle = PAL.ink; ctx.fillRect(x - 6, y, w + 12, h);
  for (let i = -6; i < w + 6; i += 6) { ctx.fillStyle = ((i / 6) & 1) ? PAL.lime : PAL.ink; ctx.fillRect(x + i, y, 6, 6); }
  ctx.fillStyle = PAL.steelD; ctx.fillRect(x - 6, y + 6, w + 12, 3);
  ctx.fillStyle = '#050D0A'; ctx.fillRect(x, y + 9, w, h - 9);
  ctx.fillStyle = PAL.steel; ctx.fillRect(x - 6, y + 9, 5, h + 6); ctx.fillRect(x + w + 1, y + 9, 5, h + 6);
  ctx.fillStyle = PAL.steelD; ctx.fillRect(x - 6, y + 9, 2, h + 6); ctx.fillRect(x + w + 4, y + 9, 2, h + 6);
  ctx.fillStyle = (t >> 4) & 1 ? PAL.amber : '#7A4A1E'; ctx.fillRect(x + w / 2 - 2, y + 11, 4, 3);
}

// Production: a lit doorway under its sign.
export function exitDoor(ctx, b, t) {
  const x = b.x * R, y = b.y * R, w = b.w * R, h = b.h * R;
  sign(ctx, 'PRODUCTION', x + w / 2, y - 30);
  ctx.fillStyle = PAL.steelD; ctx.fillRect(x - 5, y - 5, w + 10, h + 5);
  ctx.fillStyle = PAL.steel; ctx.fillRect(x - 5, y - 5, w + 10, 2); ctx.fillRect(x - 5, y - 5, 2, h + 5);
  ctx.fillStyle = '#0A1F17'; ctx.fillRect(x, y, w, h);
  const pulse = (t >> 3) % 6;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = 'rgba(232,255,58,' + (0.10 + i * 0.09) + ')';
    ctx.fillRect(x + i * 5, y + i * 6, w - i * 10, h - i * 6);
  }
  ctx.fillStyle = PAL.lime;
  for (let i = 0; i < 3; i++) { const yy = y + h - 9 - ((pulse * 3 + i * 14) % (h - 12)); ctx.fillRect(x + 9 + i * 12, yy, 3, 6); }
  ctx.fillStyle = (t >> 4) & 1 ? PAL.lime : '#7E9A2E'; ctx.fillRect(x + w / 2 - 3, y - 4, 6, 3);
}

// The post a Guardrail agent plants: a striped barrier with a warning lamp.
export function post(ctx, p, hot, t) {
  const x = p.x * R, y = p.y * R;
  if (hot) { ctx.fillStyle = PAL.ivory; ctx.fillRect(x - 5, y - 36, 13, 37); }
  ctx.fillStyle = PAL.ink; ctx.fillRect(x - 3, y - 34, 9, 34);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = (i & 1) ? PAL.ink : PAL.lime; ctx.fillRect(x - 1, y - 30 + i * 6, 5, 6); }
  ctx.fillStyle = PAL.steel; ctx.fillRect(x - 6, y - 3, 15, 3);
  ctx.fillStyle = PAL.steelD; ctx.fillRect(x - 9, y - 21, 21, 4);
  ctx.fillStyle = PAL.lime; ctx.fillRect(x - 9, y - 21, 6, 4); ctx.fillRect(x + 6, y - 21, 6, 4);
  ctx.fillStyle = (t >> 4) & 1 ? PAL.amber : '#7A4A1E'; ctx.fillRect(x - 1, y - 34, 5, 4);
}

// ---------- fire ----------
// The void is a bed of flame: heat rises from the bottom row, cools and drifts as it climbs.
const HEAT = ['#5A1408', '#7A1A08', '#A3200C', '#C2300F', '#D9401A', '#E85515', '#F26A1B', '#F88221', '#FF9B2E', '#FFB13A', '#FFC94A', '#FFDC6E', '#FFEB96', '#FFF6C8'].map(hex);
export function createFire() {
  const FW = 160, FH = 15, cell = 6;
  const buf = new Uint8Array(FW * FH);
  const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH;
  const c = cv.getContext('2d'), img = c.createImageData(FW, FH);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 8) / 16777216; };
  function step() {
    for (let x = 0; x < FW; x++) buf[(FH - 1) * FW + x] = 12 + ((rnd() * 3) | 0);
    for (let y = 1; y < FH; y++) for (let x = 0; x < FW; x++) {
      const v = buf[y * FW + x], k = (rnd() * 3) | 0;
      const to = (y - 1) * FW + ((x - k + 1 + FW) % FW);
      buf[to] = Math.max(0, v - ((rnd() * 3.7) | 0));
    }
    const d = img.data;
    for (let i = 0; i < FW * FH; i++) {
      const v = buf[i], o = i * 4;
      if (v === 0) { d[o + 3] = 0; continue; }
      const col = HEAT[Math.min(13, v - 1)];
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }
  for (let i = 0; i < 30; i++) step();
  return {
    step,
    draw(ctx, t) {
      const h = FH * cell, y = H * R - h;
      ctx.fillStyle = 'rgba(255,107,27,.05)'; ctx.fillRect(0, y - 36, W * R, 36 + h);
      ctx.fillStyle = 'rgba(255,107,27,.07)'; ctx.fillRect(0, y - 12, W * R, 12 + h);
      ctx.drawImage(cv, 0, y, FW * cell, h);
      for (let i = 0; i < 16; i++) {
        const life = (t * (1 + hash(i, 40)) + hash(i, 41) * 200) % 200;
        if (life > 120) continue;
        const ex = (hash(i, 42) * W * R + Math.sin((t + i * 40) / 23) * 14) | 0;
        ctx.fillStyle = life < 50 ? '#FFC94A' : life < 90 ? '#F26A1B' : '#A3200C';
        ctx.fillRect(ex - ex % 3, (H * R - 40 - life * 0.9) | 0, 3, 3);
      }
    }
  };
}

// ---------- the brick wall from the page, redrawn for the takeover ----------
// state: 0 raised, 1 pushed in and lit.
export function wallBrick(ctx, x, y, w, h, lit) {
  const P = PAL, m = Math.round(h / 2);
  if (!lit) { ctx.fillStyle = P.brickD; ctx.fillRect(x, y + 6, w, h); }
  ctx.fillStyle = lit ? P.lime : P.brick; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = lit ? '#F6FFA6' : P.brickL; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = lit ? '#D4EA2E' : P.brickB; ctx.fillRect(x, y + m, w, h - m);
  ctx.fillStyle = lit ? '#F6FFA6' : P.brickBL; ctx.fillRect(x, y + m + 1, w, 2);
  ctx.fillStyle = lit ? '#8FA01E' : P.mortar; ctx.fillRect(x, y + m - 1, w, 2); ctx.fillRect(x + Math.round(w / 2) - 1, y + m, 2, h - m);
}
