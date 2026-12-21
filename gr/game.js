// Guardrails: the overlay, the loop, input and the HUD.
// Loaded only after a brick has been pushed. Closing it leaves the page as it was.
import { createSim, W, H } from './sim.js';
import level from './level01.js';
import * as art from './art.js';
const R = art.R;
import * as audio from './audio.js?v=6';
import { TAKEOVER, TRACKS, READY, CUES } from './audio/manifest.js';
import { strings } from './strings.js';
import { runIntro } from './intro.js?v=6';

const STEP_MS = 1000 / 60;
const PICK = 14;
const BEST = 'gr:best';
const TOOLS = ['dive', 'work', 'rail'];
let live = null;

const CSS = `
.gr-ov{position:fixed;inset:0;z-index:2147483000;font:600 12px/1.4 'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace;color:#F2ECD9;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;overflow:hidden}
.gr-ov.gr-on{background:#1B4332}
.gr-ov *{box-sizing:border-box}
.gr-main{position:absolute;inset:0;display:none;gap:14px;padding:60px 12px 12px;align-items:center;justify-content:center;overflow:auto}
.gr-on .gr-main{display:flex}
.gr-view{position:relative;flex:none;overflow:hidden;background:#0F2A1F;box-shadow:0 0 0 2px #0F2A1F}
.gr-cv{display:block;cursor:crosshair;touch-action:none;transform-origin:0 0}
.gr-cv:focus{outline:none}
.gr-cv:focus-visible{outline:2px solid #E8FF3A;outline-offset:-2px}
.gr-pan{display:none;position:absolute;left:0;right:0;bottom:0;height:4px;background:rgba(15,42,31,.7);pointer-events:none}
.gr-pan i{position:absolute;top:0;bottom:0;background:#E8FF3A}
.gr-ic{display:none}
.gr-ic svg{display:block;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.5}
.gr-x{display:none}
.gr-mute[aria-pressed=true] .gr-x{display:inline}
.gr-turn{display:none}
.gr-hud{flex:none;width:200px;display:flex;flex-direction:column;gap:8px}
.gr-ov button{-webkit-appearance:none;appearance:none;margin:0;border:2px solid #F2ECD9;border-radius:0;background:#0F2A1F;color:#F2ECD9;font:inherit;min-height:44px;padding:4px 10px;text-align:left;cursor:pointer;text-transform:uppercase;letter-spacing:.06em}
.gr-ov button:focus-visible{outline:2px solid #E8FF3A;outline-offset:2px}
.gr-ov button[aria-pressed=true]{background:#E8FF3A;color:#0F2A1F;border-color:#E8FF3A}
.gr-ov button[aria-disabled=true]{opacity:.45}
.gr-tools{display:grid;gap:6px}
.gr-tools button{display:flex;align-items:center;justify-content:space-between;gap:6px}
.gr-ctl{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.gr-ctl button{text-align:center;padding:4px}
.gr-ctl button:last-child{grid-column:1/-1}
.gr-stats{margin:0;display:flex;flex-wrap:wrap;gap:2px 14px}
.gr-stats b{color:#E8FF3A;font-weight:700}
.gr-hint{margin:0;min-height:4.2em;font-weight:500;color:#F2ECD9}
.gr-rot{display:none;margin:0;font-weight:500;opacity:.75}
.gr-bar{position:absolute;top:8px;left:12px;right:12px;z-index:4;display:flex;justify-content:space-between;gap:8px;pointer-events:none}
.gr-bar button{pointer-events:auto}
.gr-bar .gr-back{visibility:hidden}
.gr-on .gr-bar .gr-back{visibility:visible}
.gr-skip{position:absolute;bottom:14px;right:12px;z-index:4}
.gr-intro{position:absolute;inset:0;width:100%;height:100%;z-index:3;image-rendering:pixelated;pointer-events:none}
.gr-card{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:60px 16px 16px;text-align:center;background:rgba(15,42,31,.88);font-size:14px;overflow:auto}
.gr-card[hidden]{display:none}
.gr-card{animation:gr-fade .35s ease-out both}
.gr-card h2 span{display:inline-block;animation:gr-drop .42s cubic-bezier(.2,1.5,.4,1) both}
@keyframes gr-fade{from{opacity:0}}
@keyframes gr-drop{from{opacity:0;transform:translateY(-46px) scale(1.7)}}
@media (prefers-reduced-motion:reduce){.gr-card,.gr-card h2 span{animation:none}}
.gr-card h2{margin:0;font:700 clamp(24px,7vw,44px)/1 'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;color:#E8FF3A}
.gr-card p{margin:0;max-width:34em;font-weight:500}
.gr-card .gr-strap{font-weight:700;letter-spacing:.06em}
.gr-card .gr-row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.gr-card button{text-align:center;padding:4px 18px}
.gr-card .gr-go{background:#E8FF3A;color:#0F2A1F;border-color:#E8FF3A}
.gr-live{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (orientation:portrait){
.gr-main{flex-direction:column;justify-content:flex-start}
.gr-hud{width:100%;max-width:520px}
.gr-tools{grid-template-columns:repeat(3,1fr)}
.gr-tools button{flex-direction:column;align-items:flex-start;justify-content:center;gap:0;padding:4px 6px;letter-spacing:.02em;font-size:11px}
.gr-ctl{grid-template-columns:repeat(3,1fr)}
.gr-ctl button:last-child{grid-column:auto}
.gr-hint{min-height:2.8em}
}
@media (orientation:portrait) and (max-width:600px),(orientation:landscape) and (max-height:500px){
.gr-ic{display:block}
.gr-t,.gr-k{display:none}
.gr-bar button,.gr-ctl button{display:grid;place-items:center;width:40px;min-height:36px;padding:0}
.gr-ctl{display:flex;gap:6px}
.gr-tools button{font-size:9px;letter-spacing:0;min-height:40px;padding:2px 5px}
.gr-mute[aria-pressed=true]{background:#0F2A1F;color:#F2ECD9;border-color:#F2ECD9}
}
@media (orientation:portrait) and (max-width:600px){
.gr-main{padding:50px 0 12px;gap:8px}
.gr-hud{padding:0 10px}
.gr-pan,.gr-rot{display:block}
.gr-tools button{flex-direction:row;align-items:center;justify-content:flex-start;gap:5px}
.gr-tools button span:last-child{margin-left:auto}
.gr-turn{display:flex;align-items:center;gap:12px;max-width:30em;padding:10px 14px;border:2px solid #E8FF3A;text-align:left;color:#E8FF3A;background:#0F2A1F}
.gr-turn i{flex:none;width:18px;height:30px;margin:0 8px;border:2px solid;border-radius:4px;animation:gr-turn 2.6s ease-in-out infinite}
.gr-turn small{display:block;margin-top:3px;font-size:11px;font-weight:500;color:#F2ECD9}
}
@keyframes gr-turn{0%,25%{transform:none}60%,100%{transform:rotate(-90deg)}}
@media (prefers-reduced-motion:reduce){.gr-turn i{animation:none;transform:rotate(-90deg)}}
@media (orientation:landscape) and (max-height:500px){
.gr-main{padding:6px}
.gr-hud{display:none}
.gr-view button{background:rgba(15,42,31,.84);border-width:1px}
.gr-stats{position:absolute;top:6px;left:50%;transform:translateX(-50%);flex-wrap:nowrap;white-space:nowrap;font-size:10px;text-shadow:0 1px 2px #000,0 0 5px #000;pointer-events:none}
.gr-bar{top:10px;right:10px;left:auto;gap:4px}
.gr-ctl,.gr-tools,.gr-hint{position:absolute;bottom:8px}
.gr-ctl{left:6px}
.gr-tools{right:6px;display:flex;gap:4px}
.gr-tools button{display:grid;grid-template-columns:auto auto;justify-content:center;gap:0 5px;width:64px;padding:2px}
.gr-tools button span{grid-area:2/1/3/3}
.gr-tools button .gr-ic{grid-area:1/1}
.gr-tools button span:last-child{grid-area:1/2}
.gr-hint{left:140px;right:214px;min-height:0;font-size:11px;text-shadow:0 1px 2px #000,0 0 6px #000;pointer-events:none}
.gr-card{padding:8px 14px;gap:8px}
.gr-card h2{font-size:30px}
}
@media print{.gr-ov{display:none}}
`;

