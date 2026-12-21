// Guardrails: the simulation. No DOM, no clock, no randomness.
// Everything moves in whole pixels on a fixed 60 Hz step, so the same
// inputs on the same ticks always give the same result.
export const W = 320, H = 160, TILE = 8;
export const EMPTY = 0, HARD = 1, SOFT = 2, PLANK = 3;

const RATE = 60;      // steps per second
const WALK = 30;      // px per second
const FALL = 90;
const WORK = 8;       // digging and plank laying
const MAX_FALL = 64;  // a longer fall is a crash
const STEP = 3;       // height an agent steps up or down
const PLANKS = 40;    // longest bridge, px
const SHAFT = 10;     // shaft width, px
const POST_AHEAD = 4;
const POST_CLEAR = 6;
const POST_H = 10;

function box(map, ch) {
  let b = null;
  map.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] === ch) {
      if (!b) b = { x0: c, y0: r, x1: c, y1: r };
      b.x0 = Math.min(b.x0, c); b.x1 = Math.max(b.x1, c);
      b.y0 = Math.min(b.y0, r); b.y1 = Math.max(b.y1, r);
    }
  });
  return b && { x: b.x0 * TILE, y: b.y0 * TILE, w: (b.x1 - b.x0 + 1) * TILE, h: (b.y1 - b.y0 + 1) * TILE };
}

