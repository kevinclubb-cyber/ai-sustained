/* AI news ticker: reads /data/ai-news.json and fills the bar in #ai-ticker.
   Desktop: one row scrolling right to left. Phones: a still story card, one headline at a time,
   that moves on after a reading pause, with previous / pause / next, swipe, and the full list.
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
  var phone = window.matchMedia ? window.matchMedia('(max-width: 640px)') : null;
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var ICON = {
    prev: 'M15.5 5.5 9 12l6.5 6.5',
    next: 'M8.5 5.5 15 12l-6.5 6.5',
    pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
    play: 'M8 5.2v13.6L19 12z'
  };

  function gone() { if (root.parentNode) root.parentNode.removeChild(root); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name, filled) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICON[name]);
    if (filled) path.setAttribute('fill', 'currentColor');
    else { path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '2.2'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round'); }
    svg.appendChild(path);
    return svg;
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

  function storyLink(it, i, shown, opts) {
    var a = el('a', 'ai-ticker__link' + (opts && opts.cls ? ' ' + opts.cls : ''));
    a.setAttribute('href', it.url);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
    a.setAttribute('title', it.title.trim());
    a.setAttribute('data-rank', String(i + 1));
    a.setAttribute('data-outlet', it.source);
    if (opts && opts.copy) a.setAttribute('tabindex', '-1');
    a.appendChild(el('span', 'ai-ticker__headline', shown));
    a.appendChild(el('span', 'ai-ticker__src', (opts && opts.bareSource ? '' : '· ') + it.source));
    if (!(opts && opts.copy)) a.appendChild(el('span', 'ai-ticker__sr', ' (opens in new tab)'));
    return a;
  }

  // ---------------------------------------------------------------- desktop: the scrolling row
  function buildList(items, copy) {
    var ul = el('ul', 'ai-ticker__list' + (copy ? ' ai-ticker__dup' : ''));
    if (copy) ul.setAttribute('aria-hidden', 'true');
    items.forEach(function (it, i) {
      var full = it.title.trim();
      var shown = full.length > TRUNCATE_AT ? full.slice(0, TRUNCATE_AT - 1).replace(/\s+\S*$/, '') + '…' : full;
      var li = el('li', 'ai-ticker__item');
      li.appendChild(storyLink(it, i, shown, { copy: copy }));
      ul.appendChild(li);
    });
    return ul;
  }

  function buildMarquee(items) {
    var track = el('div', 'ai-ticker__track');
    var first = buildList(items, false);
    track.appendChild(first);
    track.appendChild(buildList(items, true));   // second copy makes the loop seamless
    viewport.textContent = '';
    viewport.appendChild(track);
    function size() {
      var dist = first.getBoundingClientRect().width;
      if (!dist) return;
      track.style.setProperty('--tk-dist', dist + 'px');
      track.style.setProperty('--tk-dur', Math.max(20, dist / SPEED_PX_PER_S).toFixed(2) + 's');
    }
    size();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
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
  }

  // ---------------------------------------------------------------- phones: the story card
  function buildCard(items) {
    var n = items.length, at = 0, timer = 0, paused = false, held = false, listOpen = false, userMoved = false;

    var card = el('div', 'ai-ticker__m');
    card.setAttribute('role', 'group');
    card.setAttribute('aria-roledescription', 'news carousel');
    card.setAttribute('aria-label', "Today's top AI news, one story at a time");

    var count = el('span', 'ai-ticker__m-count');
    var story = el('div', 'ai-ticker__m-story');
    story.setAttribute('aria-live', 'off');
    var progress = el('div', 'ai-ticker__m-progress');
    progress.setAttribute('aria-hidden', 'true');
    var bar = el('i');
    progress.appendChild(bar);

    var controls = el('div', 'ai-ticker__m-controls');
    function ctrl(cls, label, name, filled) {
      var b = el('button', 'ai-ticker__m-btn ' + cls);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.appendChild(icon(name, filled));
      return b;
    }
    var prevBtn = ctrl('is-prev', 'Previous story', 'prev', false);
    var playBtn = ctrl('is-play', 'Pause the stories', 'pause', true);
    playBtn.setAttribute('aria-pressed', 'false');
    var nextBtn = ctrl('is-next', 'Next story', 'next', false);
    var allBtn = el('button', 'ai-ticker__m-all', 'All ' + n);
    allBtn.type = 'button';
    allBtn.setAttribute('aria-expanded', 'false');
    allBtn.setAttribute('aria-controls', 'ai-ticker-all');
    controls.appendChild(prevBtn); controls.appendChild(playBtn); controls.appendChild(nextBtn); controls.appendChild(allBtn);

    var list = el('ol', 'ai-ticker__m-list');
    list.id = 'ai-ticker-all';
    list.hidden = true;
    items.forEach(function (it, i) {
      var li = el('li');
      li.appendChild(el('span', 'ai-ticker__m-rank', String(i + 1)));
      li.appendChild(storyLink(it, i, it.title.trim(), { bareSource: true }));
      list.appendChild(li);
    });

    card.appendChild(count); card.appendChild(story); card.appendChild(progress); card.appendChild(controls); card.appendChild(list);
    root.appendChild(card);

    function dwell(i) {   // reading time: longer headlines stay longer
      return Math.min(10000, Math.max(6000, 3500 + items[i].title.length * 55));
    }
    function active() { return phone && phone.matches; }
    function moving() { return active() && !paused && !held && !listOpen && !document.hidden && !(reduce && reduce.matches); }

    function show(i, announce) {
      at = (i + n) % n;
      story.setAttribute('aria-live', announce ? 'polite' : 'off');
      story.textContent = '';
      var a = storyLink(items[at], at, items[at].title.trim(), { bareSource: true });
      story.appendChild(a);
      // A headline too long for three lines steps down one size rather than being cut or growing the card.
      var h = a.querySelector('.ai-ticker__headline');
      if (h.scrollHeight > h.clientHeight + 1) story.classList.add('is-long'); else story.classList.remove('is-long');
      if (h.scrollHeight <= h.clientHeight + 1) story.classList.remove('is-tight');
      if (story.classList.contains('is-long') && h.scrollHeight > h.clientHeight + 1) story.classList.add('is-tight');
      count.textContent = (at + 1) + ' / ' + n;
      card.setAttribute('aria-label', "Today's top AI news, story " + (at + 1) + ' of ' + n);
      story.classList.remove('is-in'); void story.offsetWidth; story.classList.add('is-in');
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      progress.classList.remove('is-running'); void bar.offsetWidth;
      if (!moving()) return;
      var ms = dwell(at);
      bar.style.animationDuration = ms + 'ms';
      progress.classList.add('is-running');
      timer = setTimeout(function () { show(at + 1, false); }, ms);
    }
    function go(step) { userMoved = true; show(at + step, true); }

    prevBtn.addEventListener('click', function () { go(-1); });
    nextBtn.addEventListener('click', function () { go(1); });
    playBtn.addEventListener('click', function () {
      paused = !paused;
      playBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      playBtn.setAttribute('aria-label', paused ? 'Play the stories' : 'Pause the stories');
      playBtn.textContent = '';
      playBtn.appendChild(icon(paused ? 'play' : 'pause', true));
      schedule();
    });
    allBtn.addEventListener('click', function () {
      listOpen = !listOpen;
      list.hidden = !listOpen;
      allBtn.setAttribute('aria-expanded', listOpen ? 'true' : 'false');
      allBtn.textContent = listOpen ? 'Hide list' : 'All ' + n;
      card.classList.toggle('is-open', listOpen);
      schedule();
    });

    // Hold still while a finger or the keyboard is on the card; resume a moment after.
    card.addEventListener('focusin', function () { held = true; schedule(); });
    card.addEventListener('focusout', function (e) { if (!card.contains(e.relatedTarget)) { held = false; schedule(); } });
    var x0 = null, y0 = null;
    story.addEventListener('touchstart', function (e) { held = true; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; schedule(); }, { passive: true });
    story.addEventListener('touchend', function (e) {
      held = false;
      if (x0 !== null) {
        var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(dx < 0 ? 1 : -1); x0 = null; return; }
      }
      x0 = null;
      schedule();
    }, { passive: true });
    document.addEventListener('visibilitychange', schedule);
    if (phone) { if (phone.addEventListener) phone.addEventListener('change', schedule); else if (phone.addListener) phone.addListener(schedule); }

    show(0, false);
    return { userMoved: function () { return userMoved; } };
  }

  // ---------------------------------------------------------------- start
  function render(data) {
    var clean = cleanItems(data);
    if (!clean) { gone(); return; }
    if (timeEl) timeEl.textContent = updatedLabel(clean.made);
    buildMarquee(clean.items);
    buildCard(clean.items);
    // One listener for every story link, wherever it is.
    root.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a.ai-ticker__link');
      if (!a) return;
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'ticker_click', ticker_rank: Number(a.getAttribute('data-rank')), ticker_outlet: a.getAttribute('data-outlet') });
    });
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
