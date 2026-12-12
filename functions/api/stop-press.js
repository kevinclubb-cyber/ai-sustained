// Stop Press: a daily game. Three draft headlines, one wrong word in each. Cloudflare Pages Function at /api/stop-press.
//
//   GET  /api/stop-press?n=3                 the three drafts for edition n: words and the reporter's note, no answers
//   POST /api/stop-press { n, d, t }         the player tapped word t of draft d -> was it the wrong one, the correction,
//                                            why, and the story behind the headline
//   POST /api/stop-press { n, done, score }  the edition is finished -> how the score compares with today's players
//
// No AI is called and nothing costs money per play. Every draft is written by hand from a story already published
// on ai-sustained.com, and the explanation is checked against that story. The answers live only in this file, so
// the page never holds one before the player has chosen.
//
// WHY THE DRAFTS ARE SERVED FROM HERE AND NOT WRITTEN INTO THE PAGE: each draft is a deliberately false headline.
// It must never appear in the page's HTML, a social preview, the sitemap, the feed or a search result. Responses
// carry "noindex" and are never cached. Do not copy a draft into a meta tag, a share text or an article.
//
// ADDING AN EDITION (the editor's guide):
//   1. Pick three stories already on the site. For each, write a headline that is true except for ONE word.
//   2. Split it into words in `h`. `x` is the position of the wrong word, counting from 0. `to` is the right word
//      (it can be two words, such as "no immediate"). There must be exactly one word a careful reader would change.
//   3. `note` is what the reporter knows. It must make the right answer provable without giving the word away.
//   4. `why` is one or two sentences shown after the choice. `url` is the story, `q` the question on the link.
//   5. Do not put a false claim about a named person or company into a draft if it could be screenshotted as fact.
//   6. Add the edition to the END of EDITIONS, so the numbers already played do not move. Editions repeat in order
//      once they run out, so the list needs topping up.
//
// Uses the PENALTY_KV binding, if present, for today's scores only. Choices are not stored.

const START = '2026-12-13';        // edition #1. Change this to the day the game goes live.

