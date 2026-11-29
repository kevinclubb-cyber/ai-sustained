/* AI news ticker: reads /data/ai-news.json and fills the bar in #ai-ticker.
   Built with textContent and setAttribute only, never innerHTML, so a hostile headline cannot inject markup.
   The bar removes itself if the file is missing, invalid, empty or more than 48 hours old. */
(function () {
  'use strict';
  var root = document.getElementById('ai-ticker');
  if (!root || !window.fetch) { if (root) root.remove(); return; }

  var MAX_AGE_MS = 48 * 3600 * 1000;
  var SPEED_PX_PER_S = 50;
  var TRUNCATE_AT = 110;
  var viewport = root.querySelector('.ai-ticker__viewport');
  var timeEl = root.querySelector('.ai-ticker__time');
  var pauseBtn = root.querySelector('.ai-ticker__pause');

  function gone() { if (root.parentNode) root.parentNode.removeChild(root); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function cleanItems(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return null;
    var made = Date.parse(data.generated_at);
    if (!made || Date.now() - made > MAX_AGE_MS) return null;
    var out = [];
    data.items.forEach(function (it) {
      if (!it || typeof it.title !== 'string' || typeof it.source !== 'string') return;
      if (typeof it.url !== 'string' || it.url.indexOf('https://') !== 0) return;
      if (!it.title.trim()) return;
      out.push(it);
    });
    return out.length ? { made: made, items: out } : null;
  }

  function updatedLabel(ms) {
    var tz = { timeZone: 'Europe/London' };
    try {
      var day = new Intl.DateTimeFormat('en-GB', Object.assign({ day: 'numeric', month: 'short' }, tz));
      var time = new Intl.DateTimeFormat('en-GB', Object.assign({ hour: '2-digit', minute: '2-digit', hour12: false }, tz));
      var sameDay = day.format(new Date(ms)) === day.format(new Date());
      return 'Updated ' + (sameDay ? time.format(new Date(ms)) : day.format(new Date(ms)));
    } catch (e) { return ''; }
  }

  function buildList(items, copy) {
    var ul = el('ul', 'ai-ticker__list' + (copy ? ' ai-ticker__dup' : ''));
    if (copy) ul.setAttribute('aria-hidden', 'true');
    items.forEach(function (it, i) {
      var li = el('li', 'ai-ticker__item');
      var a = el('a', 'ai-ticker__link');
      var full = it.title.trim();
      var shown = full.length > TRUNCATE_AT ? full.slice(0, TRUNCATE_AT - 1).replace(/\s+\S*$/, '') + '…' : full;
      a.setAttribute('href', it.url);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.setAttribute('title', full);
      if (copy) a.setAttribute('tabindex', '-1');
      a.appendChild(el('span', 'ai-ticker__headline', shown));
      a.appendChild(el('span', 'ai-ticker__src', '· ' + it.source));
      if (!copy) a.appendChild(el('span', 'ai-ticker__sr', ' (opens in new tab)'));
      a.addEventListener('click', function () {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event: 'ticker_click', ticker_rank: i + 1, ticker_outlet: it.source });
      });
      li.appendChild(a);
      ul.appendChild(li);
    });
    return ul;
  }

  function render(data) {
    var clean = cleanItems(data);
    if (!clean) { gone(); return; }
    var track = el('div', 'ai-ticker__track');
    var first = buildList(clean.items, false);
    track.appendChild(first);
    track.appendChild(buildList(clean.items, true));   // second copy makes the loop seamless
    viewport.textContent = '';
    viewport.appendChild(track);
    if (timeEl) timeEl.textContent = updatedLabel(clean.made);

    var second = track.lastChild;
    var phone = window.matchMedia ? window.matchMedia('(max-width: 640px)') : null;

    // Phones: wrap each story onto two lines in a box about half its one-line length,
    // so twice as much of each headline is in view. Both copies get the same widths.
    function fitTwoLines() {
      var a = first.querySelectorAll('.ai-ticker__link');
      var b = second.querySelectorAll('.ai-ticker__link');
      var on = phone && phone.matches;
      var cap = 560;   // half a long headline; a box may be wider than the window and scroll through it
      for (var i = 0; i < a.length; i++) {
        if (!on) { a[i].style.removeProperty('--tk-w'); if (b[i]) b[i].style.removeProperty('--tk-w'); continue; }
        a[i].style.display = 'inline-block'; a[i].style.whiteSpace = 'nowrap'; a[i].style.width = 'auto';
        var one = a[i].getBoundingClientRect().width;
        a[i].style.display = ''; a[i].style.whiteSpace = ''; a[i].style.width = '';
        var w = Math.min(cap, Math.max(120, one / 2 * 1.06 + 12));
        a[i].style.setProperty('--tk-w', Math.round(w) + 'px');
        // Awkward word breaks can push a third line; widen a little until two lines hold it all.
        for (var n = 0; n < 8 && a[i].scrollHeight > a[i].clientHeight + 1 && w < cap; n++) {
          w = Math.min(cap, w * 1.08);
          a[i].style.setProperty('--tk-w', Math.round(w) + 'px');
        }
        if (b[i]) b[i].style.setProperty('--tk-w', Math.round(w) + 'px');
      }
    }

    function size() {
      var dist = first.getBoundingClientRect().width;
      if (!dist) return;
      track.style.setProperty('--tk-dist', dist + 'px');
      track.style.setProperty('--tk-dur', Math.max(20, dist / SPEED_PX_PER_S).toFixed(1) + 's');
    }
    function refit() { fitTwoLines(); size(); }
    refit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
    if (phone) {
      if (phone.addEventListener) phone.addEventListener('change', refit);
      else if (phone.addListener) phone.addListener(refit);
    }
    if (window.ResizeObserver) new ResizeObserver(size).observe(first);

    if (pauseBtn) {
      pauseBtn.hidden = false;
      pauseBtn.addEventListener('click', function () {
        var paused = !root.classList.contains('is-paused');
        root.classList.toggle('is-paused', paused);
        pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        pauseBtn.setAttribute('title', paused ? 'Play the news ticker' : 'Pause the news ticker');
      });
    }
    root.setAttribute('data-state', 'ready');
  }

  function load() {
    fetch('/data/ai-news.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(render)
      .catch(gone);
  }

  // After page load, never blocking render.
  if (document.readyState === 'complete') load();
  else window.addEventListener('load', load);
})();