export function createSim(level) {
  const g = new Uint8Array(W * H);
  level.map.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const t = row[c] === '#' ? HARD : row[c] === ':' ? SOFT : EMPTY;
      if (t) for (let y = r * TILE; y < (r + 1) * TILE; y++) g.fill(t, y * W + c * TILE, y * W + (c + 1) * TILE);
    }
  });

  const s = {
    g, level, tick: 0, dirty: true, started: false, done: false, won: false,
    agents: [], posts: [], stock: Object.assign({}, level.stock),
    spawned: 0, shipped: 0, lost: 0, events: [], nextPost: 1,
    hatch: box(level.map, 'H'), exit: box(level.map, 'E'),
    total: level.agents, target: level.target, limit: level.seconds * RATE
  };

  const at = (x, y) => (x < 0 || x >= W || y < 0 || y >= H) ? EMPTY : g[y * W + x];
  const solid = (x, y) => at(x, y) !== EMPTY;
  const ev = (name, a) => s.events.push({ name, id: a ? a.id : 0 });
  const postAt = (x, y) => s.posts.some(p => p.x === x && Math.abs(p.y - y) < POST_H);

  function lose(a) { a.st = 'lost'; a.end = s.tick; a.armed = false; s.lost++; ev('lost', a); }
  function drop(a) { a.st = 'fall'; a.fall = 0; a.acc = 0; }

  function fallPx(a) {
    if (solid(a.x, a.y)) {
      if (a.fall > MAX_FALL) lose(a); else { a.st = 'walk'; a.fall = 0; a.acc = 0; }
      return;
    }
    a.y++; a.fall++;
    if (a.y > H + 10) lose(a);
  }

  function walkPx(a) {
    // The ground can be dug out from under a walker.
    if (!solid(a.x, a.y)) {
      let k = 1; while (k <= STEP && !solid(a.x, a.y + k)) k++;
      if (k > STEP) return drop(a);
      a.y += k;
    }
    const nx = a.x + a.dir;
    if (nx < 3 || nx > W - 4 || postAt(nx, a.y)) { a.dir = -a.dir; return; }
    if (solid(nx, a.y - 1)) {
      let k = 1; while (k <= STEP && solid(nx, a.y - 1 - k)) k++;
      if (k > STEP) { a.dir = -a.dir; return; }
      a.x = nx; a.y -= k;
    } else {
      let k = 0; while (k <= STEP && !solid(nx, a.y + k)) k++;
      if (k > STEP) {
        if (a.armed) { a.armed = false; a.st = 'bridge'; a.planks = 0; a.acc = 0; return; }
        a.x = nx; return drop(a);
      }
      a.x = nx; a.y += k;
    }
    const e = s.exit;
    if (e && a.x >= e.x + 2 && a.x < e.x + e.w - 2 && a.y > e.y && a.y <= e.y + e.h) {
      a.st = 'ship'; a.end = s.tick; a.armed = false; s.shipped++; ev('shipped', a);
    }
  }

  function digPx(a) {
    if (at(a.x, a.y) !== SOFT) { a.st = 'walk'; a.acc = 0; return; }
    for (let x = a.x - SHAFT / 2; x < a.x + SHAFT / 2; x++) if (at(x, a.y) === SOFT) g[a.y * W + x] = EMPTY;
    a.y++; s.dirty = true;
    if (!solid(a.x, a.y)) drop(a);
  }

  function bridgePx(a) {
    const nx = a.x + a.dir;
    let ground = false;
    for (let k = -1; k <= STEP; k++) if (solid(nx, a.y + k)) ground = true;
    if (ground || a.planks >= PLANKS || nx < 3 || nx > W - 4) { a.st = 'walk'; a.acc = 0; return; }
    g[a.y * W + nx] = PLANK;
    if (a.y + 1 < H && !solid(nx, a.y + 1)) g[(a.y + 1) * W + nx] = PLANK;
    a.x = nx; a.planks++; s.dirty = true;
    if (a.planks % 4 === 1) ev('plank', a);
  }

  const SPEED = { fall: FALL, walk: WALK, dig: WORK, bridge: WORK };
  const MOVE = { fall: fallPx, walk: walkPx, dig: digPx, bridge: bridgePx };

  s.inPlay = () => (s.total - s.spawned) + s.agents.filter(a => a.st !== 'ship' && a.st !== 'lost').length;

  s.start = () => { s.started = true; };

  s.step = () => {
    if (!s.started || s.done) return;
    if (s.spawned < s.total && s.tick % level.gap === 0) {
      const h = s.hatch;
      s.agents.push({ id: ++s.spawned, x: h.x + h.w / 2, y: h.y + h.h, dir: 1, st: 'fall', fall: 0, acc: 0, armed: false, planks: 0, end: 0 });
      ev('hatch', s.agents[s.agents.length - 1]);
    }
    for (const a of s.agents) {
      const v = SPEED[a.st];
      if (!v) continue;
      a.acc += v;
      // The state can change inside the loop, so look it up each pixel.
      while (a.acc >= RATE && MOVE[a.st]) { a.acc -= RATE; MOVE[a.st](a); }
    }
    s.tick++;
    if (s.inPlay() === 0 || s.tick >= s.limit) {
      s.done = true; s.won = s.shipped >= s.target;
      ev(s.won ? 'win' : 'lose');
    }
  };

  // tool: 'dive' | 'work' | 'rail'. Returns true when the tool was used.
  s.assign = (tool, id) => {
    const a = s.agents.find(q => q.id === id);
    const no = () => { ev('refuse', a); return false; };
    if (!a || a.st !== 'walk' || !(s.stock[tool] > 0) || s.done) return no();
    if (tool === 'dive') {
      if (at(a.x, a.y) !== SOFT) return no();
      a.st = 'dig'; a.acc = 0; a.armed = false;
    } else if (tool === 'work') {
      if (a.armed) return no();
      a.armed = true;
    } else if (tool === 'rail') {
      const px = a.x + a.dir * POST_AHEAD;
      if (solid(px, a.y - STEP - 1)) return no();
      for (let x = px - POST_CLEAR; x <= px + POST_CLEAR; x++) {
        let ground = false;
        for (let k = -STEP; k <= STEP; k++) if (solid(x, a.y + k)) ground = true;
        if (!ground) return no();
      }
      if (s.posts.some(p => Math.abs(p.x - px) <= POST_CLEAR && Math.abs(p.y - a.y) < POST_H)) return no();
      s.posts.push({ id: s.nextPost++, x: px, y: a.y });
      a.dir = -a.dir;
    } else return no();
    s.stock[tool]--;
    ev(tool === 'rail' ? 'post' : 'assign', a);
    return true;
  };

  s.lift = (id) => {
    const i = s.posts.findIndex(p => p.id === id);
    if (i < 0 || s.done) return false;
    s.posts.splice(i, 1); ev('post');
    return true;
  };

  s.at = at;
  return s;
}