const EDITIONS = [
  { drafts: [
    { h: ['DeepSeek', 'secures', '$250bn', 'valuation', 'for', 'Shanghai', 'float,', 'sources', 'say'], x: 1, to: 'eyes',
      note: 'Two people told Reuters the lab is weighing that figure for a listing it hopes to file by February. Nothing has been filed and no price has been agreed.',
      why: 'A target is not a deal. The $250 billion is what DeepSeek is reported to be aiming for, not a valuation anyone has paid.',
      url: '/news/deepseek-250-billion-ipo/', q: 'What was DeepSeek worth in October?' },
    { h: ['Google', 'results', 'included', 'private', 'Claude', 'chats'], x: 3, to: 'shared',
      note: 'Every conversation that turned up in search was one whose owner had pressed “Create public link”. Chats nobody had shared stayed out of reach.',
      why: 'Nothing private was exposed. The chats that surfaced had been published by their owners, then found.',
      url: '/articles/claude-chats-google/', q: 'What does creating a public link actually do?' },
    { h: ['Pupils', 'with', 'a', 'plain', 'chatbot', 'scored', '48%', 'higher', 'in', 'exams'], x: 9, to: 'practice',
      note: 'The 48% lift was measured while pupils still had the chatbot. When it was taken away for the exam, the same pupils scored 17% lower than classmates who never had it.',
      why: 'Practice went up, learning did not. The headline number belongs to the practice sessions, not the exam.',
      url: '/articles/let-students-search/', q: 'What happened when the tutor gave hints instead?' }
  ] },
  { drafts: [
    { h: ['Anthropic', 'prices', 'its', 'IPO', 'at', '$83', 'a', 'share,', 'below', 'its', 'range'], x: 8, to: 'above',
      note: 'The range floated the week before was $70 to $78 a share. Demand outstripped supply.',
      why: '$83 is higher than the top of the $70 to $78 range, so the float priced above it.',
      url: '/news/anthropic-ipo-83-dollars-a-share/', q: 'What does $83 a share make the company worth?' },
    { h: ['DWP', 'confirms', 'cyber', 'attack', 'as', 'Universal', 'Credit', 'payments', 'go', 'offline'], x: 7, to: 'services',
      note: 'Claimants cannot sign in and new applications are down. Regular benefit and pension payments are still going out as normal.',
      why: 'The online services went dark. The money did not stop, which is the detail a claimant most needs to know.',
      url: '/news/dwp-confirms-cyber-attack/', q: 'Which services went down, and which kept working?' },
    { h: ['Jensen', 'Huang', 'said', '“I', 'do', 'not', 'recall”', '260', 'times', 'under', 'oath'], x: 7, to: '138',
      note: 'The committees counted 138 uses of “I do not recall” and 122 of “I don’t know”. Add them and you reach 260 non-answers.',
      why: '260 is the total of both phrases. “I do not recall” on its own was said 138 times.',
      url: '/news/huang-i-do-not-recall-138-times/', q: 'What was he being asked?' }
  ] },
  { drafts: [
    { h: ['Jensen', 'Huang', 'denies', 'Nvidia', 'chips', 'are', 'being', 'smuggled', 'into', 'China'], x: 2, to: 'admits',
      note: 'His words to senators: “Regretfully, I do believe that computers are being smuggled with our chips in it.” Nvidia had denied as much the year before.',
      why: 'The denial was last year’s line. In front of the Senate he said he believes it is happening.',
      url: '/news/huang-senate-nvidia-chips-smuggled-china/', q: 'What did investors make of it?' },
    { h: ['Microsoft', 'wants', 'a', 'law', 'letting', 'government', 'fund', 'frontier', 'AI', 'models'], x: 6, to: 'halt',
      note: 'The 65-page white paper asks for a US law giving government the power to delay or stop a model it judges too dangerous. No money is on offer.',
      why: 'Microsoft is asking for a brake, not a grant: the power to delay or halt the most advanced models.',
      url: '/news/microsoft-ai-slipping-beyond-our-control/', q: 'What else is in the 65 pages?' },
    { h: ['Nvidia', 'cuts', 'Jensen', 'Huang’s', 'salary', 'to', '$1', 'a', 'day'], x: 8, to: 'year',
      note: 'The filing sets his pay at one dollar through each year to fiscal 2028. That works out at about a quarter of a cent a day.',
      why: 'It is a dollar a year. A dollar a day would be a 365-fold pay rise on what the filing says.',
      url: '/news/nvidia-huang-1-dollar-salary/', q: 'What did he give up when he resigned?' }
  ] },
  { drafts: [
    { h: ['The', 'Dow', 'plunges', '1,587', 'points', 'as', 'AI', 'chip', 'fears', 'meet', 'the', 'Fed'], x: 7, to: 'funding',
      note: 'The trigger was money, not hardware: an Nvidia-backed builder paused a data centre while it looks for financing.',
      why: 'The worry is who pays for AI. The chips are available; the bank transfer is the bottleneck.',
      url: '/news/dow-falls-1587-points-ai-funding-fears-fed/', q: 'Who is struggling to raise the money?' },
    { h: ['Anthropic', 'lowers', 'its', 'own', '“catastrophic”', 'AI', 'risk', 'rating'], x: 1, to: 'raises',
      note: 'Two dials moved and both went the same way: one from “very low” to “low”, the other from “low” to “uncertain”.',
      why: 'Both ratings went up. The company is slowing down by choice because of it.',
      url: '/news/anthropic-raises-catastrophic-ai-risk-rating/', q: 'Which model moved the dials?' },
    { h: ['Washington', 'orders', 'an', 'emergency', 'shutoff', 'plan', 'for', 'rogue', 'AI'], x: 0, to: 'California',
      note: 'The executive order came from Gavin Newsom, the governor of California. Federal lawmakers are still arguing over whether to regulate AI at all.',
      why: 'This is a state order, not a federal one. California moved while Washington was still debating.',
      url: '/news/newsom-orders-emergency-shutoff-plan-rogue-ai/', q: 'What does the order actually set in motion?' }
  ] },
  { drafts: [
    { h: ['China’s', 'hackers', 'used', 'AI', 'to', 'breach', '80', 'US', 'government', 'websites', 'in', 'hours'], x: 0, to: 'Chinese-speaking',
      note: 'The security firm describes the attackers by the language they worked in. Nobody has blamed a government.',
      why: 'The language of the attackers is known. Who they work for is not, and the draft claimed more than the evidence.',
      url: '/news/ai-hackers-breach-80-us-government-websites/', q: 'How did one AI tool do the work of a team?' },
    { h: ['AI', 'attacks', 'knock', 'unemployment', 'portals', 'offline', 'in', 'at', 'least', '17', 'US', 'states'], x: 9, to: 'seven',
      note: 'A state official told the AP that attacks have hit unemployment systems in at least 17 states. At least seven of those pulled their portals offline.',
      why: 'Seventeen states were attacked. Seven took their portals down. The draft mixed the two numbers.',
      url: '/news/ai-attacks-unemployment-systems-17-states/', q: 'What do the attacks look like to a claimant?' },
    { h: ['Officials', 'see', 'immediate', 'threat', 'as', 'Congress', 'opens', 'AI', 'encryption', 'hearing'], x: 2, to: 'no immediate',
      note: 'The NSA calls the AI discoveries a “significant threat”. Officials also say there is no immediate, widespread one.',
      why: 'Significant is not the same as immediate. Officials were careful to say the second does not apply yet.',
      url: '/news/congress-ai-encryption-hearing-not-if-but-when/', q: 'Why was the hearing called “Not If, But When”?' }
  ] }
];

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' }
});
const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const editionToday = () => Math.max(1, Math.round((Date.parse(ukDay() + 'T12:00:00Z') - Date.parse(START + 'T12:00:00Z')) / 864e5) + 1);
const editionFor = (n) => EDITIONS[(((n - 1) % EDITIONS.length) + EDITIONS.length) % EDITIONS.length];
const whole = (v) => Math.floor(Number(v));

