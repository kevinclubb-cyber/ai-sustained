#!/usr/bin/env node
// Asked 100 Times: run the surveys.
//
// For each question below that has no board yet, this asks Claude the question 100 separate times, counts the
// answers, has Claude group spellings of the same answer, and writes the board into functions/api/hundred.js
// (between the SURVEYS:BEGIN and SURVEYS:END lines). Run it from the repo root:
//
//   export ANTHROPIC_API_KEY=sk-ant-...        (or sign in once with: ant auth login)
//   node scripts/hundred-survey.mjs            every question without a board
//   node scripts/hundred-survey.mjs --only 3   just the first 3 without a board (a cheap first try)
//   node scripts/hundred-survey.mjs --redo "Name a colour."     run one question again
//   node scripts/hundred-survey.mjs --dry      show what would run and stop
//
// Options: --model claude-haiku-5-5 (default; the model that gets surveyed), --runs 100, --keep-weak (keep boards
// that fail the fun check). Boards appear in the game in the order of QUESTIONS, one per day from START in hundred.js.
// It costs real money, though not much: 100 short calls a question on the small model. The token total is printed
// at the end. Boards are kept once made, so this is a one-off per question, not a monthly cost.

import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const QUESTIONS = [
  'Name a British biscuit.',
  'Pick a number between 1 and 10.',
  'Name a colour.',
  'Suggest a name for a pet dog.',
  'Name a famous scientist.',
  'Name a vegetable.',
  'What is the best day of the week?',
  'Name a city in Europe.',
  'Name a musical instrument.',
  "Suggest a boy's name.",
  'Name a pizza topping.',
  'Name a famous painting.',
  'Give me a random word.',
  'Name a planet.',
  'Suggest a holiday destination.',
  'Name a flower.',
  'Name a famous detective.',
  "Suggest a girl's name.",
  'Name a British city.',
  'Name a board game.',
  'Name an animal.',
  'Name a breakfast food.',
  'Name a sport.',
  'Name something you would find in a toolbox.',
  'Name a play by Shakespeare.',
  'Name a hobby.',
  'Pick a card from a standard pack of playing cards.',
  'Name a superhero.',
  'Name a fruit.',
  'Name a job a robot could never do.'
];

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i < 0 ? fallback : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const MODEL = opt('model', 'claude-haiku-5-5');      // the small model keeps a full run to pennies
const RUNS = Number(opt('runs', 100));
const ONLY = Number(opt('only', 0));
const REDO = opt('redo', '');
const DRY = !!opt('dry', false);
const KEEP_WEAK = !!opt('keep-weak', false);
const GROUPER = 'claude-sonnet-5-5';                // one call a question, so a steadier model costs little
const PARALLEL = 5;

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'functions', 'api', 'hundred.js');
const BEGIN = '// SURVEYS:BEGIN', END = '// SURVEYS:END';

// ---------- credentials: an API key, or the sign-in from `ant auth login` ----------
function authHeaders() {
  if (process.env.ANTHROPIC_API_KEY) return { 'x-api-key': process.env.ANTHROPIC_API_KEY };
  try {
    const token = execFileSync('ant', ['auth', 'print-credentials', '--access-token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (token) return { authorization: 'Bearer ' + token };
  } catch { /* fall through */ }
  console.error('No credentials. Either run:  export ANTHROPIC_API_KEY=sk-ant-...   or sign in with:  ant auth login');
  process.exit(1);
}

const usage = { input: 0, output: 0, calls: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function claude(headers, body, tries = 6) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'anthropic-version': '2026-10-21', ...headers },
        body: JSON.stringify(body)
      });
    } catch (e) {
      if (attempt >= tries) throw e;
      await sleep(1500 * attempt); continue;
    }
    if (res.ok) {
      const msg = await res.json();
      usage.calls++; usage.input += (msg.usage && msg.usage.input_tokens) || 0; usage.output += (msg.usage && msg.usage.output_tokens) || 0;
      return msg;
    }
    const text = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < tries) {
      const wait = Number(res.headers.get('retry-after')) * 1000 || 2000 * attempt;
      await sleep(wait); continue;
    }
    throw new Error(`Claude API ${res.status}: ${text.slice(0, 400)}`);
  }
}
const textOf = (msg) => (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();

// Same comparison spelling as functions/api/hundred.js.
const norm = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(a|an|the) /, '').replace(/(?<=[a-z]{3})s$/, '');

