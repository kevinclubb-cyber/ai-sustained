// Cloudflare Pages Function: GET /api/quest, POST /api/quest
//
// The visitors' book for the hidden quest (see CLAUDE.md, "Guardrails, the hidden game").
// Someone who finishes the level may leave a name or handle. Nothing is shown until Kevin approves it.
//
//   GET  /api/quest                        the approved names, newest first (public)
//   POST /api/quest { name, run }          ask to be added; the name waits for approval
//   GET  /api/quest?queue=1                the waiting list and the book (owner only)
//   POST /api/quest { action, id }         action: approve | reject | remove (owner only)
//
// Owner calls carry "Authorization: Bearer <QUEST_ADMIN_KEY>". The page that makes them is /gr/book.html.
//
// Set up in Cloudflare Pages (Settings):
//   - QUEST_ADMIN_KEY (Variables and Secrets, as a secret): a long passphrase only Kevin knows,
//     at least 16 characters. Without it the book stays shut: nothing can be sent or approved.
//   - a KV namespace bound as QUEST_KV, or the existing PENALTY_KV, which is used if QUEST_KV is absent.
//
// The guardrails, in the order they are applied:
//   1. Shut unless the key and the store are both present.
//   2. At most PER_DAY requests to sign from one address in a day (the address is kept only as a
//      one-way fingerprint that changes daily and is deleted after 36 hours).
//   3. The name: 2 to 20 characters, Latin letters, digits, spaces and . _ - only, an optional @ in front,
//      no web addresses, no long numbers, and nothing on the word list below.
//   4. The run: the moves the player made are replayed here with the game's own rules (gr/sim.js).
//      Only a run that really ships enough agents is accepted, and the score shown is the one worked out here.
//   5. A name already waiting or already in the book is not taken twice.
//   6. Kevin reads every name before it appears. He can also take a name out later.
// What is kept: the name, the score, the time taken and the date. No email, no address, no cookie.

import { createSim } from '../../gr/sim.js';
import level from '../../gr/level01.js';

const PER_DAY = 5;          // requests to sign from one address in a day
const QUEUE_MAX = 300;      // names waiting for Kevin
const BOOK_MAX = 1000;      // names in the book
const SHOWN = 200;          // names sent to the page
const OWNER_TRIES = 20;     // wrong passphrases from one address in a day

// The word list is stored turned by 13 letters so that this public file is not itself a page of abuse.
// STRONG words are refused anywhere in the name, even split by dots, spaced out, stretched or written with digits.
// WHOLE words are refused only as a word of their own, because they sit inside ordinary names (a Scunthorpe rule).
const r13 = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
const STRONG = ('shpx fuvg phag ovgpu onfgneq jnax gjng obyybpx nefrubyr nffubyr qvpxurnq pbpxfhpx chffl fyhg juber avttre avttn snttbg ergneq fcnfgvp genaal encvfg encvat uvgyre cbea cravf '
  + 'intvan wvmm cvff cnrqbcu crqbcu zbyrfg zbgureshpx ohyyfuvg gbffre fuvgurnq pyvg qvyqb zvreqn tvyvcbyynf pnoeba craqrwb znevpba puvatn sbyyne uvwbqrchgn chgnznqer').split(' ').map(r13);
const WHOLE = ('nff nefr qvpx pbpx snt cnxv puvax xvxr pbba encr gvgf phz cevpx abapr crqb cnrqb nahf frk frkl ubeal anmv chgn chgb wbqre cbyyn mbeen iretn phyb').split(' ').map(r13);
const STRONG_RE = STRONG.map((w) => new RegExp(w.split('').map((c) => c + '+').join('')));
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
const SAFE = /scunthorpe|penistone|clitheroe|cockermouth/g;   // real places that the list would refuse
const TLD = /\.(com|net|org|io|co|uk|app|dev|gg|me|ly|tv|xyz|info|biz|link|site|online|shop|club|ru|cn)$/i;

