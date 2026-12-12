// Outvoted: a daily game. One puzzle, three choices. Commit to an answer, see what three AI models said,
// then hold or switch. Cloudflare Pages Function at /api/outvoted.
//
//   GET  /api/outvoted?n=3                    the puzzle for board n: question and choices, no answer, no votes
//   POST /api/outvoted { n, first }           the player has committed -> what each AI model answered
//   POST /api/outvoted { n, first, final }    the player has held or switched -> the answer, the working, the story
//
// WHERE THE AI IS. Nothing is asked live. Each puzzle was put ONCE to each model by scripts/outvoted-run.mjs,
// with the same words and the same order of choices, and the reply was recorded in VOTES below with the model's
// name and the date. A recorded vote is never edited: a unanimous day stays unanimous and a wrong majority stays
// wrong. THE GAME IS OFF (503, no_board) UNTIL THAT SCRIPT HAS BEEN RUN, because a made-up vote must never be shown
// as a real model's answer. The answer to each puzzle is worked out by hand in PUZZLES and checked by
// scripts/daily-check.mjs; no model's vote can change it.
//
// To look at the game before the script has been run, set the Cloudflare variable OUTVOTED_DEMO to 1 on a PREVIEW
// deployment only. The page then shows three advisers named A, B and C with a banner saying their votes are
// scripted. Never set it in production.
//
// Uses the PENALTY_KV binding, if present, for today's results only. Choices are not stored.

const START = '2026-12-13';        // board #1. Change this to the day the game goes live.

// a: position of the right choice, counting from 0. why: the working, shown after the final answer.
const PUZZLES = [
  { id: 'both-tools', q: 'Of 100 staff, 60 use ChatGPT, 50 use Claude and 20 use neither. How many use both?',
    c: ['10', '30', '50'], a: 1,
    why: '20 use neither, so 80 use at least one. 60 + 50 = 110, which is 30 more than 80. Those 30 were counted twice: they use both.',
    url: '/case-studies/shadow-ai-ask-the-workforce/', sq: 'How do you find out which AI tools staff actually use?' },
  { id: 'laptop-charger', q: 'A laptop and its charger cost £1,100 together. The laptop costs £1,000 more than the charger. What does the charger cost?',
    c: ['£50', '£100', '£150'], a: 0,
    why: 'If the charger were £100 the laptop would be £1,100 and the pair £1,200. At £50 the laptop is £1,050 and the pair is £1,100.',
    url: '/articles/look-at-the-receipt/', sq: 'What would you try if trying were nearly free?' },
  { id: 'spam-flag', q: 'One email in ten is spam. A filter flags 90% of spam, and wrongly flags 10% of genuine email. An email is flagged. How likely is it to be spam?',
    c: ['10%', '50%', '90%'], a: 1,
    why: 'Take 100 emails. 10 are spam and 9 get flagged. 90 are genuine and 9 of those get flagged too. Of 18 flagged emails, 9 are spam: half.',
    url: '/articles/claude-text-watermark-debate/', sq: 'What happens when a detector flags the honest writer?' },
  { id: 'majority-of-three', q: 'Three AI models each get a yes-or-no question right 80% of the time, independently. You go with the majority. How often is the majority right?',
    c: ['About 99%', 'About 80%', 'About 90%'], a: 2,
    why: 'All three right: 0.8 × 0.8 × 0.8 = 51.2%. Exactly two right: 3 × 0.8 × 0.8 × 0.2 = 38.4%. Together 89.6%. A vote helps, but less than it feels.',
    url: '/articles/four-labs-seven-days/', sq: 'Which AI lab is actually in front?' },
  { id: 'doubling', q: 'The number of staff using a new AI tool doubles every month. After 12 months everyone uses it. In which month did half the staff use it?',
    c: ['Month 6', 'Month 9', 'Month 11'], a: 2,
    why: 'If it doubles each month, the month before “everyone” must be “half”. That is month 11, not month 6.',
    url: '/watch/who-got-the-users/', sq: 'Who got the users? The race in three minutes.' },
  { id: 'three-in-a-row', q: 'A chatbot gets 9 answers in 10 right. You ask it three unrelated questions. How likely is it that all three answers are right?',
    c: ['About 73%', 'About 90%', 'About 27%'], a: 0,
    why: '0.9 × 0.9 × 0.9 = 0.729. Roughly one time in four, at least one of the three answers is wrong.',
    url: '/articles/ai-before-the-gp/', sq: 'Who checks the answers when you ask an AI about your health?' },
  { id: 'up-then-down', q: 'An AI subscription goes up by 50%, then the new price is cut by 50%. Compared with the original price, it is now…',
    c: ['25% cheaper', 'The same', '25% dearer'], a: 0,
    why: 'Start at £100. Up 50% is £150. Half of £150 is £75. The cut was taken from a bigger number than the rise was.',
    url: '/articles/gpt-56-sol-vs-fable-5/', sq: 'The new ChatGPT is half price. Should you care?' }
];

