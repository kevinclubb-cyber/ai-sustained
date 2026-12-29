(function () {
  'use strict';
  var d = document, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return [].slice.call((c || d).querySelectorAll(s)); }
  function mmss(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  function track(name, params) { if (typeof gtag === 'function') { params = params || {}; params.transport_type = 'beacon'; gtag('event', name, params); } }

  /* Pause motion: one key for everything that moves by itself (the fluid patterns, the tape, the floating
     pieces, the fact reel). The choice is kept on this device and nothing else is stored. With reduced motion
     set on the device the page starts still, and this key is the reader's way to play it. */
  var root = d.documentElement, fluid = window.AISFluid, motionHooks = [];
  var still = root.classList.contains('motion-off') || (reduce && !root.classList.contains('motion-on'));
  function setMotion(off) {
    still = off;
    root.classList.toggle('motion-off', off);
    if (!off) root.classList.add('motion-on');
    if (fluid) fluid.setPaused(off);
    try { localStorage.setItem('ais_motion', off ? 'off' : 'on'); } catch (e) {}
    $$('[data-motion]').forEach(motionLabel);
    motionHooks.forEach(function (h) { h(off); });
  }
  function motionLabel(k) {
    var say = still ? 'Play motion' : 'Pause motion';
    k.classList.toggle('is-off', still);
    k.setAttribute('aria-label', say);
    k.title = say;
  }
  $$('[data-motion]').forEach(function (k) {
    k.hidden = false;
    motionLabel(k);
    k.addEventListener('click', function () { setMotion(!still); });
  });
  if (fluid) {
    if (root.classList.contains('motion-off')) fluid.setPaused(true);
    fluid.start(d);
  }

  /* reading progress */
  var prog = $('#prog');
  if (prog) {
    var queued = false;
    var paint = function () { queued = false; var h = d.documentElement.scrollHeight - innerHeight; prog.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')'; };
    addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
    paint();
  }

  /* reveal on scroll: only hides what is still below the fold when this runs */
  if ('IntersectionObserver' in window && !still) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    $$('[data-rv]').forEach(function (el) {
      if (el.getBoundingClientRect().top > innerHeight * 0.92) { el.classList.add('rv'); io.observe(el); }
    });
  }

  /* hero number counts up */
  $$('[data-count]').forEach(function (el) {
    var m = el.textContent.match(/^(\D*)(\d[\d,]*)(.*)$/);
    if (!m || still) return;
    var n = parseInt(m[2].replace(/,/g, ''), 10);
    if (!(n >= 10)) return;
    el.style.minWidth = el.offsetWidth + 'px';
    var t0 = null;
    var step = function (ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / 1200), e = 1 - Math.pow(1 - p, 3);
      el.textContent = m[1] + Math.round(n * e).toLocaleString('en-GB') + m[3];
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = m[1] + '0' + m[3];
    requestAnimationFrame(step);
  });

  /* carousels: native scrollers with keys, arrows and (for the fact reel) a timed advance */
  $$('[data-car]').forEach(function (car) {
    var tr = $('[data-track]', car);
    if (!tr) return;
    var items = [].slice.call(tr.children), prev = $('[data-prev]', car), next = $('[data-next]', car), now = $('[data-now]', car);
    function idx() {
      var c = tr.scrollLeft + tr.clientWidth / 2, best = 0, bd = Infinity;
      items.forEach(function (it, i) { var dd = Math.abs(it.offsetLeft + it.offsetWidth / 2 - c); if (dd < bd) { bd = dd; best = i; } });
      return best;
    }
    function go(i, smooth) {
      i = Math.max(0, Math.min(items.length - 1, i));
      var it = items[i];
      tr.scrollTo({ left: it.offsetLeft - (tr.clientWidth - it.offsetWidth) / 2, behavior: (reduce || smooth === false) ? 'auto' : 'smooth' });
    }
    if (prev) prev.addEventListener('click', function () { go(idx() - 1); });
    if (next) next.addEventListener('click', function () { go(idx() + 1); });
    tr.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(idx() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx() - 1); }
    });
    var here = $('.here', tr);
    if (here) go(items.indexOf(here), false);

    if (!car.hasAttribute('data-reel')) return;
    var bars = $$('.reel-bars i', car), toggle = $('[data-toggle]', car);
    var cur = 0, timer = null, paused = still, byKey = still, held = false, inview = false, ended = false;
    function dur(i) { return Math.max(3800, items[i].textContent.trim().split(/\s+/).length * 330 + 1400); }
    function label() { if (toggle) { toggle.textContent = ended ? 'Replay' : paused ? 'Play' : 'Pause'; toggle.setAttribute('aria-pressed', paused ? 'true' : 'false'); } }
    function run() {
      clearTimeout(timer);
      bars.forEach(function (b, k) { b.className = k < cur ? 'done' : ''; });
      if (now) now.textContent = cur + 1;
      var b = bars[cur];
      if (!b) return;
      if (paused || held || !inview) { b.className = 'hold'; return; }
      void b.offsetWidth;
      var ms = dur(cur);
      b.style.setProperty('--dur', ms + 'ms');
      b.className = 'on';
      timer = setTimeout(function () {
        if (cur < items.length - 1) { go(cur + 1); }
        else { ended = true; paused = true; b.className = 'done'; label(); }
      }, ms);
    }
    var sq = false;
    tr.addEventListener('scroll', function () {
      if (sq) return; sq = true;
      requestAnimationFrame(function () { sq = false; var i = idx(); if (i !== cur) { cur = i; if (ended && cur < items.length - 1) { ended = false; label(); } run(); } });
    }, { passive: true });
    if (toggle) toggle.addEventListener('click', function () {
      byKey = false;
      if (ended) { ended = false; paused = false; cur = 0; go(0); } else { paused = !paused; }
      label(); run();
    });
    /* the Pause motion key holds the reel too, and gives it back only if it was the key that stopped it */
    motionHooks.push(function (off) {
      if (off && !paused && !ended) { paused = true; byKey = true; label(); run(); }
      else if (!off && byKey && paused && !ended) { byKey = false; paused = false; label(); run(); }
    });
    function hold(v) { return function () { if (held !== v) { held = v; run(); } }; }
    tr.addEventListener('pointerdown', hold(true));
    addEventListener('pointerup', hold(false));
    addEventListener('pointercancel', hold(false));
    if (matchMedia('(hover: hover)').matches) { tr.addEventListener('mouseenter', hold(true)); tr.addEventListener('mouseleave', hold(false)); }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { inview = es[0].isIntersecting; run(); }, { threshold: 0.6 }).observe(tr);
    } else { inview = true; }
    label(); run();
  });

  /* flip cards */
  $$('.flip').forEach(function (f) {
    f.addEventListener('click', function () { var on = f.classList.toggle('on'); f.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  });

  /* cards lean towards the pointer */
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    $$('.tilt').forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg');
      });
      c.addEventListener('pointerleave', function () { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
    });
  }

  /* the top of a story leans a little towards the pointer */
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    $$('[data-par]').forEach(function (st) {
      st.addEventListener('pointermove', function (e) {
        var r = st.getBoundingClientRect();
        st.style.setProperty('--px', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
        st.style.setProperty('--py', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
      });
      st.addEventListener('pointerleave', function () { st.style.removeProperty('--px'); st.style.removeProperty('--py'); });
    });
  }

  /* tiles and keys press down (the chime, further down, owns its own keys while it plays, and its B always) */
  $$('.tile').forEach(function (t) {
    t.addEventListener('pointerdown', function () {
      if (t.parentNode.hasAttribute('data-chime-b') || (chimeBusy && t.closest('[data-chime]'))) return;
      t.classList.add('pressed'); setTimeout(function () { t.classList.remove('pressed'); }, 260);
    });
  });
  $$('.b3d').forEach(function (k) {
    k.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') k.classList.add('pressed'); });
    k.addEventListener('keyup', function () { k.classList.remove('pressed'); });
    k.addEventListener('blur', function () { k.classList.remove('pressed'); });
  });

  /* copy link: shown only when script is on */
  $$('[data-copy]').forEach(function (b) {
    b.hidden = false;
    b.addEventListener('click', function () {
      var t = b.textContent, done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = t; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(b.getAttribute('data-copy')).then(done, function () {});
    });
  });

  /* live counters, worked out from the story's own figures */
  $$('[data-counters]').forEach(function (box) {
    var lanes = $$('[data-rate]', box);
    if (!lanes.length) return;
    var t0 = performance.now(), clock = $('[data-clock]', box);
    lanes.forEach(function (l) { l.setAttribute('data-static', l.innerHTML); });
    var tick = function () {
      var s = (performance.now() - t0) / 1000;
      lanes.forEach(function (l) {
        var v = parseFloat(l.getAttribute('data-rate')) * s, dec = parseInt(l.getAttribute('data-dec'), 10) || 2;
        l.firstChild.nodeValue = l.getAttribute('data-prefix') + v.toFixed(dec);
      });
      if (clock) clock.textContent = mmss(s);
    };
    lanes.forEach(function (l) { l.innerHTML = ' <small>' + l.getAttribute('data-per') + '</small>'; l.insertBefore(d.createTextNode(''), l.firstChild); });
    tick(); setInterval(tick, 100);
  });

  /* audio overview: one player, chapters, read-along line, and a mini bar that follows the reader */
  $$('[data-audio]').forEach(function (box) {
    var au = $('audio', box);
    if (!au) return;
    au.removeAttribute('controls');
    var mini = $('[data-mini]'), plays = $$('[data-play]', box).concat(mini ? $$('[data-play]', mini) : []);
    var wave = $('[data-wave]', box), bars = wave ? $$('i', wave) : [], curEl = $('[data-cur]', box), durEl = $('[data-dur]', box), cap = $('[data-cap]', box), miniT = mini ? $('[data-mini-t]', mini) : null;
    var chaps = $$('[data-at]', box), caps = [], total = parseFloat(box.getAttribute('data-dur')) || 0, lastCap = -1, started = false, visible = true;
    try { caps = JSON.parse(($('[data-caps]', box) || {}).textContent || '[]'); } catch (e) { caps = []; }
    function dur() { return (isFinite(au.duration) && au.duration) || total || 0; }
    function setPlaying(on) {
      box.classList.toggle('playing', on);
      plays.forEach(function (p) { p.classList.toggle('playing', on); p.setAttribute('aria-label', on ? 'Pause the audio' : 'Play the audio'); var l = $('[data-play-l]', p); if (l) l.textContent = on ? 'Pause' : (au.currentTime > 0.5 ? 'Resume' : l.getAttribute('data-idle')); });
      if (mini) mini.classList.toggle('show', on && !visible);
    }
    function paintAudio() {
      var t = au.currentTime, D = dur(), p = D ? t / D : 0;
      bars.forEach(function (b, i) { b.classList.toggle('on', (i + 0.5) / bars.length <= p); });
      if (curEl) curEl.textContent = mmss(t);
      if (durEl && D) durEl.textContent = mmss(D);
      if (miniT) miniT.textContent = mmss(t) + ' / ' + mmss(D);
      if (wave) wave.setAttribute('aria-valuenow', Math.round(t));
      var ci = -1;
      for (var i = 0; i < caps.length; i++) if (t >= caps[i].at - 0.05) ci = i;
      if (cap && ci !== lastCap) { lastCap = ci; cap.textContent = ci >= 0 ? caps[ci].text : ''; cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap'); }
      var ch = -1;
      chaps.forEach(function (c, i) { if (t >= parseFloat(c.getAttribute('data-at')) - 0.05) ch = i; });
      chaps.forEach(function (c, i) { c.classList.toggle('is-on', i === ch && (t > 0 || !au.paused)); });
    }
    function toggle() {
      if (au.paused) { var pr = au.play(); if (pr && pr.catch) pr.catch(function () {}); } else { au.pause(); }
    }
    /* Jumping needs a host that serves part of a file on request. Where one does not (some local
       preview servers), the jump is lost, so the file is loaded whole once and the jump made again. */
    var want = 0, wantAt = 0, whole = false;
    function recheck() {
      if (whole || Date.now() - wantAt < 700 || au.seeking || Math.abs(au.currentTime - want) < 4 || !window.fetch || !window.URL) return;
      whole = true;
      var playing = !au.paused, t = want;
      fetch(au.currentSrc || au.src).then(function (r) { return r.blob(); }).then(function (b) {
        var ready = function () { au.removeEventListener('loadedmetadata', ready); try { au.currentTime = t; } catch (e) {} if (playing) { var pr = au.play(); if (pr && pr.catch) pr.catch(function () {}); } };
        au.addEventListener('loadedmetadata', ready);
        au.src = URL.createObjectURL(b);
        au.load();
      }).catch(function () {});
    }
    function seek(t) {
      t = Math.max(0, Math.min(dur() - 0.2, t));
      try { au.currentTime = t; } catch (e) {}
      want = t; wantAt = Date.now();
      if (!whole && t > 1) setTimeout(recheck, 800);
      paintAudio();
    }
    plays.forEach(function (p) { p.addEventListener('click', toggle); });
    au.addEventListener('play', function () { setPlaying(true); if (!started) { started = true; track('audio_start', { content_id: box.getAttribute('data-id') }); } });
    au.addEventListener('pause', function () { setPlaying(false); });
    au.addEventListener('ended', function () { setPlaying(false); track('audio_complete', { content_id: box.getAttribute('data-id') }); });
    au.addEventListener('timeupdate', paintAudio);
    au.addEventListener('loadedmetadata', paintAudio);
    if (wave) {
      var at = function (e) { var r = wave.getBoundingClientRect(); seek(dur() * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
      var drag = false;
      wave.addEventListener('pointerdown', function (e) { drag = true; at(e); });
      addEventListener('pointermove', function (e) { if (drag) at(e); });
      addEventListener('pointerup', function () { drag = false; });
      wave.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); seek(au.currentTime + 5); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); seek(au.currentTime - 5); }
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
      });
    }
    /* chapter keys in the player, and "Hear it" keys beside the sections they match */
    chaps.concat($$('[data-hear]')).forEach(function (c) { c.addEventListener('click', function () { seek(parseFloat(c.getAttribute('data-at'))); if (au.paused) toggle(); }); });
    if ('IntersectionObserver' in window && mini) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; mini.classList.toggle('show', !au.paused && !visible); }, { threshold: 0.15 }).observe(box);
    }
    paintAudio();
  });

  /* index: day dividers. The build puts the stories under two: the newest story's day, with its date, and
     "Earlier". Here the first is called Today or Yesterday when it is, by the UK calendar. */
  var grid = $('[data-grid]');
  function ukDay(t) {
    try {
      var p = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(t).forEach(function (x) { p[x.type] = x.value; });
      return p.year + '-' + p.month + '-' + p.day;
    } catch (e) { return ''; }
  }
  if (grid) {
    var today = ukDay(new Date()), ymd = today.split('-'), yesterday = '';
    if (today) yesterday = new Date(Date.UTC(+ymd[0], +ymd[1] - 1, +ymd[2] - 1)).toISOString().slice(0, 10);
    $$('[data-day]', grid).forEach(function (dv) {
      var day = dv.getAttribute('data-day'), rel = day === today ? 'Today' : day === yesterday ? 'Yesterday' : '', tag = $('.tag', dv);
      if (rel && tag) { tag.classList.add('live'); tag.insertBefore(d.createTextNode(rel + ' \u00b7 '), $('time', tag)); }
    });
  }
  /* a divider shows only while a story under it shows; the last-visit line only with every story showing */
  function tidyDividers(all) {
    var cur = null, seen = false;
    [].slice.call(grid.children).forEach(function (k) {
      if (k.hasAttribute('data-day')) { if (cur) cur.hidden = !seen; cur = k; seen = false; }
      else if (k.hasAttribute('data-topic') && !k.hidden) seen = true;
    });
    if (cur) cur.hidden = !seen;
    $$('[data-since-line]', grid).forEach(function (l) { l.hidden = !all; });
  }

  /* index: topic filter. One key opens a menu of topics; choosing one sorts the stories under the row, and the
     headline story above it stays put. The page address carries the choice (/news/#topic=slug), so a topic can be
     linked to: the topic label on a story page does. Every word comes from the page (config.json), none from here. */
  (function () {
    var box = $('[data-filt]'), key = box && $('[data-filt-key]', box), menu = box && $('.filt-menu', box);
    if (!box || !key || !menu || !grid) return;
    var opts = $$('[data-filter]', menu), cards = $$('[data-topic]', grid), none = $('[data-none]', grid);
    var now = $('[data-filt-now]'), nowName = now && $('[data-filt-name]', now), nowCount = now && $('[data-filt-count]', now);
    var nowTag = now && $('.tag', now), clear = now && $('[data-filt-clear]', now), tone = '';
    function checked() { return opts.filter(function (o) { return o.getAttribute('aria-checked') === 'true'; })[0] || opts[0]; }
    function open(focus) {
      menu.hidden = false;
      key.setAttribute('aria-expanded', 'true');
      if (focus) (focus === 'last' ? opts[opts.length - 1] : checked()).focus();
    }
    function close(back) {
      if (menu.hidden) return;
      menu.hidden = true;
      key.setAttribute('aria-expanded', 'false');
      if (back) key.focus();
    }
    function apply(opt, quiet) {
      var f = opt.getAttribute('data-filter'), all = f === '*', any = false;
      opts.forEach(function (o) { o.setAttribute('aria-checked', o === opt ? 'true' : 'false'); });
      cards.forEach(function (card) { card.hidden = !(all || card.getAttribute('data-topic') === f); any = any || !card.hidden; });
      tidyDividers(all);
      if (none) none.hidden = any;
      key.classList.toggle('is-on', !all);
      if (now) {
        now.hidden = all;
        nowName.textContent = all ? '' : $('.filt-name', opt).textContent;
        nowCount.textContent = all ? '' : opt.getAttribute('data-count');
        if (tone) nowTag.classList.remove(tone);
        tone = (opt.className.match(/\bt-[a-z]+\b/) || [''])[0];
        if (tone) nowTag.classList.add(tone);
      }
      if (!quiet) {
        try { history.replaceState(null, '', all ? location.pathname + location.search : '#topic=' + opt.getAttribute('data-slug')); } catch (e) {}
      }
    }
    key.addEventListener('click', function () { if (menu.hidden) open(); else close(); });
    key.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(e.key === 'ArrowUp' ? 'last' : 'first'); }
    });
    opts.forEach(function (o, i) {
      o.tabIndex = -1;
      o.addEventListener('click', function () { apply(o); close(true); });
      o.addEventListener('keydown', function (e) {
        var to = e.key === 'ArrowDown' ? (i + 1) % opts.length : e.key === 'ArrowUp' ? (i + opts.length - 1) % opts.length
          : e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1 : -1;
        if (to > -1) { e.preventDefault(); opts[to].focus(); }
        else if (e.key === 'Tab') close();
      });
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); close(true); } });
    d.addEventListener('click', function (e) { if (!box.contains(e.target)) close(); });
    if (clear) clear.addEventListener('click', function () { apply(opts[0]); key.focus(); });
    function fromHash(arrive) {
      var m = /^#topic=([a-z0-9-]+)$/.exec(location.hash), hit = m && opts.filter(function (o) { return o.getAttribute('data-slug') === m[1]; })[0];
      if (hit) {
        apply(hit, true);
        if (arrive) {
          var head = d.getElementById('all-h');
          if (head) setTimeout(function () { head.scrollIntoView({ block: 'start' }); }, 0);
        }
      } else if (!arrive && checked() !== opts[0]) apply(opts[0], true);
    }
    fromHash(true);
    window.addEventListener('hashchange', function () { fromHash(false); });
  })();

  /* index: "Remember my place". Nothing is kept until the reader presses the key. Then the time of the visit is
     kept in this browser (ais_news_last_visit, the only thing stored) and never sent anywhere. On the next visit
     the hero is shorter (the early script in the page head adds html.news-back), stories published or updated
     since are tagged, a line marks where the last visit ended, and the hero says how many are new. The time moves
     on after five seconds on the page or the first scroll. "Forget my place" deletes it. Labels: config.json. */
  (function () {
    var box = $('[data-since]'), key = box && $('[data-since-key]', box), note = $('[data-since-note]');
    if (!box || !key || !grid) return;
    var KEY = 'ais_news_last_visit', L = {};
    try { L = JSON.parse(box.getAttribute('data-labels')) || {}; } catch (e) { return; }
    function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
    function put(v) {
      try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); return true; } catch (e) { return false; }
    }
    var timer = 0;
    function say(text) {
      if (!note) return;
      note.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(function () { note.textContent = ''; }, 9000);
    }
    function label() {
      var on = !!get();
      key.textContent = on ? L.forget : L.remember;
      key.title = on ? '' : L.remember_hint;
      /* what it remembers, in words on the page (a title alone never shows on a phone) */
      var why = $('[data-since-why]'), text = on ? L.explain_on : L.explain_off;
      if (why && text) { why.textContent = text; why.hidden = false; if (!why.id) why.id = 'since-why'; key.setAttribute('aria-describedby', why.id); }
    }
    box.hidden = false;
    label();
    key.addEventListener('click', function () {
      if (get()) { put(''); root.classList.remove('news-back'); $$('.fresh-count').forEach(function (x) { x.remove(); }); say(L.forgotten); }
      else say(put(new Date().toISOString()) ? L.saved : L.blocked);
      label();
    });

    var last = Date.parse(get() || '');
    if (isNaN(last)) return;
    var cards = $$('.home [data-topic]'), fresh = 0, lastNew = null;
    cards.forEach(function (c) {
      var isNew = Date.parse(c.getAttribute('data-pub')) > last, isUpd = !isNew && Date.parse(c.getAttribute('data-at')) > last;
      if (isNew) lastNew = c;
      if (!isNew && !isUpd) return;
      fresh++;
      /* a sticker on the card's top panel, placed over it so nothing below moves */
      var t = d.createElement('span'), top = $('.card-top', c);
      t.className = 'tag live fresh';
      t.innerHTML = '<i></i>';
      t.appendChild(d.createTextNode(isNew ? L.new_tag : L.update_tag));
      if (top) top.appendChild(t);
    });
    /* the line goes under the last new story in the list, unless every story is new; when only the headline
       story is new, its tag says so and no line is needed */
    if (lastNew && lastNew.parentNode === grid && lastNew !== cards[cards.length - 1]) {
      var when = '';
      try {
        when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(last));
      } catch (e) {}
      var line = d.createElement('div'), lt = d.createElement('span');
      line.className = 'day since-line';
      line.setAttribute('data-since-line', '');
      lt.className = 'tag';
      lt.innerHTML = '<i></i>';
      lt.appendChild(d.createTextNode(L.line + (when ? ' \u00b7 ' + when : '')));
      line.appendChild(lt);
      grid.insertBefore(line, lastNew.nextSibling);
    }
    /* how many are new, in the hero. With html.news-back the hero's own tags are hidden from the first paint and
       the row keeps its height, so this lands without moving anything. */
    var tags = $('.home .tags');
    if (tags) {
      var ct = d.createElement('span');
      ct.className = 'tag fresh-count' + (fresh ? ' live' : '');
      ct.style.setProperty('--i', '1');
      ct.innerHTML = '<i></i>';
      ct.appendChild(d.createTextNode(fresh ? (fresh === 1 ? L.count_one : String(L.count_many).replace('{n}', fresh)) : L.count_none));
      tags.appendChild(ct);
    }
    /* the visit counts once the reader has had a look */
    var done = false;
    function stamp() {
      if (done) return;
      done = true;
      removeEventListener('scroll', stamp);
      if (get()) put(new Date().toISOString());
    }
    setTimeout(stamp, 5000);
    addEventListener('scroll', stamp, { passive: true });
  })();

  /* BREAKING chime (index page). Pressing the B plays one eight-note Westminster phrase, one note for each letter.
     The B sinks deep into its base and springs back; the other seven hop on their own notes. Nothing sounds until
     the B is pressed, and presses made while it plays are ignored. The notes are made in the browser (no sound
     file), and the keys are moved by the audio clock, so sound and movement stay together.
     Tuning: CHIME for the notes, times and volume; pressB and hopKey for the movement; strike for the tone. */
  var chimeBusy = false;
  (function () {
    var group = $('[data-chime]');
    if (!group || !group.firstElementChild) return;
    var CHIME = {
      notes: [329.63, 261.63, 293.66, 196.00, 196.00, 293.66, 329.63, 261.63],   /* E4 C4 D4 G3, then G3 D4 E4 C4 */
      onsets: [0, 400, 800, 1200, 2000, 2400, 2800, 3200],                       /* ms from the shared start */
      length: 5400,   /* ms: the whole phrase, with the last note dying away */
      level: 0.35,    /* master volume */
      lead: 0.05,     /* s from the press to the first note, once the audio clock is running */
      wait: 2000,     /* ms to wait for the browser's sound before giving up */
      press: 380,     /* ms: the B's press and spring */
      hop: 240        /* ms: each later key's hop */
    };
    function clamp(lo, v, hi) { return Math.max(lo, Math.min(v, hi)); }
    /* A pose is [px down from rest, widen, squash, shade 0 to 1]. A track is a list of [ms, pose, how to ease in]. */
    function pressB(H) {   /* down hard, a short hold at the bottom, spring up past rest, settle */
      var D = clamp(10, 0.18 * H, 24), U = clamp(6, 0.10 * H, 14), S = clamp(2, 0.025 * H, 4), rest = [0, 1, 1, 0];
      return [[0, rest], [80, [D, 1.06, 0.72, 1], 'in'], [125, [D, 1.06, 0.72, 1]], [220, [-U, 0.98, 1.05, 0], 'out'], [300, [S, 1.02, 0.97, 0]], [380, rest, 'out']];
    }
    function hopKey(H) {   /* up on the note, a small squash on landing */
      var up = clamp(5, 0.09 * H, 12), land = clamp(2, 0.025 * H, 4), rest = [0, 1, 1, 0];
      return [[0, rest], [65, [-up, 0.99, 1.03, 0], 'out'], [170, [land, 1.02, 0.97, 0]], [240, rest, 'out']];
    }
    function eased(t, how) { return how === 'in' ? t * t : how === 'out' ? 1 - Math.pow(1 - t, 3) : t * t * (3 - 2 * t); }
    function poseAt(trk, ms) {
      var i, a, b, k;
      if (ms <= trk[0][0]) return trk[0][1];
      for (i = 1; i < trk.length; i++) {
        if (ms <= trk[i][0]) {
          a = trk[i - 1]; b = trk[i]; k = eased((ms - a[0]) / (b[0] - a[0]), b[2]);
          return a[1].map(function (v, n) { return v + (b[1][n] - v) * k; });
        }
      }
      return trk[trk.length - 1][1];
    }
    function pulse(ms, len) { var top = len * 0.25; return ms <= 0 || ms >= len ? 0 : ms < top ? ms / top : 1 - (ms - top) / (len - top); }

    /* the B becomes a real button; the other letters stay decoration */
    var first = group.firstElementChild, btn = d.createElement('button'), note = d.createElement('span');
    btn.type = 'button';
    btn.className = first.className;
    btn.style.setProperty('--i', '0');
    btn.setAttribute('data-chime-b', '');
    btn.setAttribute('aria-label', (first.textContent || '').trim() + ': play the news chime');
    btn.title = 'Play the news chime';
    while (first.firstChild) btn.appendChild(first.firstChild);
    group.replaceChild(btn, first);
    group.removeAttribute('aria-hidden');
    var keys = $$('.tkey', group), faces = keys.map(function (k) { return k.firstElementChild; });
    keys.forEach(function (k, i) { (i ? k : faces[0]).setAttribute('aria-hidden', 'true'); });
    /* one note for each letter: a shorter name plays the first notes of the phrase (four letters: E C D G) */
    if (keys.length < CHIME.notes.length) {
      CHIME.notes = CHIME.notes.slice(0, keys.length);
      CHIME.onsets = CHIME.onsets.slice(0, keys.length);
      CHIME.length = CHIME.onsets[keys.length - 1] + 2200;
    }
    note.className = 'vh';
    note.setAttribute('role', 'status');
    group.appendChild(note);

    var AC = window.AudioContext || window.webkitAudioContext, ctx = null, master = null, voices = [];
    var run = 0, raf = 0, held = false, pressedAt = 0, t0 = null, page0 = 0, lag = 0, H = 0, rest = 0, tracks = [], phase = [];
    var idleHeld = false, bottomed = false, giveUp = 0, safety = 0, sleep = 0;

    /* drawing a key */
    function paint(face, p) {
      /* the edge under the face shrinks as the face goes down and grows as it rises, so the foot of the key
         stays on the ground; pushed past the ground it keeps a sliver of edge and sinks */
      var edge = Math.max(1.5, rest - p[0]);
      face.style.transform = 'translateY(' + (p[0] - rest).toFixed(2) + 'px) scaleX(' + p[1].toFixed(4) + ') scaleY(' + p[2].toFixed(4) + ')';
      face.style.setProperty('--d', (edge / p[2]).toFixed(2) + 'px');
      face.style.setProperty('--shade', (0.1 * p[3]).toFixed(3));
      face.style.setProperty('--shade2', (0.3 * p[3]).toFixed(3));
    }
    function shade(face, amount) {   /* still pages: a brief darkening in place of the movement */
      face.style.transform = '';
      face.style.removeProperty('--d');
      face.style.setProperty('--shade', (0.16 * amount).toFixed(3));
      face.style.setProperty('--shade2', (0.34 * amount).toFixed(3));
    }
    function wipe(face) { face.style.transform = ''; face.style.removeProperty('--d'); face.style.removeProperty('--shade'); face.style.removeProperty('--shade2'); }
    function holdIdle() {   /* stop the idle hop where it is and ease each key to rest, so only the chime moves them */
      if (still) return;
      idleHeld = true;
      keys.forEach(function (k) {
        var m = getComputedStyle(k).transform;
        k.style.animation = 'none';
        if (m && m !== 'none' && m !== 'matrix(1, 0, 0, 1, 0, 0)') {
          k.style.transform = m;
          void k.offsetWidth;
          k.style.transition = 'transform .16s ease-out';
          k.style.transform = 'none';
        }
      });
    }
    function freeIdle() {
      if (!idleHeld) return;
      idleHeld = false;
      keys.forEach(function (k) { k.style.animation = ''; k.style.transition = ''; k.style.transform = ''; });
    }
    function settle() { faces.forEach(wipe); freeIdle(); }

    /* sound: a soft, piano-like note from a few partials, the upper ones dying away sooner */
    function strike(freq, at, end) {
      [[1, 1, 0.62], [2, 0.42, 0.42], [3, 0.2, 0.3], [4, 0.09, 0.22], [5, 0.04, 0.16]].forEach(function (p) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = freq * p[0] * (1 + 0.00035 * p[0] * p[0]);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.5 * p[1], at + 0.006);
        g.gain.setTargetAtTime(0, at + 0.006, p[2]);
        o.connect(g);
        g.connect(master);
        o.start(at);
        o.stop(end);
        voices.push(o);
      });
    }
    function schedule() {
      var end = t0 + CHIME.length / 1000;
      master = ctx.createGain();
      master.gain.value = CHIME.level;
      master.gain.setValueAtTime(CHIME.level, end - 0.12);
      master.gain.linearRampToValueAtTime(0, end);
      master.connect(ctx.destination);
      CHIME.notes.forEach(function (f, i) { strike(f, t0 + CHIME.onsets[i] / 1000, end); });
      voices[voices.length - 1].onended = finish;   /* the audio clock says when the phrase is over */
      safety = setTimeout(finish, (t0 - ctx.currentTime) * 1000 + CHIME.length + 700);
    }
    function hush() {   /* stop whatever is sounding, with a short fade */
      var m = master, now;
      voices.forEach(function (o) { o.onended = null; });
      if (ctx && m) {
        now = ctx.currentTime;
        try { m.gain.cancelScheduledValues(now); m.gain.setValueAtTime(m.gain.value, now); m.gain.linearRampToValueAtTime(0, now + 0.04); } catch (e) {}
        voices.forEach(function (o) { try { o.stop(now + 0.06); } catch (e) {} });
        setTimeout(function () { try { m.disconnect(); } catch (e) {} }, 200);
      }
      voices = [];
      master = null;
    }
    function unlock() {
      clearTimeout(giveUp); clearTimeout(safety);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      chimeBusy = false;
      btn.removeAttribute('aria-disabled');
      clearTimeout(sleep);
      sleep = setTimeout(function () { if (!chimeBusy && ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) {} } }, 8000);
    }
    function finish() {   /* the phrase has played out */
      if (!chimeBusy) return;
      voices.forEach(function (o) { o.onended = null; });
      if (master) { try { master.disconnect(); } catch (e) {} }
      voices = [];
      master = null;
      settle();
      unlock();
    }
    function cancel(why) {   /* tab hidden, page left, or no sound: stop, put every key back, free the B */
      if (!chimeBusy) return;
      run++;
      hush();
      settle();
      unlock();
      if (why) note.textContent = why;
    }

    /* ms since the first note was heard. It follows the audio clock, less the delay the browser reports between
       making a sound and the speaker playing it; the page clock only smooths the steps in the audio clock. */
    function delay() { return Math.min(0.3, (ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000; }
    function heard(now) {
      var fresh = delay(), byPage, gap;
      if (Math.abs(fresh - lag) > 4) { page0 += fresh - lag; lag = fresh; }
      byPage = now - page0;
      gap = (ctx.currentTime - t0) * 1000 - lag - byPage;
      if (gap > 12 || gap < -70) { page0 -= gap; byPage += gap; }
      return byPage;
    }
    function begin() {
      var lead = CHIME.lead;
      lag = delay();
      /* If the first note cannot be heard within about a tenth of a second (slow speakers, wireless headphones),
         the B goes down at once, as it does when the sound is still waking, and springs back with its note. */
      if (lead * 1000 + lag > 110) held = true;
      if (held) lead = Math.max(lead, (90 - (performance.now() - pressedAt)) / 1000);   /* let the B reach the bottom first */
      t0 = ctx.currentTime + lead;
      page0 = performance.now() + lead * 1000 + lag;
      schedule();
    }
    function frame() {
      var now = performance.now(), ms, i, at, len, last = CHIME.onsets[CHIME.onsets.length - 1] + CHIME.hop;   /* the time now, not the frame's start: a busy page can run this late */
      raf = 0;
      if (!chimeBusy) return;
      ms = t0 === null ? -1 : heard(now);
      for (i = 0; i < faces.length; i++) {
        len = i ? CHIME.hop : CHIME.press;
        /* a B that went down before the sound was ready waits at the bottom, then only springs back with its note */
        at = i || !held ? ms - CHIME.onsets[i] : ms < 0 ? Math.min(now - pressedAt, 100) : 125 + ms;
        if (at <= 0 || phase[i] === 2) continue;
        if (at >= len) { wipe(faces[i]); phase[i] = 2; continue; }
        /* a slow frame must not skip the bottom of the press: show it once, then spring */
        if (!i && !bottomed && at >= 80) { bottomed = true; if (at > 125) at = 125; }
        phase[i] = 1;
        if (still) shade(faces[i], i || !held ? pulse(at, len) : ms < 0 ? Math.min(1, at / 60) : Math.max(0, 1 - ms / (len - 125)));
        else paint(faces[i], poseAt(tracks[i], at));
      }
      if (t0 !== null && ms > last + 60) { settle(); return; }   /* the keys are home; the last note is still dying away */
      raf = requestAnimationFrame(frame);
    }
    function play() {
      var mine, tf, m, wake;
      if (chimeBusy) return;
      chimeBusy = true;   /* set before anything can wait, so a second press cannot start a second phrase */
      mine = ++run;
      clearTimeout(sleep);
      btn.setAttribute('aria-disabled', 'true');
      note.textContent = '';
      faces.forEach(function (f) { f.classList.remove('pressed'); });
      tf = getComputedStyle(faces[1]).transform;
      m = /matrix\(([^)]+)\)/.exec(tf || '');
      rest = m ? -parseFloat(m[1].split(',')[5]) || 0 : 0;   /* how far a key face stands above its foot */
      H = faces[1].offsetHeight;
      tracks = faces.map(function (f, i) { return i ? hopKey(H) : pressB(H); });
      phase = faces.map(function () { return 0; });
      t0 = null;
      held = false;
      bottomed = false;
      pressedAt = performance.now();
      holdIdle();
      if (ctx && ctx.state === 'closed') ctx = null;
      try { if (!ctx && AC) ctx = new AC(); } catch (e) { ctx = null; }
      if (!ctx) { cancel('The chime could not play: this browser has no sound for web pages.'); return; }
      if (ctx.state === 'running') begin();
      else {
        held = true;   /* the B goes down at once and waits at the bottom for the sound */
        giveUp = setTimeout(function () { if (mine === run && t0 === null) cancel('The chime could not play: the sound did not start. Try again.'); }, CHIME.wait);
        try { wake = ctx.resume(); } catch (e) { wake = null; }
        if (wake && wake.then) {
          wake.then(function () {
            if (mine !== run || !chimeBusy || t0 !== null) return;
            clearTimeout(giveUp);
            if (ctx && ctx.state === 'running') begin(); else cancel('The chime could not play: the sound did not start. Try again.');
          }, function () { if (mine === run && chimeBusy && t0 === null) { clearTimeout(giveUp); cancel('The chime could not play: the sound did not start. Try again.'); } });
        }
      }
      raf = requestAnimationFrame(frame);
    }
    btn.addEventListener('click', play);
    d.addEventListener('visibilitychange', function () { if (d.hidden) cancel(); });
    addEventListener('pagehide', function () {
      cancel();
      clearTimeout(sleep);
      if (ctx && ctx.close) { try { ctx.close(); } catch (e) {} }
      ctx = null;
    });
  })();

  /* Reader's pass: the email box. Same HubSpot form as the home page's subscribe box, marked with where it came
     from. The address is never kept in the browser: only that this device signed up, or said no thanks (ais:mail,
     the key the daily games use, so nobody is asked twice). The early script in the head hides the pass before
     first paint for those readers. */
  (function () {
    var box = $('[data-pass]'), tag = $('[data-pass-go]');
    if (!box) return;
    var tagBox = tag && (tag.closest('.pass-hop') || tag);   /* the label and its splash, hidden together */
    var HS = 'https://api-eu1.hsforms.com/submissions/v3/integration/submit/148698319/fb5e2a95-a0e8-44c1-9529-571631ff2843';
    var form = $('[data-pass-form]', box), inp = $('input', form), go = $('button', form), st = $('[data-pass-status]', box), src = box.getAttribute('data-pass-source') || 'news';
    function keep(v) { try { localStorage.setItem('ais:mail', JSON.stringify(v)); } catch (e) {} }
    function say(k, bad) { st.className = 'pass-st' + (bad ? ' err' : ''); st.textContent = k ? box.getAttribute('data-pass-' + k) : ''; }
    function still() { return root.classList.contains('motion-off') || (matchMedia('(prefers-reduced-motion: reduce)').matches && !root.classList.contains('motion-on')); }
    if (tag) tag.addEventListener('click', function (e) {
      e.preventDefault();
      box.classList.remove('rv');
      box.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'center' });
      box.classList.remove('is-called'); void box.offsetWidth; box.classList.add('is-called');
      setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (x) { inp.focus(); } }, still() ? 0 : 650);
      track('select_content', { content_type: 'news_cta', content_id: 'pass_tag' });
    });
    /* The landing. The label's hop is a CSS loop (passHop, 7s); at 78% of it the label meets the ground, and the
       moving pattern behind it takes a drop there (AISFluid.drop), so the rings always start under the label
       whatever the loop has been through (a pointer holding it, a tab hidden). The label's own clock is read
       once a frame, only while its stage is on screen. Without WebGL there is nothing to disturb and nothing runs. */
    (function () {
      var stage = tag && tag.closest('.stage'), hop = tagBox;
      if (!stage || !fluid || !fluid.drop || !tag.getAnimations || !('IntersectionObserver' in window)) return;
      var LOOP = 7000, LAND = 0.78 * LOOP, seen = false, raf = 0, was = -1;
      function clock() {
        var as = tag.getAnimations(), i, a;
        for (i = 0; i < as.length; i++) { a = as[i]; if (a.animationName === 'passHop' && a.currentTime != null) { var t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null; return t && t.progress != null ? t.progress * LOOP : -1; } }
        return -1;
      }
      function tick() {
        raf = seen && !d.hidden ? requestAnimationFrame(tick) : 0;
        var now = clock();
        if (now >= 0 && was >= 0 && was < LAND && now >= LAND && now - was < 400 && !hop.hidden) {
          var r = hop.getBoundingClientRect();
          fluid.drop(stage, r.left + r.width / 2, r.bottom - 2);
        }
        was = now;
      }
      function wake() { if (seen && !d.hidden && !raf) { was = -1; raf = requestAnimationFrame(tick); } }
      new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; wake(); }).observe(stage);
      d.addEventListener('visibilitychange', wake);
    })();

    $('[data-pass-no]', box).addEventListener('click', function () {
      keep({ no: Date.now() }); box.hidden = true; if (tagBox) tagBox.hidden = true; root.classList.add('pass-off');
      track('news_pass_dismiss', { source: src });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { say('bad', true); inp.focus(); return; }
      go.disabled = true; say('sending');
      fetch(HS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        fields: [{ objectTypeId: '0-1', name: 'email', value: v }, { objectTypeId: '0-1', name: 'ai_lead_source', value: src }],
        context: { pageUri: location.href, pageName: d.title } }) })
        .then(function (r) {
          if (!r.ok) throw 0;
          keep({ in: Date.now() }); box.classList.add('is-in'); say('done'); if (tagBox) tagBox.hidden = true;
          track('generate_lead', { source: src });
        })
        .catch(function () { go.disabled = false; say('fail', true); });
    });
  })();

  /* which call to action was pressed (existing analytics only) */
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-cta]');
    if (a) track('select_content', { content_type: 'news_cta', content_id: a.getAttribute('data-cta') });
  });
})();
