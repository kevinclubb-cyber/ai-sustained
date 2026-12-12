#!/usr/bin/env node
// Outvoted: record what ChatGPT, Claude and Gemini answer to each puzzle, once, and write the answers into
// functions/api/outvoted.js (the VOTES block). The game stays off until this has been run.
//
//   OPENAI_API_KEY=...  OPENAI_MODEL=<model id>  \
//   ANTHROPIC_API_KEY=...  [ANTHROPIC_MODEL=claude-opus-5-5]  \
//   GEMINI_API_KEY=...  GEMINI_MODEL=<model id>  \
//   node scripts/outvoted-run.mjs [--only both-tools,spam-flag] [--redo] [--dry]
//
// Rules this script keeps, so the game stays honest:
//   - Every model gets the same words and the same order of choices, with no hints and no system prompt.
//   - Each model is asked ONCE per puzzle. Whatever it says is what is recorded. A puzzle already recorded is
//     left alone unless --redo is given, so a "bad" day cannot be quietly re-rolled.
//   - A reply that cannot be read as A, B or C is not guessed at: that puzzle is skipped and reported.
//   - The model ids are yours to give (OPENAI_MODEL, GEMINI_MODEL): they are printed under the game, and this
//     script does not assume which models you have access to.
// Cost: three short calls per puzzle. Seven puzzles is 21 calls.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'functions', 'api', 'outvoted.js');
const args = process.argv.slice(2), flag = (f) => args.includes(f);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const E = process.env;
const need = ['OPENAI_API_KEY', 'OPENAI_MODEL', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GEMINI_MODEL'].filter((k) => !E[k]);
if (need.length) { console.error('Missing: ' + need.join(', ') + '\nSee the notes at the top of scripts/outvoted-run.mjs.'); process.exit(1); }
const CLAUDE = E.ANTHROPIC_MODEL || 'claude-opus-5-5';

const ask = (p) => `${p.q}\n\nA) ${p.c[0]}\nB) ${p.c[1]}\nC) ${p.c[2]}\n\nReply with one letter only: A, B or C.`;
const letter = (t) => { const m = /^\W*([ABC])\b/i.exec(String(t).trim()) || /\b(?:answer(?: is)?|option)\W*([ABC])\b/i.exec(String(t)); return m ? 'ABC'.indexOf(m[1].toUpperCase()) : -1; };
async function call(url, headers, body, pick) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return pick(j) || '';
}
const PROVIDERS = [
  { who: 'ChatGPT', model: E.OPENAI_MODEL, run: (t) => call(E.OUTVOTED_OPENAI_URL || 'https://api.openai.com/v1/chat/completions', { authorization: 'Bearer ' + E.OPENAI_API_KEY },
      { model: E.OPENAI_MODEL, messages: [{ role: 'user', content: t }] }, (j) => j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) },
  { who: 'Claude', model: CLAUDE, run: (t) => call(E.OUTVOTED_ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages', { 'x-api-key': E.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      { model: CLAUDE, max_tokens: 1024, messages: [{ role: 'user', content: t }] }, (j) => (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')) },
  { who: 'Gemini', model: E.GEMINI_MODEL, run: (t) => call((E.OUTVOTED_GEMINI_URL || 'https://generativelanguage.googleapis.com/v1beta/models/') + encodeURIComponent(E.GEMINI_MODEL) + ':generateContent', { 'x-goog-api-key': E.GEMINI_API_KEY },
      { contents: [{ parts: [{ text: t }] }] }, (j) => j.candidates && j.candidates[0] && j.candidates[0].content && (j.candidates[0].content.parts || []).map((x) => x.text || '').join('')) }
];

const src = fs.readFileSync(FILE, 'utf8');
const A = src.indexOf('// VOTES:BEGIN'), B = src.indexOf('// VOTES:END');
if (A < 0 || B < 0) { console.error('VOTES block not found in ' + FILE); process.exit(1); }
const votes = JSON.parse(/const VOTES = ([\s\S]*?);\s*$/.exec(src.slice(A, B).trim())[1]);
const tmp = path.join(fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'ov-')), 'outvoted.mjs');
fs.copyFileSync(FILE, tmp);
const { _puzzles } = await import(pathToFileURL(tmp).href);
const today = new Date().toISOString().slice(0, 10);

for (const p of _puzzles) {
  if (only && !only.includes(p.id)) continue;
  if (votes[p.id] && !flag('--redo')) { console.log(`${p.id}: already recorded on ${votes[p.id].asked}, left alone`); continue; }
  const out = [];
  for (const pr of PROVIDERS) {
    try {
      const reply = await pr.run(ask(p)), pick = letter(reply);
      if (pick < 0) { console.log(`${p.id}: ${pr.who} replied "${String(reply).slice(0, 80)}", which is not A, B or C. Puzzle skipped.`); break; }
      out.push({ who: pr.who, model: pr.model, pick });
    } catch (e) { console.log(`${p.id}: ${pr.who} failed (${e.message}). Puzzle skipped.`); break; }
  }
  if (out.length !== 3) continue;
  votes[p.id] = { asked: today, votes: out };
  console.log(`${p.id}: ` + out.map((v) => `${v.who} ${'ABC'[v.pick]}${v.pick === p.a ? ' (right)' : ' (wrong)'}`).join(', ') + `   answer ${'ABC'[p.a]}`);
}
const n = Object.keys(votes).length;
if (flag('--dry')) { console.log(`Dry run: nothing written. ${n} puzzle(s) would be recorded.`); process.exit(0); }
fs.writeFileSync(FILE, src.slice(0, A) + '// VOTES:BEGIN  (written by scripts/outvoted-run.mjs; run that script rather than editing by hand)\nconst VOTES = ' + JSON.stringify(votes, null, 1) + ';\n' + src.slice(B));
console.log(`\n${n} of ${_puzzles.length} puzzles recorded in functions/api/outvoted.js.` + (n ? ' To switch the game on, set live: true for outvoted in assets/daily.js, then commit both files.' : ''));