// Today's scores for this edition (0 to 3), so a player can see how they did against everyone else.
async function rank(env, n, score, count) {
  const kv = env.PENALTY_KV;
  if (!kv) return null;
  try {
    const key = `sp:s:${ukDay()}:${n}`;
    const all = JSON.parse((await kv.get(key)) || '[]');
    const below = all.filter((s) => s < score).length, level = all.filter((s) => s === score).length;
    if (count) await kv.put(key, JSON.stringify(all.concat(score).slice(-5000)), { expirationTtl: 60 * 60 * 48 });
    return { others: all.length, beat: all.length ? Math.round((100 * (below + level / 2)) / all.length) : null };
  } catch { return null; }
}

export async function onRequestGet({ request }) {
  const today = editionToday();
  const n = Math.max(1, whole(new URL(request.url).searchParams.get('n')) || today);
  const e = editionFor(n);
  return json({ n, today, editions: EDITIONS.length, drafts: e.drafts.map((d) => ({ h: d.h, note: d.note })) });
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const n = Math.max(1, whole(body && body.n) || editionToday());
  const e = editionFor(n);

  if (body && body.done) {
    const score = Math.max(0, Math.min(e.drafts.length, whole(body.score) || 0));
    return json({ n, standing: await rank(env, n, score, !body.replay && n === editionToday()) });
  }

  const d = whole(body && body.d), t = whole(body && body.t);
  const draft = e.drafts[d];
  if (!draft || !(t >= 0 && t < draft.h.length)) return json({ error: 'bad_request' }, 400);
  return json({ n, d, ok: t === draft.x, x: draft.x, to: draft.to, why: draft.why, url: draft.url, q: draft.q });
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405);
}

export const _editions = EDITIONS;   // for the checks in scripts/daily-check.mjs
