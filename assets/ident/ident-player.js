/* ------------------------------------------------------------------
   AI Sustained ident player. Plain JavaScript, no dependencies, no build.

   window.AISIdent.open({ source: 'full_stop', returnFocus: element })
     Plays the 8-second film full screen with sound, then removes itself.
     source is only a label for analytics. returnFocus is optional: where
     keyboard focus goes afterwards (default: whatever had it).
     MUST be called from inside a click or key handler: browsers only
     allow sound after the reader has done something.
     Returns true if it started, false if it declined (already open,
     or the reader has asked for reduced motion).

   window.AISIdent.open({ source: 'countdown', video: '/assets/liftoff/lift-off-1080.mp4', label: '...' })
     Plays another film from a video file in the same full-screen player (added 27 Dec 2026 for
     the Lift Off film behind the footer countdown). label is what a screen reader is told.

   window.AISIdent.preload()   warm the cache (call on hover or focus)
   window.AISIdent.preload({ video: url })   start fetching that video file instead
   window.AISIdent.close()     stop now

   Two ways of showing the film, chosen automatically:
     film   the WebGL page in film/, drawn live and locked to the sound's clock
     video  a small MP4 with the sound baked in (touch devices, or no WebGL2)
------------------------------------------------------------------ */
(function () {
  'use strict';

  var BASE = (document.currentScript && document.currentScript.src.replace(/[^\/]*$/, '')) || '/assets/ident/';
  var CFG = {
    film: BASE + 'film/',                 // the WebGL film (film/index.html)
    sound: BASE + 'ident-sound.m4a',      // the mix, 8.000 s
    video: BASE + 'ident-720.mp4',        // fallback film with sound
    count: '/api/ident',                  // one anonymous tick per play (functions/api/ident.js)
    maxRes: 1440,                         // tallest buffer the live film may draw (lines)
    dur: 8,
    deep: '#06100c',                      // the film's opening ground
    forest: '#1B4332',                    // the ground it ends on (the site's own)
    groundFrom: 5.3, groundTo: 5.7        // when the film's ground settles
  };

  var state = null, actx = null, soundBytes = null, soundBuf = null, webgl2 = null, warm = {};

  function hasWebGL2() {
    if (webgl2 === null) { try { webgl2 = !!document.createElement('canvas').getContext('webgl2'); } catch (e) { webgl2 = false; } }
    return webgl2;
  }
  function reducedMotion() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function coarse() { return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); }
  /* ---------- the count (added 15 Dec 2026) ----------
     One anonymous tick per play to /api/ident, which keeps a running total (see functions/api/ident.js).
     Owner switch: open any page that loads this file with ?ident-owner=on once, and that browser's plays
     are never sent (?ident-owner=off undoes it). Automated browsers are never counted. */
  var OWNER_KEY = 'ais_ident_owner';
  try {
    var ow = /[?&]ident-owner=(on|off)\b/.exec(location.search);
    if (ow) { if (ow[1] === 'on') localStorage.setItem(OWNER_KEY, '1'); else localStorage.removeItem(OWNER_KEY); }
  } catch (e) {}
  function count() {
    if (!state || state.source === 'dev' || navigator.webdriver) return;
    try { if (localStorage.getItem(OWNER_KEY) === '1') return; } catch (e) {}
    try {
      fetch(CFG.count, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ source: state.source, mode: state.mode }) }).catch(function () {});
    } catch (e) {}
  }

  function track(name, extra) {
    if (typeof gtag !== 'function' || !state) return;
    var p = { source: state.source, mode: state.mode }; for (var k in extra) p[k] = extra[k];
    try { gtag('event', name, p); } catch (e) {}
  }

  /* ---------- sound ---------- */
  function fetchSound() {
    if (!soundBytes) soundBytes = fetch(CFG.sound).then(function (r) { if (!r.ok) throw new Error('sound ' + r.status); return r.arrayBuffer(); });
    return soundBytes;
  }
  function decodeSound() {
    if (soundBuf) return Promise.resolve(soundBuf);
    return fetchSound().then(function (bytes) {
      return new Promise(function (ok, bad) { actx.decodeAudioData(bytes.slice(0), ok, bad); });   // callback form: works in every browser
    }).then(function (buf) { soundBuf = buf; return buf; });
  }

  function preload(opts) {
    if (opts && opts.video) {       // another film: fetch its video ahead of the play
      if (!warm[opts.video]) { try { var w = document.createElement('video'); w.preload = 'auto'; w.muted = false; w.playsInline = true; w.setAttribute('playsinline', ''); w.src = opts.video; w.load(); warm[opts.video] = w; } catch (e) {} }
      return;
    }
    try { fetchSound().catch(function () { soundBytes = null; }); } catch (e) {}
    if (hasWebGL2() && !coarse()) { try { fetch(CFG.film).catch(function () {}); } catch (e) {} }
  }

  /* ---------- overlay ---------- */
  function mix(a, b, k) {
    var pa = [parseInt(a.substr(1, 2), 16), parseInt(a.substr(3, 2), 16), parseInt(a.substr(5, 2), 16)],
        pb = [parseInt(b.substr(1, 2), 16), parseInt(b.substr(3, 2), 16), parseInt(b.substr(5, 2), 16)];
    return 'rgb(' + pa.map(function (v, i) { return Math.round(v + (pb[i] - v) * k); }).join(',') + ')';
  }
  function ground(t) {            // the bars round a 16:9 film follow the film's own ground
    var k = Math.max(0, Math.min(1, (t - CFG.groundFrom) / (CFG.groundTo - CFG.groundFrom)));
    if (state && !state.video && state.groundK !== k) { state.groundK = k; state.overlay.style.background = mix(CFG.deep, CFG.forest, k * k * (3 - 2 * k)); }
  }

  function open(opts) {
    opts = opts || {};
    if (state) return false;
    if (reducedMotion() && !opts.force) return false;

    var mode = opts.video ? 'video' : (opts.mode || ((hasWebGL2() && !coarse()) ? 'film' : 'video'));
    var overlay = document.createElement('div');
    overlay.className = 'ais-ident';
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', opts.label || 'AI Sustained ident, eight seconds, with sound');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:' + CFG.deep + ';opacity:0;transition:opacity .28s ease;overflow:hidden;cursor:none;';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Skip the film');
    closeBtn.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;background:transparent;cursor:none;z-index:2;outline:none;-webkit-tap-highlight-color:transparent;';
    overlay.appendChild(closeBtn);

    var root = document.documentElement;
    state = { overlay: overlay, mode: mode, source: opts.source || 'unknown', trigger: opts.returnFocus || document.activeElement, openedAt: performance.now(),
              raf: 0, timer: 0, node: null, media: null, frame: null, done: false, prevOverflow: root.style.overflow, groundK: -1, frames: 0, t: 0, sound: false, video: opts.video || '' };
    root.style.overflow = 'hidden';
    document.body.appendChild(overlay);
    overlay.offsetWidth; overlay.style.opacity = '1';
    closeBtn.addEventListener('click', function () { if (performance.now() - state.openedAt > 450) finish(false); });
    document.addEventListener('keydown', onKey, true);
    try { closeBtn.focus({ preventScroll: true }); } catch (e) {}

    track('ident_play'); count();
    if (mode === 'video') startVideo(); else startFilm();
    return true;
  }

  function onKey(e) {
    if (!state) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
    else if (e.key === 'Tab') { e.preventDefault(); }       // one control only: keep focus on it
  }

  /* ---------- the live film, locked to the sound ---------- */
  function startFilm() {
    var s = state, AC = window.AudioContext || window.webkitAudioContext, soundReady;
    if (AC) {
      try { actx = actx || new AC(); if (actx.state !== 'running') actx.resume(); } catch (e) { actx = null; }   // inside the gesture
    }
    soundReady = actx ? decodeSound().catch(function () { return null; }) : Promise.resolve(null);

    var vw = window.innerWidth, vh = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var res = Math.max(540, Math.min(CFG.maxRes, Math.round(Math.min(vh, vw * 9 / 16) * dpr / 90) * 90));
    var f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.title = '';
    f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;pointer-events:none;z-index:1;';
    f.src = CFG.film + '?export=1&res=' + res;
    s.frame = f; s.overlay.insertBefore(f, s.overlay.firstChild);

    var began = performance.now();
    var filmReady = new Promise(function (ok) {
      (function poll() {
        if (state !== s || s.done) return ok(null);
        var w = null; try { w = f.contentWindow; } catch (e) {}
        if (w && w.__ident && typeof w.__ident.render === 'function') {
          try { w.document.documentElement.style.background = 'transparent'; w.document.body.style.background = 'transparent'; } catch (e) {}
          return ok(w.__ident);
        }
        if (performance.now() - began > 6000) return ok(null);
        s.timer = setTimeout(poll, 40);
      })();
    });

    Promise.all([filmReady, soundReady]).then(function (r) {
      if (state !== s || s.done) return;
      var film = r[0], buf = r[1];
      if (!film) { s.overlay.removeChild(f); s.frame = null; s.mode = 'video'; return startVideo(); }   // WebGL would not start
      var DUR = film.DUR || CFG.dur, clock;
      if (buf && actx && actx.state === 'running') {
        var node = actx.createBufferSource(); node.buffer = buf; node.connect(actx.destination);
        var at = actx.currentTime + 0.08, lag = actx.outputLatency || actx.baseLatency || 0;   // draw what is being heard
        node.start(at); s.node = node; s.sound = true;
        clock = function () { return actx.currentTime - at - lag; };
      } else {
        var p0 = performance.now() + 80;                                                         // no sound: plain clock
        clock = function () { return (performance.now() - p0) / 1000; };
      }
      (function tick() {
        if (state !== s || s.done) return;
        var t = clock(); s.t = t;
        film.render(Math.max(0, Math.min(t, DUR))); s.frames++;
        ground(t);
        if (t >= DUR + 0.25) return finish(true);
        s.raf = requestAnimationFrame(tick);
      })();
    });
  }

  /* ---------- the fallback film ---------- */
  function startVideo() {
    var s = state, v = (s.video && warm[s.video]) || document.createElement('video');
    if (s.video) delete warm[s.video];          // a warmed element is used once
    v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.controls = false; v.disablePictureInPicture = true;
    v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:transparent;pointer-events:none;z-index:1;';
    if (!v.src) v.src = s.video || CFG.video;
    s.media = v; s.overlay.insertBefore(v, s.overlay.firstChild);
    v.addEventListener('ended', function () { if (state === s) { s.timer = setTimeout(function () { if (state === s) finish(true); }, 250); } });
    v.addEventListener('error', function () { if (state === s) finish(false); });
    var p; try { p = v.play(); } catch (e) {}
    s.sound = true;
    if (p && p.catch) p.catch(function () { if (state !== s) return; s.sound = false; v.muted = true; var q = v.play(); if (q && q.catch) q.catch(function () { if (state === s) finish(false); }); });
    (function tick() { if (state !== s || s.done) return; s.t = v.currentTime; ground(v.currentTime); s.raf = requestAnimationFrame(tick); })();
  }

  /* ---------- end ---------- */
  function finish(completed) {
    var s = state; if (!s || s.done) return;
    s.done = true;
    cancelAnimationFrame(s.raf); clearTimeout(s.timer);
    document.removeEventListener('keydown', onKey, true);
    try { if (s.node) s.node.stop(); } catch (e) {}
    try { if (s.media) s.media.pause(); } catch (e) {}
    track('ident_end', { completed: completed ? 'yes' : 'no', sound: s.sound ? 'on' : 'off' });
    s.overlay.style.transition = 'opacity .4s ease'; s.overlay.style.opacity = '0';
    setTimeout(function () {
      if (s.overlay.parentNode) s.overlay.parentNode.removeChild(s.overlay);
      document.documentElement.style.overflow = s.prevOverflow;
      if (state === s) state = null;
      try { if (s.trigger && s.trigger.focus && document.contains(s.trigger)) s.trigger.focus({ preventScroll: true }); } catch (e) {}
      try { document.dispatchEvent(new CustomEvent('ais-ident:end', { detail: { completed: !!completed, source: s.source, mode: s.mode } })); } catch (e) {}
    }, 420);
  }

  window.AISIdent = {
    open: open,
    close: function () { finish(false); },
    preload: preload,
    isOpen: function () { return !!state; },
    films: true,                 // this player can play another film from a video file (open({ video }))
    config: CFG,
    _state: function () { return state ? { mode: state.mode, t: state.t, frames: state.frames, sound: state.sound, audio: actx ? actx.state : 'none' } : null; }
  };
})();