function track(name, params) {
  try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) {}
}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(cls, text) { const b = el('button', cls, text); b.type = 'button'; return b; }
// Small line drawings for the phone layout, where the words would crowd out the level.
const IC = {
  dive: 'M12 3v15M5 12l7 7 7-7', work: 'M2 8h20M6 8v11M18 8v11', rail: 'M12 21V6M6 6h12v5H6z',
  pause: 'M8 5v14M16 5v14', fast: 'M4 5l8 7-8 7M13 5l8 7-8 7', again: 'M19 12a7 7 0 1 1-2-5M19 3v5h-5',
  back: 'M6 6l12 12M18 6L6 18', mute: 'M3 9v6h4l5 4V5L7 9z"/><path class="gr-x" d="M16 9l6 6M22 9l-6 6'
};
function icon(k) { const s = el('span', 'gr-ic'); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC[k] + '"/></svg>'; return s; }
function ibutton(cls, k, text) { const b = button(cls); b.append(icon(k), el('span', 'gr-t')); name(b, text); return b; }
function name(b, text) { b.lastChild.textContent = text; b.setAttribute('aria-label', text); b.title = text; }
const clock = (ticks) => { const s = Math.max(0, Math.ceil(ticks / 60)); return (s / 60 | 0) + ':' + ('0' + s % 60).slice(-2); };

