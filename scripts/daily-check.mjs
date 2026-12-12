#!/usr/bin/env node
// Checks the hand-written content of the daily games before it is pushed:  node scripts/daily-check.mjs
//   Stop Press: every draft has one wrong word in range, a correction that differs from it, a note, a reason and
//               a story that exists in this repository; no draft is repeated; no dashes in reader-facing text.
//   Outvoted:   every puzzle's answer is recomputed here from its numbers and must match the answer in the file.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = async (f) => { const t = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dc-')), 'm.mjs'); fs.copyFileSync(path.join(ROOT, f), t); return import(pathToFileURL(t).href); };
let bad = 0; const fail = (m) => { bad++; console.log('  PROBLEM: ' + m); };
const exists = (url) => fs.existsSync(path.join(ROOT, url, 'index.html'));
const dash = (t) => /[–—]/.test(t);

const { _editions } = await load('functions/api/stop-press.js');
const seen = new Set();
_editions.forEach((e, i) => {
  if (e.drafts.length !== 3) fail(`edition ${i + 1} has ${e.drafts.length} drafts, not 3`);
  e.drafts.forEach((d, k) => {
    const id = `edition ${i + 1} draft ${k + 1}`, h = d.h.join(' ');
    if (!(d.x >= 0 && d.x < d.h.length)) fail(`${id}: x is outside the headline`);
    else if (d.h[d.x].replace(/[,.]$/, '').toLowerCase() === String(d.to).toLowerCase()) fail(`${id}: the correction is the same as the wrong word`);
    for (const f of ['to', 'note', 'why', 'url', 'q']) if (!d[f]) fail(`${id}: ${f} is missing`);
    if (d.url && !exists(d.url)) fail(`${id}: no page at ${d.url}`);
    if (seen.has(h)) fail(`${id}: headline repeated`); seen.add(h);
    if ([h, d.to, d.note, d.why, d.q].some(dash)) fail(`${id}: contains a dash`);
    if (d.h.some((w) => /\s/.test(w) || !w)) fail(`${id}: a word in h is empty or holds a space`);
  });
});
console.log(`Stop Press: ${_editions.length} editions, ${seen.size} drafts checked`);

const { _puzzles } = await load('functions/api/outvoted.js');
// The same sums, done here independently of the file's answers.
const WORK = {
  'both-tools': () => String(60 + 50 - (100 - 20)),
  'laptop-charger': () => '£' + (1100 - 1000) / 2,
  'spam-flag': () => Math.round(100 * (0.1 * 0.9) / (0.1 * 0.9 + 0.9 * 0.1)) + '%',
  'majority-of-three': () => 'About ' + Math.round(10 * (0.8 ** 3 + 3 * 0.8 ** 2 * 0.2)) * 10 + '%',
  'doubling': () => 'Month ' + (12 - 1),
  'three-in-a-row': () => 'About ' + Math.round(100 * 0.9 ** 3) + '%',
  'up-then-down': () => { const v = 100 * 1.5 * 0.5; return v < 100 ? (100 - v) + '% cheaper' : v > 100 ? (v - 100) + '% dearer' : 'The same'; }
};
_puzzles.forEach((p) => {
  if (p.c.length !== 3 || new Set(p.c).size !== 3) fail(`${p.id}: needs three different choices`);
  if (!WORK[p.id]) fail(`${p.id}: no independent working in scripts/daily-check.mjs. Add one before this puzzle goes live.`);
  else if (WORK[p.id]() !== p.c[p.a]) fail(`${p.id}: the file says "${p.c[p.a]}" but the working gives "${WORK[p.id]()}"`);
  if (p.url && !exists(p.url)) fail(`${p.id}: no page at ${p.url}`);
  if ([p.q, p.why, p.sq, ...p.c].some(dash)) fail(`${p.id}: contains a dash`);
});
console.log(`Outvoted: ${_puzzles.length} puzzles checked`);
console.log(bad ? `\n${bad} problem(s). Fix them before pushing.` : '\nAll good.');
process.exit(bad ? 1 : 0);