const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'x-robots-tag': 'noindex, nofollow, noarchive' }
});
const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const store = (env) => env.QUEST_KV || env.PENALTY_KV || null;
const keyOk = (env) => typeof env.QUEST_ADMIN_KEY === 'string' && env.QUEST_ADMIN_KEY.length >= 16;
async function sha(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Returns { ok, name, key } or { ok: false, why }. key is the name with case, accents and spacing removed, for "already taken".
export function cleanName(raw) {
  if (typeof raw !== 'string') return { ok: false, why: 'name' };
  let name = raw.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const n = [...name].length;
  if (n < 2) return { ok: false, why: 'short' };
  if (n > 20) return { ok: false, why: 'long' };
  if (!/^@?[\p{Script=Latin}\p{Nd}][\p{Script=Latin}\p{Nd} ._-]*$/u.test(name)) return { ok: false, why: 'letters' };
  if (/[ ._-]{2,}/.test(name) || /[ _-]$/.test(name)) return { ok: false, why: 'letters' };
  if ((name.match(/\p{Nd}/gu) || []).length > 6) return { ok: false, why: 'name' };
  if (/https?|www/i.test(name) || TLD.test(name)) return { ok: false, why: 'name' };
  const plain = name.replace(/^@/, '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const read = plain.replace(/[0134578@$!]/g, (c) => LEET[c]).replace(SAFE, ' ');
  const words = read.split(/[^a-z]+/).filter(Boolean), flat = words.join('');
  if (flat.length < 2) return { ok: false, why: 'letters' };
  if (STRONG_RE.some((re) => re.test(flat))) return { ok: false, why: 'name' };
  if (words.some((w) => WHOLE.includes(w)) || WHOLE.includes(flat)) return { ok: false, why: 'name' };
  return { ok: true, name, key: plain.replace(/[^a-z0-9]/g, '') };
}

// Replays the player's moves with the game's own rules. Returns { shipped, ticks } for a real win, or null.
export function replay(run, end) {
  const last = level.seconds * 60;
  if (!Array.isArray(run) || run.length > 60) return null;
  let at = 0;
  for (const r of run) {
    if (!r || !Number.isInteger(r.t) || r.t < at || r.t > last || !Number.isInteger(r.id) || r.id < 0 || r.id > 999) return null;
    if (!['dive', 'work', 'rail', 'lift'].includes(r.k)) return null;
    at = r.t;
  }
  const stop = Math.min(last, Number.isInteger(end) && end > 0 ? end : last) + 2;
  const s = createSim(level); s.start();
  let i = 0;
  while (!s.done && s.tick <= stop) {
    while (i < run.length && run[i].t === s.tick) { const r = run[i++]; if (r.k === 'lift') s.lift(r.id); else s.assign(r.k, r.id); }
    s.step();
  }
  return s.done && s.won ? { shipped: s.shipped, ticks: s.tick } : null;
}

async function owner(request, env, kv) {
  const sent = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!keyOk(env) || !sent) return false;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const miss = 'quest:o:' + ukDay() + ':' + (await sha(ip)).slice(0, 24);
  const n = Number((await kv.get(miss)) || 0);
  if (n >= OWNER_TRIES) return false;
  // Compared as fingerprints, so the time taken says nothing about how close a guess was.
  if ((await sha('q:' + sent)) === (await sha('q:' + env.QUEST_ADMIN_KEY))) return true;
  await kv.put(miss, String(n + 1), { expirationTtl: 60 * 60 * 36 });
  return false;
}
const book = async (kv) => { try { const b = JSON.parse((await kv.get('quest:book')) || '[]'); return Array.isArray(b) ? b : []; } catch { return []; } };
async function queue(kv) {
  const out = [];
  const l = await kv.list({ prefix: 'quest:q:', limit: 1000 });
  for (const k of l.keys) { try { const v = JSON.parse(await kv.get(k.name)); if (v) out.push(v); } catch { /* skip a broken entry */ } }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
}
const pub = (e) => ({ name: e.name, n: e.n, at: e.at.slice(0, 10) });

export async function onRequestGet({ request, env }) {
  const kv = store(env);
  if (!kv || !keyOk(env)) return json({ open: false, count: 0, names: [] }, 200, 'public, max-age=60');
  try {
    if (new URL(request.url).searchParams.has('queue')) {
      if (!(await owner(request, env, kv))) return json({ error: 'not_allowed' }, 401);
      return json({ waiting: await queue(kv), book: await book(kv) });
    }
    const b = await book(kv);
    return json({ open: true, count: b.length, names: b.slice(0, SHOWN).map(pub) }, 200, 'public, max-age=60');
  } catch { return json({ open: false, count: 0, names: [] }, 200); }
}

export async function onRequestPost({ request, env }) {
  const kv = store(env);
  if (!kv || !keyOk(env)) return json({ ok: false, why: 'shut' }, 503);
  let body = null;
  try {
    const text = await request.text();
    if (text.length > 8000) return json({ ok: false, why: 'too_big' }, 413);
    body = JSON.parse(text);
  } catch { return json({ ok: false, why: 'bad_request' }, 400); }
  if (!body || typeof body !== 'object') return json({ ok: false, why: 'bad_request' }, 400);

  try {
    // ---- Kevin's desk ----
    if (body.action) {
      if (!(await owner(request, env, kv))) return json({ error: 'not_allowed' }, 401);
      const id = String(body.id || '');
      if (!/^[a-f0-9]{16}$/.test(id)) return json({ ok: false, why: 'bad_request' }, 400);
      if (body.action === 'approve' || body.action === 'reject') {
        const raw = await kv.get('quest:q:' + id);
        if (!raw) return json({ ok: false, why: 'gone' }, 404);
        if (body.action === 'approve') {
          const e = JSON.parse(raw), b = await book(kv);
          if (!b.some((x) => x.id === e.id)) b.unshift(e);
          await kv.put('quest:book', JSON.stringify(b.slice(0, BOOK_MAX)));
        }
        await kv.delete('quest:q:' + id);
        return json({ ok: true });
      }
      if (body.action === 'remove') {
        const b = await book(kv);
        await kv.put('quest:book', JSON.stringify(b.filter((x) => x.id !== id)));
        return json({ ok: true });
      }
      return json({ ok: false, why: 'bad_request' }, 400);
    }

    // ---- a visitor asking to sign ----
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const mine = 'quest:r:' + ukDay() + ':' + (await sha('r:' + ukDay() + ':' + ip)).slice(0, 24);
    const used = Number((await kv.get(mine)) || 0);
    if (used >= PER_DAY) return json({ ok: false, why: 'limit' }, 429);
    await kv.put(mine, String(used + 1), { expirationTtl: 60 * 60 * 36 });

    const c = cleanName(body.name);
    if (!c.ok) return json({ ok: false, why: c.why }, 422);
    const won = replay(body.run, body.end);
    if (!won) return json({ ok: false, why: 'run' }, 422);

    const [b, q] = [await book(kv), await queue(kv)];
    if (b.some((x) => x.key === c.key) || q.some((x) => x.key === c.key)) return json({ ok: false, why: 'taken' }, 409);
    if (q.length >= QUEUE_MAX) return json({ ok: false, why: 'full' }, 503);
    const at = new Date().toISOString();
    const id = (await sha(c.key + at + Math.random())).slice(0, 16);
    await kv.put('quest:q:' + id, JSON.stringify({ id, name: c.name, key: c.key, n: won.shipped, t: won.ticks, at }));
    return json({ ok: true, state: 'waiting', name: c.name });
  } catch { return json({ ok: false, why: 'store_error' }, 503); }
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405);
}