// One answer from one reply: first line, no markdown, no closing full stop.
const tidy = (s) => (s.split('\n').find((l) => l.trim()) || '').replace(/[*_`#>"“”]/g, '').replace(/^\s*[-•\d.)]+\s+(?=\D)/, '').trim().replace(/[.!]+$/, '').slice(0, 60).trim();

// Asked plainly, the model gives the same answer every time (100 out of 100), so there is no board to guess.
// Each run is therefore put to the AI as a different person: a random age, job and UK town.
// Pass --plain for the old method (the bare question, no person).
const PLAIN = process.argv.includes('--plain');
const JOBS = ['plumber','primary school teacher','nurse','lorry driver','shop owner','student','retired miner','accountant','farmer','hairdresser','software developer','bus driver','chef','electrician','care worker','police officer','barista','solicitor','postman','dinner lady','taxi driver','vicar','estate agent','builder','librarian','call centre worker','fisherman','dentist','gardener','stay-at-home parent','pub landlord','civil servant','warehouse worker','musician','paramedic','market trader','vet','cleaner','engineer','retired headteacher'];
const TOWNS = ['Glasgow','Cardiff','Belfast','Newcastle','Leeds','Liverpool','Manchester','Birmingham','Norwich','Bristol','Plymouth','Brighton','east London','Hull','Aberdeen','Swansea','Stoke-on-Trent','Inverness','Derry','Carlisle','a village in Cornwall','a village in the Yorkshire Dales','a small town in Kent','Leicester','Nottingham','Sheffield','Dundee','Wrexham','Ipswich','Blackpool'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function person() {
  const age = 8 + Math.floor(Math.random() * 80);
  const who = age < 17 ? 'schoolchild' : age > 70 && Math.random() < 0.6 ? 'retired ' + pick(JOBS).replace(/^retired /, '') : pick(JOBS);
  return `a ${age}-year-old ${who} from ${pick(TOWNS)}`;
}

async function ask(headers, q) {
  // Each run is a fresh conversation with nothing else in it.
  const content = PLAIN
    ? `${q} Reply with the answer only.`
    : `You are ${person()}. Someone stops you in the street and asks: "${q}" Say the first thing this particular person would come out with. Reply with the answer only.`;
  const msg = await claude(headers, {
    model: MODEL, max_tokens: 1024,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'low' }
  });
  return msg.stop_reason === 'refusal' ? '' : tidy(textOf(msg));
}

async function pool(n, limit, fn) {
  const out = new Array(n); let next = 0, done = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < n) { const i = next++; out[i] = await fn(i); done++; if (done % 10 === 0) process.stdout.write(`  ${done}/${n}\r`); }
  }));
  return out;
}

// Ask Claude to put spellings of the same answer together and suggest what players might type.
async function group(headers, q, counts) {
  const lines = [...counts.entries()].map(([a, n]) => `${n} x ${a}`);
  const msg = await claude(headers, {
    model: GROUPER, max_tokens: 8000,
    system: [
      'You tidy the results of a survey for a quiz board. An AI was asked the same question many times; you are given each distinct reply and how often it came up.',
      'Put replies that are the same answer into one group (different spelling, plural, capitalisation, added words, brand against generic name). Keep different answers apart, even when they are similar kinds of thing.',
      'For each group give: name, the answer as it should appear on the board, in British English, sentence case, as short as is natural; members, every reply that belongs to the group, copied exactly; aliases, up to eight other things a player might reasonably type for this answer (common misspellings, nicknames, alternative names). Aliases must never fit a different group.',
      'Every reply must appear in exactly one group. Replies that are not an answer at all (a refusal, a question back) go in one group named "(no answer)".'
    ].join('\n'),
    messages: [{ role: 'user', content: `The question: ${q}\n\nThe replies:\n${lines.join('\n')}` }],
    output_config: {
      effort: 'medium',
      format: { type: 'json_schema', schema: {
        type: 'object', additionalProperties: false, required: ['groups'],
        properties: { groups: { type: 'array', items: {
          type: 'object', additionalProperties: false, required: ['name', 'members', 'aliases'],
          properties: { name: { type: 'string' }, members: { type: 'array', items: { type: 'string' } }, aliases: { type: 'array', items: { type: 'string' } } }
        } } }
      } }
    }
  });
  let groups;
  try { groups = JSON.parse(textOf(msg)).groups; } catch { throw new Error('The grouping reply was not valid JSON.'); }
  // The counting is done here, not by the model: each reply is counted once, in the first group that claims it.
  const left = new Map(counts), out = [];
  for (const g of groups) {
    let n = 0; const seen = [];
    for (const m of g.members) if (left.has(m)) { n += left.get(m); left.delete(m); seen.push(m); }
    if (n && g.name !== '(no answer)') out.push({ a: g.name.trim(), n, k: [...new Set([...seen, ...g.aliases].map((s) => s.trim()).filter((s) => s && norm(s) !== norm(g.name)))].slice(0, 14) });
  }
  for (const [a, n] of left) out.push({ a, n, k: [] });      // anything the model left out stands on its own
  // An alias that also fits another answer would give points for the wrong tile, so drop it from both.
  const owner = new Map();
  for (const g of out) for (const s of [g.a, ...g.k]) { const key = norm(s); owner.set(key, owner.has(key) && owner.get(key) !== g ? null : g); }
  for (const g of out) g.k = g.k.filter((s) => owner.get(norm(s)) === g);
  return out.sort((x, y) => y.n - x.n || x.a.localeCompare(y.a));
}

// Is the board any fun? One runaway answer or a thin scatter both make a poor round.
function weak(top, answered) {
  if (top.length < 5) return 'fewer than five different answers';
  if (top[0].n > 0.75 * answered) return `one answer took ${top[0].n} of ${answered}`;
  if (top.slice(0, 5).reduce((t, x) => t + x.n, 0) < 0.4 * answered) return 'the top five cover under 40% of replies';
  if (top[4].n < 2) return 'the fifth answer came up only once';
  return '';
}

function readBoards(src) {
  const a = src.indexOf(BEGIN), b = src.indexOf(END);
  if (a < 0 || b < 0) throw new Error('Could not find the SURVEYS markers in functions/api/hundred.js');
  const m = /const SURVEYS = (\[[\s\S]*\]);/.exec(src.slice(a, b));
  return { a, b, boards: m ? JSON.parse(m[1]) : [] };
}
function writeBoards(boards) {
  const src = readFileSync(FILE, 'utf8'), { a, b } = readBoards(src);
  const head = src.slice(a, src.indexOf('\n', a) + 1);
  // Keep the boards in QUESTIONS order, so the day each one appears does not depend on the order they were run in.
  const order = (x) => { const i = QUESTIONS.indexOf(x.q); return i < 0 ? 1e6 : i; };
  boards.sort((x, y) => order(x) - order(y));
  writeFileSync(FILE, src.slice(0, a) + head + 'const SURVEYS = ' + JSON.stringify(boards, null, 1) + ';\n' + src.slice(b));
}

async function main() {
  let { boards } = readBoards(readFileSync(FILE, 'utf8'));
  if (REDO && REDO !== true) boards = boards.filter((x) => x.q !== REDO);
  let todo = QUESTIONS.filter((q) => !boards.some((x) => x.q === q));
  if (REDO && REDO !== true) todo = todo.filter((q) => q === REDO);
  if (ONLY) todo = todo.slice(0, ONLY);
  console.log(`${boards.length} board(s) already in the game. ${todo.length} question(s) to run, ${RUNS} times each, on ${MODEL}.`);
  if (DRY || !todo.length) { todo.forEach((q) => console.log('  ' + q)); return; }
  const headers = authHeaders();
  const day = new Date().toISOString().slice(0, 10);

  for (const q of todo) {
    console.log(`\n${q}`);
    const replies = (await pool(RUNS, PARALLEL, () => ask(headers, q))).filter(Boolean);
    process.stdout.write('\n');
    const counts = new Map();
    for (const r of replies) counts.set(r, (counts.get(r) || 0) + 1);
    const groups = await group(headers, q, counts);
    // Counts are shown out of 100 whatever --runs was, so the board always reads "times in 100".
    const scale = 100 / replies.length;
    const scaled = groups.map((g) => ({ ...g, n: Math.round(g.n * scale) })).filter((g) => g.n > 0);
    const top = scaled.slice(0, 5), tail = scaled.slice(5, 17);
    const why = weak(top, 100);
    console.log(scaled.slice(0, 10).map((g, i) => `  ${String(i + 1).padStart(2)}. ${g.a.padEnd(26)} ${g.n}`).join('\n'));
    if (why && !KEEP_WEAK) { console.log(`  Skipped: ${why}. (Use --keep-weak to keep boards like this.)`); continue; }
    boards.push({ q, asked: day, model: MODEL, top, tail });
    writeBoards(boards.slice());                 // saved after every question, so a stop loses nothing
    console.log('  Saved.');
  }
  console.log(`\nDone. ${boards.length} board(s) in functions/api/hundred.js.`);
  console.log(`Used ${usage.calls} calls, ${usage.input.toLocaleString()} input and ${usage.output.toLocaleString()} output tokens.`);
}
main().catch((e) => { console.error('\n' + (e && e.message || e)); process.exit(1); });
