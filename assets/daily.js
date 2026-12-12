/* AI Sustained Daily: one place that knows today's state of every daily game (12 Dec 2026).

   The home page cards, the switcher on each game page and every end screen read from here, so they cannot
   disagree about what has been played. Nothing new is stored: this only READS each game's own saved round
   (the keys the games already keep on this device) and re-reads them when the page is shown again, when the
   tab gets focus, when another tab changes them, and when the UK day rolls over.

   To add a game: add it to GAMES (order is the order of the "next game" cycle) and give it a state() reader.
   To switch a game off without removing it: set live to false. It then disappears from the switcher, the
   home cards (any element with data-daily-card="<id>") and the next-game cycle. Its page still works.

   window.AISDaily
     .today()                 UK date, YYYY-MM-DD
     .state(id)               { status: 'available' | 'progress' | 'done', line, go }
     .games()                 live games, in order
     .switcher(current)       redraws nav.games on a game page
     .end({ game, outcome, n, story, storyMount, nextMount })   fills the end screen: story, next move, email box
     .onChange(fn)            fn runs whenever saved state may have changed
*/
(function () {
  'use strict';
  var ICON = {
    penalty: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 7.6l4.2 3-1.6 4.9H9.4l-1.6-4.9z" fill="var(--forest, #1B4332)"/></svg>',
    oneshot: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2" opacity="0.35"/><path d="M12 3a9 9 0 0 1 8.6 11.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/></svg>',
    hundred: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="13" width="4" height="8" rx="1" fill="currentColor"/><rect x="10" y="3" width="4" height="18" rx="1" fill="currentColor"/><rect x="17" y="9" width="4" height="12" rx="1" fill="currentColor"/></svg>',
    stoppress: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M7 9h10M7 13h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M13.5 15.5l5-5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    outvoted: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="7" r="3.2" fill="currentColor"/><circle cx="18" cy="7" r="3.2" fill="currentColor"/><circle cx="12" cy="17" r="3.6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>'
  };
  var GAMES = [
    { id: 'penalty', name: 'Penalty', short: 'Penalty', url: '/penalty/', play: 'switch_penalty', live: true,
      pitch: 'Get the AI keeper to say the banned word' },
    { id: 'oneshot', name: 'Rate My Prompt', short: 'Rate My Prompt', url: '/one-shot/', play: 'switch_rmp', live: true,
      pitch: 'One prompt, marked out of 100' },
    { id: 'hundred', name: 'Asked 100 Times', short: '100 Times', url: '/100/', play: 'switch_hundred', live: true,
      pitch: "Guess the AI's top five answers" },
    { id: 'stoppress', name: 'Stop Press', short: 'Stop Press', url: '/stop-press/', play: 'switch_stoppress', live: true,
      pitch: 'Three headlines, one wrong word in each' },
    // Outvoted stays off until scripts/outvoted-run.mjs has recorded the three models' answers (see the notes in
    // functions/api/outvoted.js). Then change false to true here: that is the only switch.
    { id: 'outvoted', name: 'Outvoted', short: 'Outvoted', url: '/outvoted/', play: 'switch_outvoted', live: false,
      pitch: 'Would you switch if the AI disagreed?' }
  ];

  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()); }
  function read(store) { try { return JSON.parse(localStorage.getItem(store)) || {}; } catch (e) { return {}; } }
  function s(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // ---------- one reader per game: what does this device hold for today? ----------
  var READ = {
    penalty: function (d) {
      var m = (read('penalty:v1').history || {})[d];
      if (!m || !m.shots || !m.shots.length) return null;
      if (m.done) return { status: 'done', line: m.scored ? 'Scored on shot ' + m.shots.length : 'Kept out', score: m.scored ? 'shot ' + m.shots.length : 'kept out' };
      return { status: 'progress', line: s(m.shots.length, 'shot', 'shots') + ' taken, ' + (5 - m.shots.length) + ' left' };
    },
    oneshot: function (d) {
      var m = read('oneshot:v1')[d];
      if (!m || typeof m.score !== 'number' || m.output === '(The AI declined or gave no answer.)') return null;
      return { status: 'done', line: 'You scored ' + m.score + '/100', score: m.score + '/100' };
    },
    hundred: function (d) {
      var m = (read('hundred:v1').days || {})[d];
      if (!m) return null;
      var sc = m.score + (m.total ? '/' + m.total : '');
      if (m.done || m.lives <= 0 || (m.found || []).length === 5) return { status: 'done', line: 'You scored ' + sc, score: sc };
      if ((m.found || []).length || m.lives < 3) return { status: 'progress', line: (m.found || []).length + ' of 5 found, ' + s(m.lives, 'life', 'lives') + ' left' };
      return null;
    },
    stoppress: function (d) {
      var m = (read('stoppress:v1').days || {})[d];
      if (!m || !(m.picks || []).length) return null;
      if (m.done || m.picks.length >= 3) return { status: 'done', line: 'You caught ' + m.score + ' of 3', score: m.score + '/3' };
      return { status: 'progress', line: m.picks.length + ' of 3 drafts checked' };
    },
    outvoted: function (d) {
      var m = (read('outvoted:v1').days || {})[d];
      if (!m || m.first === null || m.first === undefined) return null;
      var W = { held: 'Held and right', switched: 'Switched and right', lost: 'Talked out of it', missed: 'Not today' };
      if (m.done && m.res) return { status: 'done', line: W[m.kind] || 'Played', score: m.res.right ? 'right' : 'wrong' };
      return { status: 'progress', line: 'First answer locked in' };
    }
  };
  function live() { return GAMES.filter(function (g) { return g.live; }); }
  function game(id) { return GAMES.filter(function (g) { return g.id === id; })[0]; }
  function state(id) {
    var r = null; try { r = READ[id] ? READ[id](today()) : null; } catch (e) {}
    r = r || { status: 'available', line: '' };
    r.go = r.status === 'done' ? 'Result' : r.status === 'progress' ? 'Resume' : 'Play';
    return r;
  }

  // ---------- change: tell everyone who asked ----------
  var subs = [], day = today();
  function fire() { day = today(); subs.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function onChange(fn) { subs.push(fn); }
  window.addEventListener('pageshow', function (e) { if (e.persisted) fire(); });       // back button
  window.addEventListener('focus', fire);
  window.addEventListener('storage', fire);                                              // another tab
  document.addEventListener('visibilitychange', function () { if (!document.hidden) fire(); });
  setInterval(function () { if (today() !== day) fire(); }, 30000);                      // midnight, UK time

  function track(name, p) { try { if (typeof gtag === 'function') gtag('event', name, p); } catch (e) {} }
  function untilMidnight() {
    var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    var h = +p.filter(function (x) { return x.type === 'hour'; })[0].value, m = +p.filter(function (x) { return x.type === 'minute'; })[0].value;
    var left = 24 * 60 - (h * 60 + m); return Math.floor(left / 60) + 'h ' + (left % 60) + 'm';
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- styles this file needs, so every page gets the same ones ----------
  var css = [
    '.games a .g-done{width:13px;height:13px;flex:none;margin-left:-2px}',
    '.games a[data-status="progress"]::after{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.85;flex:none}',
    '.games.g-many{border-radius:20px}.games.g-many a{position:relative;flex:1 1 0;min-width:0;flex-direction:column;gap:6px;padding:10px 3px 9px;white-space:normal;text-align:center;line-height:1.25;letter-spacing:.08em;font-size:9.5px;border-radius:16px}',
    '.games.g-many svg{display:block;width:16px;height:16px}.games.g-many a .g-done{position:absolute;top:5px;right:5px;margin:0;width:12px;height:12px}',
    '.games.g-many a[data-status="progress"]::after{position:absolute;top:8px;right:8px}',
    '@media (max-width:380px){.games.g-many a{font-size:8.5px;letter-spacing:.04em}}',
    '.d-story{display:block;width:100%;text-align:left;text-decoration:none;color:var(--paper,#F2ECD9);border:1px solid rgba(232,255,58,.5);border-radius:14px;padding:15px 16px 14px;background:linear-gradient(180deg,rgba(232,255,58,.1),rgba(232,255,58,.03));transition:border-color .2s,background .2s,transform .2s}',
    '.d-story:hover,.d-story:focus-visible{border-color:var(--acid,#E8FF3A);background:rgba(232,255,58,.14);outline:none;transform:translateY(-1px)}',
    '.d-story .ds-k{display:block;font:600 10px/1.3 var(--f-mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:var(--acid,#E8FF3A)}',
    '.d-story .ds-q{display:block;margin-top:8px;font:700 19px/1.22 var(--f-display,sans-serif);letter-spacing:-.01em;text-wrap:balance}',
    '.d-story .ds-t{display:block;margin-top:7px;font:400 13.5px/1.5 var(--f-body,sans-serif);color:var(--mint,#A9C5B4);text-wrap:pretty}',
    '.d-story .ds-t:empty{display:none}',
    '.d-story .ds-go{display:inline-block;margin-top:12px;font:700 12px/1 var(--f-display,sans-serif);letter-spacing:.02em;color:#0A0F0C;background:var(--acid,#E8FF3A);border-radius:9px;padding:10px 13px;box-shadow:0 3px 0 #9AAE12}',
    '.d-story:active .ds-go{transform:translateY(2px);box-shadow:0 1px 0 #9AAE12}',
    '.d-next{width:100%}.d-next .next-game{max-width:none}',
    '.d-card{width:100%;border:1px solid var(--line,rgba(242,236,217,.14));border-radius:14px;padding:14px 16px;text-align:left;background:rgba(10,15,12,.35)}',
    '.d-card h3{margin:0;font:600 10px/1.3 var(--f-mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:var(--acid,#E8FF3A)}',
    '.d-card ul{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:6px}',
    '.d-card li{display:flex;justify-content:space-between;gap:12px;font:500 14px/1.35 var(--f-body,sans-serif);color:var(--paper,#F2ECD9)}',
    '.d-card li a{color:inherit;text-decoration:none;border-bottom:1px solid rgba(242,236,217,.25)}.d-card li a:hover{color:var(--acid,#E8FF3A)}',
    '.d-card li b{font:600 13px/1.35 var(--f-mono,monospace);color:var(--acid,#E8FF3A);white-space:nowrap}',
    '.d-card p{margin:11px 0 0;font:400 13px/1.5 var(--f-body,sans-serif);color:var(--mint,#A9C5B4)}',
    '.d-card button{appearance:none;margin-top:12px;font:700 12px/1 var(--f-display,sans-serif);color:#0A0F0C;background:var(--acid,#E8FF3A);border:0;border-radius:9px;padding:10px 13px;box-shadow:0 3px 0 #9AAE12;cursor:pointer}',
    '.d-card button:active{transform:translateY(2px);box-shadow:0 1px 0 #9AAE12}',
    '.d-mail{box-sizing:border-box;width:100%;margin:12px 0 0;border:1px dashed rgba(169,197,180,.35);border-radius:14px;padding:14px 16px 13px;text-align:left;background:rgba(10,15,12,.35)}',
    '.d-mail[hidden]{display:none}.d-mail .dm-k{display:block;font:600 10.5px/1 var(--f-mono,monospace);letter-spacing:.16em;text-transform:uppercase;color:var(--mint,#A9C5B4)}',
    '.d-mail label{display:block;margin:8px 0 10px;font:600 16px/1.3 var(--f-display,sans-serif);color:var(--paper,#F2ECD9)}',
    '.d-mail .dm-row{display:flex;gap:8px;flex-wrap:wrap}',
    '.d-mail input{flex:1 1 180px;min-width:0;box-sizing:border-box;font:400 16px/1.2 var(--f-body,sans-serif);color:var(--paper,#F2ECD9);background:rgba(242,236,217,.06);border:1px solid rgba(169,197,180,.4);border-radius:10px;padding:11px 12px}',
    '.d-mail input::placeholder{color:rgba(242,236,217,.45)}.d-mail input:focus{outline:2px solid var(--acid,#E8FF3A);outline-offset:1px;border-color:transparent}',
    '.d-mail .dm-go{appearance:none;flex:0 0 auto;font:700 14px/1 var(--f-display,sans-serif);color:#0A0F0C;background:var(--acid,#E8FF3A);border:0;border-radius:10px;padding:13px 16px;box-shadow:0 4px 0 #9AAE12;cursor:pointer}',
    '.d-mail .dm-go:active{transform:translateY(3px);box-shadow:0 1px 0 #9AAE12}.d-mail .dm-go[disabled]{opacity:.6;cursor:default}',
    '.d-mail .dm-s{margin:10px 0 0;font:400 12px/1.5 var(--f-body,sans-serif);color:var(--mint,#A9C5B4)}.d-mail .dm-s a{color:inherit}',
    '.d-mail .dm-x{appearance:none;background:none;border:0;padding:0;margin:0 0 0 4px;font:inherit;color:inherit;text-decoration:underline;cursor:pointer}',
    '.d-mail .dm-st{margin:8px 0 0;font:600 13px/1.4 var(--f-body,sans-serif);color:var(--acid,#E8FF3A);min-height:0}.d-mail .dm-st.err{color:#FF8A7A}.d-mail .dm-st:empty{display:none}',
    '@media (prefers-reduced-motion:reduce){.d-story{transition:none}.d-story:hover{transform:none}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var TICK = '<svg class="g-done" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor" opacity=".22"/><path d="M4.4 8.3l2.4 2.4 4.8-5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- the switcher at the top of each game page ----------
  var current = null;
  function switcher(cur) {
    current = cur || current;
    var nav = document.querySelector('nav.games'); if (!nav) return;
    var gs = live();
    nav.classList.toggle('g-many', gs.length > 3);
    nav.innerHTML = gs.map(function (g) {
      var z = state(g.id), here = g.id === current;
      return '<a href="' + g.url + '"' + (here ? ' aria-current="page"' : '') + ' data-play="' + g.play + '" data-status="' + z.status + '"' +
        (z.status === 'done' ? ' title="Played today"' : '') + '>' + ICON[g.id] + '<span>' + esc(g.short) + (z.status === 'done' ? '<span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"> (played today)</span>' : '') + '</span>' + (z.status === 'done' ? TICK : '') + '</a>';
    }).join('');
    nav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { track('select_content', { content_type: 'game', content_id: a.getAttribute('data-play').replace('switch_', '').replace('rmp', 'oneshot'), source: a.getAttribute('data-play'), transport_type: 'beacon' }); });
    });
  }

  // ---------- the story: one link, matched to how the round went ----------
  // Each entry: the page to send the reader to and the question to put on the card. The page's real title and
  // summary are looked up in /search-index.json when the card is drawn, so they never go stale. Questions are
  // written from each page's own summary. Order matters: first match that has not been opened in this tab wins.
  var Q = {
    '/articles/A-British-Prompt/': 'Does being polite to an AI change what you get back?',
    '/articles/ai-made-simple/': 'What do you type when the box is empty?',
    '/articles/ai-curious/': 'What is the free habit that beats typing questions?',
    '/case-studies/teach-it-once/': 'What if you only had to write a good prompt once?',
    '/articles/ai-before-the-gp/': 'If the answer can change each time you ask, who checks it?',
    '/articles/slop-or-supper/': 'When does AI-assisted writing stop being slop and start being yours?'
  };
  var STORIES = {
    penalty: { won: ['/articles/A-British-Prompt/', '/articles/ai-curious/'], lost: ['/articles/ai-made-simple/', '/articles/ai-curious/'] },
    oneshot: { high: ['/case-studies/teach-it-once/', '/articles/A-British-Prompt/'], brief: ['/articles/ai-made-simple/', '/articles/ai-curious/'], style: ['/articles/A-British-Prompt/', '/articles/slop-or-supper/'] },
    hundred: { any: ['/articles/ai-before-the-gp/', '/articles/ai-made-simple/'] }
    // Stop Press and Outvoted name their own story for each round, from the function that serves them.
  };
  var index = null;
  function pages() {
    if (!index) index = fetch('/search-index.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { return (d && d.pages) || []; }).catch(function () { return []; });
    return index;
  }
  function seen() { try { return JSON.parse(sessionStorage.getItem('ais:read')) || []; } catch (e) { return []; } }
  function story(mount, opt) {
    if (!mount) return;
    var pick = opt.story;                                             // a game can name the story itself (Stop Press does)
    if (!pick) {
      var pool = (STORIES[opt.game] || {})[opt.outcome] || (STORIES[opt.game] || {}).any || [], sn = seen();
      var url = pool.filter(function (u) { return sn.indexOf(u) < 0; })[0] || pool[0];
      if (url) pick = { url: url, q: Q[url] };
    }
    if (!pick || !pick.url) { mount.hidden = true; return; }
    mount.hidden = false;
    mount.innerHTML = '<a class="d-story" href="' + esc(pick.url) + '"><span class="ds-k">Read next</span><span class="ds-q"></span><span class="ds-t"></span><span class="ds-go">Read it &rarr;</span></a>';
    var a = mount.firstChild, film = /^\/watch\//.test(pick.url);
    a.querySelector('.ds-q').textContent = pick.q || 'Read the story behind this round';
    if (film) { a.querySelector('.ds-k').textContent = 'Watch next'; a.querySelector('.ds-go').innerHTML = 'Watch it &rarr;'; }
    pages().then(function (ps) {
      var p = ps.filter(function (x) { return x.url === pick.url; })[0]; if (!p) return;
      a.querySelector('.ds-k').textContent = (film ? 'Watch next' : 'Read next') + ' · ' + (p.ref || p.type || 'AI Sustained');
      a.querySelector('.ds-t').textContent = (pick.q ? p.title : p.summary) || '';
      if (!pick.q) a.querySelector('.ds-q').textContent = p.title;
    });
    a.addEventListener('click', function () {
      try { var sn = seen(); if (sn.indexOf(pick.url) < 0) { sn.push(pick.url); sessionStorage.setItem('ais:read', JSON.stringify(sn.slice(-20))); } } catch (e) {}
      track('select_content', { content_type: 'article', content_id: pick.url, source: opt.game + '_end', matched: opt.outcome || 'story', transport_type: 'beacon' });
    });
  }

  // ---------- by email: one quiet, opt-in box under a finished round ----------
  // Sends the address to the same HubSpot form as the home page's subscribe box, marked with the game it came
  // from. Never shown before a round is finished. "No thanks" hides it for 30 days; once someone has signed up
  // it is not shown again on this device. The address itself is never kept in the browser.
  var HS = 'https://api-eu1.hsforms.com/submissions/v3/integration/submit/148698319/fb5e2a95-a0e8-44c1-9529-571631ff2843';
  function mailState() { try { return JSON.parse(localStorage.getItem('ais:mail')) || {}; } catch (e) { return {}; } }
  function mailSet(v) { try { localStorage.setItem('ais:mail', JSON.stringify(v)); } catch (e) {} }
  function mail(opt) {
    var after = opt.nextMount || document.getElementById('d-next'); if (!after || !after.parentNode) return;
    var old = document.getElementById('d-mail'); if (old) old.parentNode.removeChild(old);
    var ms = mailState();
    if (ms.in || (ms.no && Date.now() - ms.no < 30 * 864e5)) return;
    var f = document.createElement('form'); f.id = 'd-mail'; f.className = 'd-mail'; f.noValidate = true;
    f.innerHTML = '<span class="dm-k">By email</span><label for="dm-e">Get the next issue in your inbox.</label>' +
      '<div class="dm-row"><input type="email" id="dm-e" name="email" placeholder="you@example.com" autocomplete="email" inputmode="email" required><button type="submit" class="dm-go">Email me</button></div>' +
      '<p class="dm-st" role="status" aria-live="polite"></p>' +
      '<p class="dm-s">One email when a new issue is published. By signing up you agree to receive AI Sustained emails; unsubscribe any time. <a href="/privacy/">Privacy note</a>. <button type="button" class="dm-x">No thanks</button></p>';
    after.parentNode.insertBefore(f, after.nextSibling);
    var stEl = f.querySelector('.dm-st'), go = f.querySelector('.dm-go'), inp = f.querySelector('input');
    function say(t, bad) { stEl.className = 'dm-st' + (bad ? ' err' : ''); stEl.textContent = t; }
    f.querySelector('.dm-x').addEventListener('click', function () { mailSet({ no: Date.now() }); f.hidden = true; track('daily_email_dismiss', { source: opt.game + '_end' }); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { say('That does not look like an email address.', true); inp.focus(); return; }
      go.disabled = true; say('Sending…');
      fetch(HS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        fields: [{ objectTypeId: '0-1', name: 'email', value: v }, { objectTypeId: '0-1', name: 'ai_lead_source', value: 'daily_' + opt.game }],
        context: { pageUri: location.href, pageName: document.title } }) })
        .then(function (r) {
          if (!r.ok) throw 0;
          mailSet({ in: Date.now() });
          f.innerHTML = '<span class="dm-k">By email</span><p class="dm-st">You are in. Check your inbox to confirm.</p>';
          track('generate_lead', { source: 'daily_' + opt.game });
        })
        .catch(function () { go.disabled = false; say('That did not go through. Please try again.', true); });
    });
  }

  // ---------- the next move: one unfinished game, or the day's scorecard ----------
  function next(mount, cur) {
    if (!mount) return;
    var gs = live(), at = gs.map(function (g) { return g.id; }).indexOf(cur), order = gs.slice(at + 1).concat(gs.slice(0, Math.max(at, 0)));
    var todo = order.filter(function (g) { return state(g.id).status !== 'done'; })[0];
    mount.className = 'd-next';
    if (todo) {
      var z = state(todo.id);
      mount.innerHTML = '<a class="next-game" href="' + todo.url + '">' + ICON[todo.id] + '<span><span class="ng-k">' + (z.status === 'progress' ? 'Unfinished today' : 'Next daily game') + '</span><span class="ng-t"></span></span><span class="ng-go">' + z.go + ' &rarr;</span></a>';
      mount.querySelector('.ng-t').textContent = todo.name + ': ' + (z.status === 'progress' ? z.line : todo.pitch);
      mount.firstChild.addEventListener('click', function () { track('select_content', { content_type: 'game', content_id: todo.id, source: cur + '_end', transport_type: 'beacon' }); });
      return;
    }
    // Everything is played: the day's scorecard, and when the next set arrives.
    var rows = gs.map(function (g) { return '<li><a href="' + g.url + '">' + esc(g.name) + '</a><b>' + esc(state(g.id).score || 'played') + '</b></li>'; }).join('');
    mount.innerHTML = '<div class="d-card"><h3>Today\'s card · all ' + gs.length + ' played</h3><ul>' + rows + '</ul><p>That is the full set. New games in ' + untilMidnight() + ', at midnight UK time.</p><button type="button">Copy scorecard</button></div>';
    var b = mount.querySelector('button');
    b.addEventListener('click', function () {
      var when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' }).format(new Date());
      var txt = 'AI Sustained Daily · ' + when + '\n' + gs.map(function (g) { return g.name + ': ' + (state(g.id).score || 'played'); }).join('\n') + '\nai-sustained.com/#daily';
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy scorecard'; }, 1600); track('daily_scorecard_share', { games: gs.length }); }, function () {});
    });
  }

  var ended = null;
  function end(opt) {
    ended = opt;
    mail(opt);
    story(opt.storyMount || document.getElementById('d-story'), opt);
    next(opt.nextMount || document.getElementById('d-next'), opt.game);
    switcher();
  }
  function cards() {
    var n = 0, grid = null;
    document.querySelectorAll('[data-daily-card]').forEach(function (c) {
      var g = game(c.getAttribute('data-daily-card')), on = !!(g && g.live);
      c.hidden = !on; if (on) n++; grid = c.parentNode;
    });
    if (grid) grid.setAttribute('data-n', n);
  }
  cards();
  onChange(function () { switcher(); if (ended) next(ended.nextMount || document.getElementById('d-next'), ended.game); });

  window.AISDaily = { cards: cards, today: today, state: state, games: live, game: game, switcher: switcher, end: end, onChange: onChange, untilMidnight: untilMidnight, _games: GAMES, _read: READ, _icon: ICON, _stories: STORIES, _q: Q };
})();
