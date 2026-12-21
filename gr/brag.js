// Guardrails: the visitors' book. Someone who finishes the level may leave a name; it shows once Kevin has approved it.
// The rules live on the server (functions/api/quest.js). This file only draws the form and the list.
const API = '/api/quest';
const KEY = 'gr:signed';
const WORDS = {
  en: {
    ask: 'You got through. Sign the visitors\u2019 book?', label: 'Name or handle', go: 'Sign the book',
    note: 'Shown on the site once Kevin has approved it. Only the name and your score are kept.',
    wait: 'Signed as {n}. It will appear once Kevin has approved it.', busy: 'Sending\u2026',
    short: 'Use at least two characters.', long: 'Use 20 characters or fewer.',
    letters: 'Letters, numbers, spaces and . _ - only, with an optional @ in front.',
    name: 'That name cannot go in the book. Try another.', taken: 'That name is already in the book. Try another.',
    limit: 'That is enough tries for today. Come back tomorrow.', run: 'The book could not confirm that run. Finish the level again and retry.',
    off: 'The book is closed just now. Try again later.',
    book: 'The visitors\u2019 book', none: 'No names yet. Be the first.', more: 'and {n} more',
    how: 'Finish the quest and your name goes here.', count: '{n} signed'
  },
  es: {
    ask: 'Has pasado. \u00bfFirmas el libro de visitas?', label: 'Nombre o usuario', go: 'Firmar el libro',
    note: 'Se muestra en el sitio cuando Kevin lo aprueba. Solo se guardan el nombre y tu resultado.',
    wait: 'Firmado como {n}. Aparecer\u00e1 cuando Kevin lo apruebe.', busy: 'Enviando\u2026',
    short: 'Usa al menos dos caracteres.', long: 'Usa 20 caracteres como m\u00e1ximo.',
    letters: 'Solo letras, n\u00fameros, espacios y . _ -, con una @ opcional delante.',
    name: 'Ese nombre no puede ir en el libro. Prueba con otro.', taken: 'Ese nombre ya est\u00e1 en el libro. Prueba con otro.',
    limit: 'Suficientes intentos por hoy. Vuelve ma\u00f1ana.', run: 'El libro no ha podido confirmar la partida. Termina el nivel otra vez y reint\u00e9ntalo.',
    off: 'El libro est\u00e1 cerrado ahora mismo. Int\u00e9ntalo m\u00e1s tarde.',
    book: 'El libro de visitas', none: 'A\u00fan no hay nombres. Estrena el libro.', more: 'y {n} m\u00e1s',
    how: 'Termina la misi\u00f3n y tu nombre ir\u00e1 aqu\u00ed.', count: 'Firmas: {n}'
  }
};
const CSS = `
.gr-sign{display:flex;flex-direction:column;align-items:center;gap:8px;max-width:30em;margin:4px auto 0;padding-top:12px;border-top:1px solid rgba(242,236,217,.18)}
.gr-sign form{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.gr-sign label{flex-basis:100%;font-weight:700;letter-spacing:.04em}
.gr-sign input{box-sizing:border-box;width:15em;max-width:100%;min-height:44px;padding:4px 12px;border:2px solid #F2ECD9;border-radius:0;background:#0A1511;color:#F2ECD9;font:inherit;font-size:16px}
.gr-sign input:focus-visible{outline:2px solid #E8FF3A;outline-offset:2px}
.gr-sign small{font-size:11px;font-weight:500;color:#A9C5B4}
.gr-sign [role=status]{min-height:1.4em;font-weight:700;color:#E8FF3A}
.gr-roll{box-sizing:border-box;width:0;min-width:100%;margin:20px 0 8px;padding:0 6px;text-align:left;font:600 12px/1.6 'JetBrains Mono',ui-monospace,Menlo,monospace;transform:perspective(700px) rotateX(6deg);transform-origin:50% 100%;animation:gr-book .5s cubic-bezier(.2,1.3,.4,1) both}
@keyframes gr-book{from{opacity:0;transform:perspective(700px) rotateX(38deg) translateY(16px)}}
@media (prefers-reduced-motion:reduce){.gr-roll{animation:none}}
.gr-roll h3{display:inline-flex;align-items:center;gap:8px;margin:0 0 0 16px;padding:5px 12px 4px;border-radius:6px 6px 0 0;background:#E8FF3A;color:#0F2A1F;font:inherit;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;box-shadow:inset 0 -3px 0 rgba(15,42,31,.2)}
.gr-roll h3 span{padding:0 7px;border-radius:9px;background:#0F2A1F;color:#E8FF3A;letter-spacing:.04em}
.gr-page{padding:9px 14px 8px 18px;border-left:6px solid #E8FF3A;border-radius:2px 8px 8px 2px;color:#0F2A1F;background:repeating-linear-gradient(transparent 0 21px,rgba(15,42,31,.13) 21px 22px) 0 7px,linear-gradient(90deg,#d6cfb6,#F2ECD9 16px);box-shadow:0 2px 0 #d8d1ba,0 4px 0 #bfb79d,0 6px 0 #a39b82,0 8px 0 #6f7d12,0 18px 22px rgba(0,0,0,.6)}
.gr-roll ul{max-height:88px;margin:0;padding:0;overflow:auto;list-style:none;font-size:14px;line-height:22px;font-weight:700}
.gr-roll li{display:inline}
.gr-roll li:not(:last-child)::after{content:', ';font-weight:500}
.gr-page p{margin:0;font-size:13px;line-height:22px;font-weight:700}
.gr-page p.gr-how{margin-top:5px;font-size:10.5px;line-height:1.4;font-weight:600;color:#4c5a49}
`;
const words = (lang) => WORDS[/^es/i.test(lang || document.documentElement.lang || '') ? 'es' : 'en'];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
function css() { if (!document.getElementById('gr-brag-css')) { const s = el('style'); s.id = 'gr-brag-css'; s.textContent = CSS; document.head.appendChild(s); } }
let cache = null;
export function names() {
  return cache || (cache = fetch(API, { headers: { accept: 'application/json' } }).then(r => r.json()).catch(() => ({ open: false, count: 0, names: [] })));
}

