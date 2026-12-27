// Cloudflare Pages Function: POST /api/ident, GET /api/ident
//
// A plain running count of how many times the ident film (the "tornado" behind the two hidden
// doors, see CLAUDE.md "Ident doors") has been started. Numbers only: no visitor is recorded.
//
//   POST { source: 'full_stop' | 'search' | 'countdown', mode: 'film' | 'video' }   one play started
//   GET                                                               the counts, as JSON
//
// Kevin's own plays are left out in two ways:
//   - IDENT_SKIP_IPS (Settings > Variables and Secrets): his IP addresses, separated by commas.
//     It lives in Cloudflare, not in this public repo. GET says "you": "not counted" from such an address.
//   - a switch in his own browser (see ident-player.js, "owner switch"), for when the IP changes.
//
// Uses the PENALTY_KV binding. Without it nothing is counted and GET says so. One visitor is counted
// at most CAP times a day (a per-day key with the address, gone after 36 hours, the same as the games).
// KV has no locked add, so two plays in the same instant can count as one: this is a tally, not a bank.

const CAP = 10;
const SOURCES = ['full_stop', 'search', 'countdown'];   // countdown = the Lift Off film behind the footer year (27 Dec 2026)
const MODES = ['film', 'video'];

const json = (body, status = 200) => new Response(JSON.stringify(body, null, 1), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' }
});
const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const skipped = (env, ip) => String(env.IDENT_SKIP_IPS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(String(ip).toLowerCase());
const add = async (kv, key, opts) => kv.put(key, String(Number((await kv.get(key)) || 0) + 1), opts);

export async function onRequestPost({ request, env }) {
  const kv = env.PENALTY_KV;
  if (!kv) return json({ counted: false, why: 'no_store' });
  let body = {};
  try { body = (await request.json()) || {}; } catch { /* an empty body still counts as a play */ }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (skipped(env, ip)) return json({ counted: false, why: 'owner' });
  const source = SOURCES.includes(body.source) ? body.source : 'other';
  const mode = MODES.includes(body.mode) ? body.mode : 'other';
  try {
    const day = ukDay(), mine = `ident:v:${day}:${ip}`, n = Number((await kv.get(mine)) || 0);
    if (n >= CAP) return json({ counted: false, why: 'cap' });
    await Promise.all([
      kv.put(mine, String(n + 1), { expirationTtl: 60 * 60 * 36 }),
      add(kv, 'ident:total'),
      add(kv, `ident:source:${source}`),
      add(kv, `ident:mode:${mode}`),
      add(kv, `ident:day:${day}`, { expirationTtl: 60 * 60 * 24 * 400 }),
      n === 0 ? add(kv, `ident:visitors:${day}`, { expirationTtl: 60 * 60 * 24 * 400 }) : null
    ]);
    return json({ counted: true });
  } catch { return json({ counted: false, why: 'store_error' }); }
}

export async function onRequestGet({ request, env }) {
  const kv = env.PENALTY_KV;
  if (!kv) return json({ error: 'no_store', note: 'The PENALTY_KV binding is missing, so nothing is being counted.' }, 503);
  const day = ukDay(), num = async (k) => Number((await kv.get(k)) || 0);
  try {
    const [total, fullStop, search, countdown, other, film, video, otherMode, today, visitorsToday] = await Promise.all(
      ['ident:total', 'ident:source:full_stop', 'ident:source:search', 'ident:source:countdown', 'ident:source:other', 'ident:mode:film', 'ident:mode:video', 'ident:mode:other', `ident:day:${day}`, `ident:visitors:${day}`].map(num));
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    return json({
      plays: total, by_door: { full_stop: fullStop, search, countdown, other }, by_mode: { film, video, other: otherMode },
      today: { date: day, plays: today, visitors: visitorsToday },
      you: skipped(env, ip) ? 'not counted' : 'counted',
      note: 'Plays started, not plays finished. At most ' + CAP + ' a day from one address. Addresses in IDENT_SKIP_IPS are left out.'
    });
  } catch { return json({ error: 'store_error' }, 503); }
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405);
}