// VOTES:BEGIN  (written by scripts/outvoted-run.mjs; run that script rather than editing by hand)
const VOTES = {};
// VOTES:END

// Scripted stand-ins for looking at the game on a preview. Never real model answers, and labelled as such.
const DEMO = [[0, 1, 0], [1, 0, 0], [2, 1, 2], [2, 2, 1], [0, 2, 2], [0, 0, 1], [1, 0, 0]];

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' }
});
const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const boardToday = () => Math.max(1, Math.round((Date.parse(ukDay() + 'T12:00:00Z') - Date.parse(START + 'T12:00:00Z')) / 864e5) + 1);
const whole = (v) => Math.floor(Number(v));
const demo = (env) => !!env && env.OUTVOTED_DEMO === '1';

// Only puzzles with three recorded votes are played. Boards run through those in order and repeat.
function ready(env) {
  if (demo(env)) return PUZZLES.map((p, i) => ({ p, demo: true, votes: DEMO[i].map((pick, k) => ({ who: 'Adviser ' + 'ABC'[k], model: 'scripted', pick })) }));
  return PUZZLES.filter((p) => VOTES[p.id] && (VOTES[p.id].votes || []).length === 3 && VOTES[p.id].votes.every((v) => v.pick >= 0 && v.pick < p.c.length))
    .map((p) => ({ p, demo: false, asked: VOTES[p.id].asked, votes: VOTES[p.id].votes }));
}
const boardFor = (list, n) => list[(((n - 1) % list.length) + list.length) % list.length];

async function rank(env, n, right, count) {
  const kv = env.PENALTY_KV;
  if (!kv) return null;
  try {
    const key = `ov:s:${ukDay()}:${n}`;
    const all = JSON.parse((await kv.get(key)) || '[]');
    if (count) await kv.put(key, JSON.stringify(all.concat(right ? 1 : 0).slice(-5000)), { expirationTtl: 60 * 60 * 48 });
    return { others: all.length, right: all.filter((s) => s === 1).length };
  } catch { return null; }
}

export async function onRequestGet({ request, env }) {
  const list = ready(env);
  if (!list.length) return json({ error: 'no_board' }, 503);
  const today = boardToday();
  const n = Math.max(1, whole(new URL(request.url).searchParams.get('n')) || today);
  const b = boardFor(list, n);
  return json({ n, today, boards: list.length, q: b.p.q, c: b.p.c, advisers: b.votes.map((v) => v.who), demo: b.demo });
}

export async function onRequestPost({ request, env }) {
  const list = ready(env);
  if (!list.length) return json({ error: 'no_board' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const n = Math.max(1, whole(body && body.n) || boardToday());
  const b = boardFor(list, n), ok = (v) => Number.isInteger(v) && v >= 0 && v < b.p.c.length;
  const first = whole(body && body.first);
  if (!ok(first)) return json({ error: 'bad_request' }, 400);
  const votes = b.votes.map((v) => ({ who: v.who, model: v.model, pick: v.pick }));

  // Step 1: the player has committed. Now, and only now, show the votes.
  if (body.final === undefined || body.final === null) return json({ n, votes, asked: b.asked || '', demo: b.demo });

  // Step 2: held or switched. The answer key is PUZZLES, whatever the majority said.
  const final = whole(body.final);
  if (!ok(final)) return json({ error: 'bad_request' }, 400);
  const right = final === b.p.a;
  const standing = b.demo ? null : await rank(env, n, right, !body.replay && n === boardToday());
  return json({ n, a: b.p.a, right, why: b.p.why, url: b.p.url, sq: b.p.sq, votes, demo: b.demo, standing });
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405);
}

export const _puzzles = PUZZLES;   // for the checks in scripts/daily-check.mjs