// The form on the win screen. run is the list of moves made, end the tick the level finished on.
export async function sign(host, run, end, lang) {
  const T = words(lang), book = await names();
  if (!book.open || !host.isConnected) return;
  css();
  const box = el('div', 'gr-sign'), status = el('p'); status.setAttribute('role', 'status');
  let done = null;
  try { done = localStorage.getItem(KEY); } catch (e) {}
  if (done) { status.textContent = T.wait.replace('{n}', done); box.append(status); host.append(box); return; }
  const form = el('form'), id = 'gr-name', label = el('label', '', T.ask), input = el('input'), go = el('button', 'gr-go', T.go);
  label.htmlFor = id; input.id = id; input.name = 'name'; input.type = 'text'; input.maxLength = 20; input.required = true;
  input.autocomplete = 'off'; input.autocapitalize = 'off'; input.spellcheck = false; input.placeholder = T.label; input.setAttribute('aria-describedby', 'gr-name-note');
  go.type = 'submit';
  const note = el('small', '', T.note); note.id = 'gr-name-note';
  form.append(label, input, go); box.append(form, note, status); host.append(box);
  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const name = input.value.trim();
    if ([...name].length < 2) { status.textContent = T.short; return; }
    busy = true; go.disabled = true; status.textContent = T.busy;
    let out = null;
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, run, end }) });
      out = await r.json();
    } catch (err) { out = null; }
    busy = false; go.disabled = false;
    if (out && out.ok) {
      try { localStorage.setItem(KEY, out.name); } catch (err) {}
      form.remove(); note.remove(); status.textContent = T.wait.replace('{n}', out.name);
      try { if (typeof gtag === 'function') gtag('event', 'egg_book_sign'); } catch (err) {}
      return;
    }
    status.textContent = T[out && out.why] || T.off;
    input.focus();
  });
}

// The list under the wall: who has got through. Draws nothing if the book is shut.
export async function roll(host, lang) {
  const T = words(lang), book = await names();
  if (!book.open || !host.isConnected) return;
  css();
  const box = el('section', 'gr-roll'), head = el('h3', '', T.book), page = el('div', 'gr-page');
  box.setAttribute('aria-label', T.book);
  head.append(el('span', '', T.count.replace('{n}', book.count)));
  if (book.names.length) {
    const ul = el('ul'); ul.tabIndex = 0; ul.setAttribute('aria-label', T.book);
    book.names.slice(0, 40).forEach(n => ul.append(el('li', '', n.name)));
    page.append(ul);
    if (book.count > 40) page.append(el('p', '', T.more.replace('{n}', book.count - 40)));
  } else page.append(el('p', '', T.none));
  page.append(el('p', 'gr-how', T.how));
  box.append(head, page);
  host.append(box);
}