// Start fetching the takeover sounds. Called on the first brick push.
export function warm() { audio.load(TAKEOVER); }
// One brick on the wall moved. The sound arrives with this file, so the very first push
// only sounds if it is ready within half a second; a late sound would be worse than none.
export function brick(on) {
  if (live) return;
  const t = performance.now();
  audio.wake(); audio.stop('brick');
  audio.load(['brick']).then(() => { if (!live && performance.now() - t < 500) audio.play('brick', on ? 1 : 0.8); });
}
export const isOpen = () => !!live;

export function open(o) {
  if (live) return;
  o = o || {};
  const S = strings(document.documentElement.lang);
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wall = o.wall || null;

  // Every move that took effect is noted with its tick: the visitors' book replays them to confirm a win.
  let moves = [];
  function fresh() {
    const s = createSim(level), assign = s.assign, lift = s.lift;
    moves = [];
    s.assign = (k, id) => { const t = s.tick, ok = assign(k, id); if (ok) moves.push({ t, k, id }); return ok; };
    s.lift = (id) => { const t = s.tick, ok = lift(id); if (ok) moves.push({ t, k: 'lift', id }); return ok; };
    return s;
  }
  let sim = fresh();
  let state = 'intro', paused = false, fast = false, tool = null;
  let hover = null, sel = null, raf = 0, last = 0, acc = 0, frameNo = 0;
  let closed = false, pushed = false, intro = null, said = '', hintNote = '';
  let scroll = null, locked = null, isHidden = false;
  const inerted = [], timers = [], off = [];
  const on = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); off.push(() => target.removeEventListener(type, fn, opt)); };

  // ---------- the overlay ----------
  const style = el('style'); style.textContent = CSS;
  const ov = el('div', 'gr-ov');
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', S.dialog);

  const main = el('div', 'gr-main'), view = el('div', 'gr-view'), panBar = el('div', 'gr-pan'), thumb = el('i');
  panBar.append(thumb);
  const cv = el('canvas', 'gr-cv'); cv.width = W * R; cv.height = H * R; cv.tabIndex = 0;
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', S.field);
  const ctx = cv.getContext('2d');
  const tcv = document.createElement('canvas'); tcv.width = W * R; tcv.height = H * R;
  const tctx = tcv.getContext('2d');
  const img = tctx.createImageData(W * R, H * R);
  const bcv = document.createElement('canvas'); bcv.width = W * R; bcv.height = H * R;
  art.paintBackdrop(bcv.getContext('2d'));
  const fire = art.createFire();
  let assemble = wall && !reduced ? 0 : 1;   // 0 to 1 while the level builds itself during the takeover

  const hud = el('div', 'gr-hud');
  const stats = el('p', 'gr-stats');
  const stShip = el('b'), stLost = el('b'), stTime = el('b');
  [[S.shipped, stShip], [S.lost, stLost], [S.time, stTime]].forEach(p => { const s = el('span', '', p[0] + ' '); s.appendChild(p[1]); stats.appendChild(s); });
  const tools = el('div', 'gr-tools'); tools.setAttribute('role', 'group');
  const toolBtn = {}, toolNum = {};
  TOOLS.forEach((k, i) => {
    const b = button('gr-tool'); b.setAttribute('aria-pressed', 'false');
    const nm = el('span'); nm.append(el('span', 'gr-k', (i + 1) + ' '), S[k]);
    b.append(icon(k), nm);
    toolNum[k] = el('span'); b.appendChild(toolNum[k]);
    b.addEventListener('click', () => pick(k));
    toolBtn[k] = b; tools.appendChild(b);
  });
  const hint = el('p', 'gr-hint', S.noTool);
  const ctl = el('div', 'gr-ctl');
  const bPause = ibutton('', 'pause', S.pause), bFast = ibutton('', 'fast', S.fast), bAgain = ibutton('', 'again', S.restart);
  bPause.setAttribute('aria-pressed', 'false'); bFast.setAttribute('aria-pressed', 'false');
  bPause.addEventListener('click', () => setPaused(!paused));
  bFast.addEventListener('click', () => setFast(!fast));
  bAgain.addEventListener('click', restart);
  ctl.append(bPause, bFast, bAgain);
  const rot = el('p', 'gr-rot', S.rotate);
  hud.append(stats, tools, hint, ctl, rot);
  view.append(cv, panBar);
  main.append(view, hud);

  const bar = el('div', 'gr-bar');
  const bBack = ibutton('gr-back', 'back', S.back), bMute = ibutton('gr-mute', 'mute', '');
  bBack.addEventListener('click', requestClose);
  bMute.addEventListener('click', () => setMuted(!audio.isMuted()));
  bar.append(bBack, bMute);
  const bSkip = button('gr-skip', S.skip);
  bSkip.addEventListener('click', () => intro && intro.skip());

  const card = el('div', 'gr-card'); card.hidden = true;
  const liveP = el('p', 'gr-live'); liveP.setAttribute('aria-live', 'polite');
  ov.append(main, card, bar, bSkip, liveP);

  function setMuted(m) {
    audio.setMuted(m);
    name(bMute, m ? S.unmute : S.mute);
    bMute.setAttribute('aria-pressed', m ? 'true' : 'false');
  }
  setMuted(audio.isMuted());

  // ---------- layout ----------
  // Three layouts: a desk or tablet (level beside its controls), a phone on its side (the level fills
  // the screen, small keys laid over the fire) and a phone upright (the level is shown larger than the screen
  // and dragged sideways).
  let pan = 0, panMax = 0, drag = null, wide = 1;
  function setPan(x) {
    pan = Math.max(0, Math.min(panMax, x));
    cv.style.transform = pan ? 'translateX(' + -pan + 'px)' : '';
    thumb.style.left = pan / wide * 100 + '%';
    thumb.style.width = (wide - panMax) / wide * 100 + '%';
  }
  function fit() {
    const vw = ov.clientWidth, vh = ov.clientHeight;
    const port = window.matchMedia ? matchMedia('(orientation:portrait)').matches : vh > vw;
    const tall = port && vw <= 600, flat = !port && vh <= 500;
    const dpr = window.devicePixelRatio || 1;
    let cw, k = 0;
    if (tall) cw = 2 * Math.round(Math.max(120, Math.min(vh - 264, vw * 0.9)));
    else {
      const aw = flat ? vw - 12 : port ? vw - 24 : vw - 24 - 200 - 14;
      const ah = flat ? vh - 12 : port ? vh * 0.5 : vh - 72;
      cw = Math.max(160, Math.min(aw, ah * 2));
      // Whole multiples of the art's own size stay pin sharp. Take one only when it costs little room.
      k = Math.floor(cw * dpr / (W * R));
      if (!flat && k >= 1 && k * W * R / dpr >= cw * 0.85) cw = k * W * R / dpr; else k = 0;
    }
    wide = cw;
    cv.style.width = cw + 'px';
    cv.style.height = cw / 2 + 'px';
    cv.style.imageRendering = k ? 'pixelated' : 'auto';
    view.style.width = (tall ? vw : cw) + 'px';
    view.style.height = cw / 2 + 'px';
    panMax = tall ? Math.max(0, cw - vw) : 0;
    setPan(pan);
    // On its side, the level takes the whole screen and the keys sit on it, over the fire.
    if (flat && ctl.parentNode !== view) view.append(stats, tools, hint, ctl);
    if (!flat && ctl.parentNode !== hud) hud.prepend(stats, tools, hint, ctl);
  }

  // ---------- cards ----------
  function showCard(kind) {
    card.textContent = '';
    const row = el('div', 'gr-row');
    let focus;
    if (kind === 'title') {
      const h = el('h2'); h.setAttribute('aria-label', S.title);
      S.title.split('').forEach((ch, i) => { const sp = el('span', '', ch); sp.setAttribute('aria-hidden', 'true'); sp.style.animationDelay = (120 + i * 45) + 'ms'; h.appendChild(sp); });
      card.append(h, el('p', 'gr-strap', S.strap), el('p', '', S.brief));
      let best = null;
      try { best = JSON.parse(localStorage.getItem(BEST) || 'null'); } catch (e) {}
      if (best && best.n >= 0) card.append(el('p', '', S.best.replace('{n}', best.n).replace('{t}', clock(best.t))));
      const turn = el('p', 'gr-turn'), tw = el('span', '', S.turn);
      tw.append(el('small', '', S.turnNote)); turn.append(el('i'), tw); card.append(turn);
      focus = button('gr-go', S.start);
      focus.addEventListener('click', release);
      row.append(focus);
    } else {
      const n = sim.shipped;
      const line = (sim.won ? (n >= sim.total ? S.perfect : S.win) : S.lose).replace('{n}', n);
      card.append(el('h2', '', S.title), el('p', 'gr-strap', line));
      focus = button('gr-go', S.again);
      focus.addEventListener('click', restart);
      const b = button('', S.back); b.addEventListener('click', requestClose);
      row.append(focus, b);
      say(line);
      // A win may be signed into the visitors' book. Fetched only now, and it draws nothing if the book is shut.
      if (sim.won) { const ref = moves, end = sim.tick; import('./brag.js?v=6').then(m => { if (state === 'end' && !closed && moves === ref) m.sign(card, ref.slice(), end, document.documentElement.lang); }).catch(() => {}); }
    }
    card.append(row);
    card.hidden = false;
    focus.focus({ preventScroll: true });
  }

  // ---------- game flow ----------
  function release() {
    if (state !== 'title') return;
    state = 'play'; card.hidden = true; acc = 0; setPan(0);
    sim.start();
    cv.focus({ preventScroll: true });
  }
  function restart() {
    if (state === 'intro') return;
    sim = fresh(); sim.start();
    state = 'play'; card.hidden = true; acc = 0; hover = sel = null; setPan(0);
    setPaused(false); audio.duck(false); audio.loop('dig_loop', false); audio.loop('walk_loop', false);
    pick(null); said = '';
    cv.focus({ preventScroll: true });
  }
  function finishLevel() {
    state = 'end';
    audio.loop('dig_loop', false); audio.loop('walk_loop', false);
    audio.duck(true); audio.play(sim.won ? 'win' : 'lose');
    timers.push(setTimeout(() => { if (!closed) audio.duck(false); }, 4000));
    try {
      const old = JSON.parse(localStorage.getItem(BEST) || 'null');
      if (!old || sim.shipped > old.n || (sim.shipped === old.n && sim.tick < old.t)) {
        localStorage.setItem(BEST, JSON.stringify({ n: sim.shipped, t: sim.tick }));
      }
    } catch (e) {}
    track('egg_level_end', { shipped: sim.shipped, seconds: Math.round(sim.tick / 60), won: sim.won });
    showCard('end');
  }
  function setPaused(p) {
    paused = p; acc = 0;
    name(bPause, p ? S.resume : S.pause);
    bPause.setAttribute('aria-pressed', p ? 'true' : 'false');
    if (p) { audio.loop('dig_loop', false); audio.loop('walk_loop', false); }
  }
  function setFast(f) { fast = f; bFast.setAttribute('aria-pressed', f ? 'true' : 'false'); }
  function pick(k) {
    tool = k === tool ? null : k;
    TOOLS.forEach(t => toolBtn[t].setAttribute('aria-pressed', t === tool ? 'true' : 'false'));
    hintNote = '';
  }
  function say(t) { if (t !== said) { said = t; liveP.textContent = t; } }

  function apply(target) {
    if (state !== 'play' || !target) return;
    if (target.post) { sim.lift(target.post); if (sel && sel.post === target.post) sel = null; return; }
    if (!tool) { hintNote = S.noTool; return; }
    sim.assign(tool, target.agent);
  }

  function drain() {
    for (const e of sim.events) {
      if (e.name === 'win' || e.name === 'lose') { finishLevel(); continue; }
      audio.play(e.name);
      if (e.name === 'shipped' || e.name === 'lost') say(S.say.replace('{s}', sim.shipped).replace('{l}', sim.lost));
    }
    sim.events.length = 0;
    if (state === 'play') {
      audio.loop('dig_loop', !paused && sim.agents.some(a => a.st === 'dig'));
      audio.loop('walk_loop', !paused && sim.agents.some(a => a.st === 'walk'));
    }
  }

  // ---------- picking ----------
  function point(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function findAt(p) {
    for (const q of sim.posts) if (Math.abs(p.x - q.x) <= 4 && p.y >= q.y - 13 && p.y <= q.y + 3) return { post: q.id };
    let best = null, d = PICK;
    for (const a of sim.agents) {
      if (a.st !== 'walk') continue;
      const dd = Math.hypot(a.x - p.x, a.y - 5 - p.y);
      if (dd <= d) { d = dd; best = a; }
    }
    return best && { agent: best.id };
  }
  function cycle(dir) {
    const list = sim.agents.filter(a => a.st === 'walk').map(a => ({ agent: a.id })).concat(sim.posts.map(p => ({ post: p.id })));
    if (!list.length) { sel = null; return; }
    let i = sel ? list.findIndex(t => t.agent === sel.agent && t.post === sel.post) : -1;
    i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    sel = list[i];
    say(sel.post ? S.postName : S.agent.replace('{n}', sel.agent));
  }

  cv.addEventListener('pointermove', (e) => {
    if (drag) setPan(drag.p + drag.x - e.clientX);
    else if (e.pointerType === 'mouse') hover = state === 'play' ? findAt(point(e)) : null;
  });
  const drop = () => { drag = null; };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'play') return;
    e.preventDefault(); cv.focus({ preventScroll: true });
    const t = findAt(point(e));
    if (t) { apply(t); drain(); }
    else if (panMax) { drag = { x: e.clientX, p: pan }; try { cv.setPointerCapture(e.pointerId); } catch (err) {} }
  });

  // ---------- drawing ----------
  function brackets(a, colour) {
    ctx.fillStyle = colour;
    const l = a.x * R - 13, r = a.x * R + 13, t = a.y * R - 34, b = a.y * R + 3;
    [[l, t, 7, 2], [l, t, 2, 7], [r - 5, t, 7, 2], [r, t, 2, 7], [l, b, 7, 2], [l, b - 5, 2, 7], [r - 5, b, 7, 2], [r, b - 5, 2, 7]]
      .forEach(q => ctx.fillRect(q[0], q[1], q[2], q[3]));
  }
  // During the takeover the level drops into place, tile by tile, left to right.
  function drawBuilding() {
    const T = 8 * R;
    level.map.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== '#' && row[c] !== ':') continue;
        const p = (assemble - c / 40 * 0.55 - art.hash(c, r) * 0.15) / 0.3;
        if (p <= 0) continue;
        const e = p >= 1 ? 1 : 1 - Math.pow(1 - p, 3);
        const y = r * T - (1 - e) * (r * T + 80) - (p < 1 ? 0 : Math.max(0, 1 - (p - 1) * 4) * 4);
        ctx.drawImage(tcv, c * T, r * T, T, T, c * T, Math.round(y), T, T);
      }
    });
  }
  function render() {
    if (sim.dirty) { art.paintTerrain(img, sim.g); tctx.putImageData(img, 0, 0); sim.dirty = false; }
    const t = sim.tick, ft = frameNo;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bcv, 0, 0);
    art.drawLeds(ctx, ft);
    if (assemble >= 1) {
      art.hatch(ctx, sim.hatch, ft); art.exitDoor(ctx, sim.exit, ft);
      ctx.drawImage(tcv, 0, 0);
    } else {
      if (assemble > 0.6) { art.hatch(ctx, sim.hatch, ft); art.exitDoor(ctx, sim.exit, ft); }
      drawBuilding();
    }
    for (const p of sim.posts) art.post(ctx, p, (hover && hover.post === p.id) || (sel && sel.post === p.id), ft);
    for (const a of sim.agents) {
      const X = a.x * R + 1, Y = a.y * R, at = t + a.id * 5;
      if (a.st === 'ship') { if (t - a.end < 36) art.drawBot(ctx, X, Y, a.dir, 'ship', t - a.end); continue; }
      if (a.st === 'lost') { if (t - a.end < 70 && ((t - a.end) >> 2) % 3 !== 2) art.drawBot(ctx, X, Math.min(Y, H * R - 44), a.dir, 'lost', t); continue; }
      art.drawBot(ctx, X, Y, a.dir, a.st === 'dig' ? 'dig' : a.st === 'bridge' ? 'lay' : a.st === 'fall' ? 'fall' : 'walk', at);
      if (a.armed) {
        ctx.fillStyle = art.PAL.wood; ctx.fillRect(X - 8, Y - 34, 16, 3);
        ctx.fillStyle = art.PAL.woodL; ctx.fillRect(X - 8, Y - 34, 16, 1);
      }
    }
    if (!reduced && ft % 3 === 0 && !(paused && state === 'play')) fire.step();
    fire.draw(ctx, reduced ? 0 : ft);
    const mark = (tg, colour) => {
      if (!tg || !tg.agent) return;
      const a = sim.agents.find(q => q.id === tg.agent);
      if (a && a.st === 'walk') brackets(a, colour);
    };
    mark(sel, art.PAL.ivory); mark(hover, art.PAL.lime);
  }
  function drawHud() {
    stShip.textContent = sim.shipped + '/' + sim.total;
    stLost.textContent = sim.lost;
    stTime.textContent = clock(sim.limit - sim.tick);
    TOOLS.forEach(k => {
      toolNum[k].textContent = '\u00d7' + sim.stock[k];
      toolBtn[k].setAttribute('aria-disabled', sim.stock[k] > 0 ? 'false' : 'true');
    });
    const h = hintNote || (tool ? S[tool + 'Hint'] : S.noTool);
    if (hint.textContent !== h) hint.textContent = h;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(100, now - (last || now)); last = now; frameNo++;
    if (state === 'play' && !paused) {
      acc += dt * (fast ? 2 : 1);
      let n = 0;
      while (acc >= STEP_MS && n < 8 && state === 'play') { sim.step(); acc -= STEP_MS; n++; drain(); }
      if (n === 8) acc = 0;
    }
    if (sel && sel.agent) { const a = sim.agents.find(q => q.id === sel.agent); if (!a || a.st !== 'walk') sel = null; }
    render(); drawHud();
  }

  // ---------- keys ----------
  function onKey(e) {
    // Nothing typed here may reach the page's own shortcuts.
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); return; }
    if (e.target && e.target.tagName === 'INPUT') return;   // typing a name in the visitors' book
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'm') { setMuted(!audio.isMuted()); return; }
    if (k === 'Tab' || k === 'Shift') return;
    audio.wake();
    if (state === 'intro') { if (intro) { e.preventDefault(); intro.skip(); } return; }
    const onButton = e.target && e.target.tagName === 'BUTTON';
    if (k === 'r') { restart(); return; }
    if (state !== 'play') return;
    if (k === '1' || k === '2' || k === '3') { const t = TOOLS[+k - 1]; if (t !== tool) pick(t); return; }
    if (k === '[' || k === ']') { cycle(k === ']' ? 1 : -1); return; }
    if (k === 'p' || (k === ' ' && !onButton)) { e.preventDefault(); setPaused(!paused); return; }
    if (k === 'f') { setFast(!fast); return; }
    if (k === 'Enter' && !onButton) { e.preventDefault(); apply(sel); drain(); }
  }

  // ---------- open and close ----------
  function swallow() {
    scroll = { x: window.scrollX, y: window.scrollY };
    const de = document.documentElement;
    locked = { o: de.style.overflow, p: de.style.paddingRight };
    const bar = window.innerWidth - de.clientWidth;
    de.style.overflow = 'hidden';
    if (bar > 0) de.style.paddingRight = bar + 'px';
    document.head.appendChild(style);
    document.body.appendChild(ov);
    [].forEach.call(document.body.children, (c) => { if (c !== ov && !c.inert) { c.inert = true; inerted.push(c); } });
    try { history.pushState({ gr: 1 }, ''); pushed = true; } catch (e) {}
    on(window, 'popstate', () => { pushed = false; close(); });
    on(window, 'keydown', onKey, true);
    on(window, 'resize', fit);
    on(document, 'visibilitychange', () => {
      if (document.hidden) { if (state === 'play') setPaused(true); audio.sleep(); } else audio.wake();
    });
    on(ov, 'pointerdown', (e) => {
      audio.wake();
      if (state === 'intro' && intro && !(e.target.closest && e.target.closest('.gr-bar'))) intro.skip();
    });
    fit();
    bSkip.focus({ preventScroll: true });
    // Swap the level track each visit, among the tracks that are really there.
    const have = TRACKS.filter(k => READY.indexOf(CUES[k].file) >= 0);
    let n = 0;
    try { n = (+localStorage.getItem('gr:track') || 0) + 1; localStorage.setItem('gr:track', String(n)); } catch (e) {}
    audio.loadRest(have.length ? have[n % have.length] : TRACKS[0]);
    raf = requestAnimationFrame(frame);
  }
  // Where the hatch sits on screen, so the takeover robot can fly to it.
  function target() {
    const q = cv.getBoundingClientRect(), k = q.width / (W * R), h = sim.hatch;
    return { x: q.left + (h.x + h.w / 2) * R * k, y: q.top + (h.y + h.h) * R * k, u: k };
  }
  function covered() {
    ov.classList.add('gr-on'); fit();
    // The page is fully covered now: stop painting it until the game closes.
    inerted.forEach(c => { c.grVis = c.style.visibility; c.style.visibility = 'hidden'; });
    isHidden = true;
  }
  function title() {
    intro = null; state = 'title'; assemble = 1;
    bSkip.remove();
    fit();
    showCard('title');
    audio.music(true);
  }

  function requestClose() {
    if (pushed) { try { history.back(); return; } catch (e) {} }
    close();
  }
  function close() {
    if (closed) return;
    closed = true;
    track('egg_exit');
    if (intro) intro.stop();
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    off.forEach(f => f());
    audio.stopAll();
    ov.remove(); style.remove();
    inerted.forEach(c => { c.inert = false; if (isHidden) { c.style.visibility = c.grVis || ''; delete c.grVis; } });
    if (locked) { const de = document.documentElement; de.style.overflow = locked.o; de.style.paddingRight = locked.p; }
    if (scroll) window.scrollTo({ left: scroll.x, top: scroll.y, behavior: 'instant' });
    live = null;
    if (o.reset) o.reset();
    if (wall) {
      const b = wall.querySelector('button[tabindex="0"]') || wall.querySelector('button');
      if (b) b.focus({ preventScroll: true });
    }
  }

  live = { close, sim: () => sim };
  audio.wake(); audio.load(TAKEOVER);
  track('egg_found');
  if (wall) intro = runIntro({ wall, ov, reduced, swallow, covered, target, reveal: (p) => { assemble = p; }, done: title });
  else { swallow(); covered(); title(); }
}

export function close() { if (live) live.close(); }
// For the test page and the automated checks: read-only view of the running level.
export function peek() { return live ? live.sim() : null; }
