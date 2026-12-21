/* The wall near the Daily games. Wires up nine bricks and nothing else. */
(function () {
  var w = document.getElementById('gr-wall'); if (!w) return;
  var b = [].slice.call(w.querySelectorAll('button')), src = document.currentScript && document.currentScript.src;
  var m = 0, K = 258, lock = 0, t = 0, p = null, G = null, sent = 0;
  function draw() { b.forEach(function (e, i) { e.setAttribute('aria-pressed', m >> i & 1 ? 'true' : 'false'); }); }
  function reset() { m = 0; lock = 0; clearTimeout(t); draw(); }
  function load() {
    return p || (p = import(new URL('game.js', src || location.href).href).then(function (x) { G = x; x.warm(); return x; }));
  }
  function go(x) { x.open({ wall: w, reset: reset }); }
  function push(i) {
    if (lock) return;
    m ^= 1 << i; draw();
    clearTimeout(t); t = setTimeout(reset, 15000);
    var v = m >> i & 1, q = load(); q.catch(function () { p = null; });
    if (G) G.brick(v); else q.then(function (x) { x.brick(v); }, function () {});
    if (!sent) {
      sent = 1;
      try {
        if (!sessionStorage.getItem('gr:p')) { sessionStorage.setItem('gr:p', '1'); if (typeof gtag === 'function') gtag('event', 'egg_wall_push'); }
      } catch (e) {}
    }
    if (m !== K) return;
    lock = 1; clearTimeout(t);
    if (G) return go(G);
    Promise.race([q, new Promise(function (_, n) { setTimeout(n, 3000); })]).then(go).catch(function () { p = null; reset(); });
  }
  b.forEach(function (e, i) {
    e.addEventListener('click', function () { push(i); });
    e.addEventListener('keydown', function (k) {
      var d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[k.key]; if (!d) return;
      var n = i + d; k.preventDefault();
      if (n < 0 || n > 8 || (d * d === 1 && (n / 3 | 0) !== (i / 3 | 0))) return;
      e.tabIndex = -1; b[n].tabIndex = 0; b[n].focus();
    });
  });
  addEventListener('pageshow', reset);
})();
