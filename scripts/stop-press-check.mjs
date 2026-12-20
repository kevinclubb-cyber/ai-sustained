#!/usr/bin/env node
// Stop Press supply check, for the owner only:   node scripts/stop-press-check.mjs [--add N] [--on YYYY-MM-DD]
//
// Says how many hand-written editions exist, which number plays today, and how many days are left before the game
// starts showing editions it has already shown (they repeat in order once the list runs out). Warns at seven days.
// --add N    what would happen if N editions were added to the end of the list today: the day each first plays.
// --on DATE  ask the same question about another UK date.
//
// It then runs fixtures against the real function: the edition changes at midnight UK time and at no other moment,
// including on the two days a year the clocks change, and the edition after the last is the first one again.
//
// It prints numbers and dates only. No draft, answer or story link is ever printed, and nothing here is part of
// the public site. A warning does not fail the run (it is for the owner's report); a failed fixture does.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = 'functions/api/stop-press.js', WARN_DAYS = 7, DAY = 864e5;
const src = fs.readFileSync(path.join(ROOT, FILE), 'utf8');
const START = (/const START = '(\d{4}-\d\d-\d\d)'/.exec(src) || [])[1];
if (!START) { console.log('PROBLEM: no START date found in ' + FILE); process.exit(1); }
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), 'm.mjs'); fs.copyFileSync(path.join(ROOT, FILE), tmp);
const mod = await import(pathToFileURL(tmp).href);
const N = mod._editions.length;

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const ukDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(t));
const noon = (iso) => Date.parse(iso + 'T12:00:00Z');
const numberOn = (iso) => Math.max(1, Math.round((noon(iso) - noon(START)) / DAY) + 1);
const dateOf = (n) => new Date(noon(START) + (n - 1) * DAY).toISOString().slice(0, 10);
const slot = (n, size) => (((n - 1) % size) + size) % size + 1;       // which authored edition plays as number n
const nice = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(noon(iso)));

// ---------- the report ----------
const on = arg('--on') || ukDay(Date.now()), today = numberOn(on), left = N - today;
console.log('Stop Press supply, as at ' + nice(on));
console.log('  Editions written: ' + N + '. Edition #1 ran on ' + nice(START) + '.');
console.log('  Today is #' + today + ', which shows written edition ' + slot(today, N) + ' of ' + N + '.');
let warning = '';
if (left < 0) {
  warning = 'REPEATING: the last unseen edition ran on ' + nice(dateOf(N)) + '. Players have been shown repeats for ' + (-left) + (left === -1 ? ' day' : ' days') + ' (since ' + nice(dateOf(N + 1)) + ').';
} else if (left <= WARN_DAYS) {
  warning = 'WARNING: ' + left + (left === 1 ? ' unseen edition is' : ' unseen editions are') + ' left after today. The first repeat will be on ' + nice(dateOf(N + 1)) + '.';
} else {
  console.log('  Unseen editions left after today: ' + left + '. The first repeat would be on ' + nice(dateOf(N + 1)) + '. A warning starts at ' + WARN_DAYS + ' days.');
}
if (warning) console.log('  ' + warning);

const add = Math.max(0, Math.floor(Number(arg('--add') || 0)));
if (add) {
  const size = N + add;
  console.log('\n  If ' + add + (add === 1 ? ' edition is' : ' editions are') + ' added to the end today (' + size + ' in all):');
  console.log('    today would show written edition ' + slot(today, size) + (slot(today, size) > N ? ' (new)' : ' (already shown)') + '.');
  for (let k = N + 1; k <= size; k++) {
    let n = today; while (slot(n, size) !== k) n++;
    console.log('    new edition ' + k + ' first plays as #' + n + ' on ' + nice(dateOf(n)) + (n === today ? ' (today)' : ', after ' + (n - today) + (n - today === 1 ? ' more day' : ' more days') + ' of editions already shown') + '.');
  }
  if (today > N) console.log('    Adding to a list that is already repeating also changes which old edition shows today, so a player who has\n    played today could be given a different board on reload. Add editions before the list runs out.');
}

// ---------- fixtures: the real function, with the clock set ----------
const RealDate = Date; let bad = 0, ran = 0;
function at(iso) {                      // the function's own idea of "today" at a given instant
  const fixed = RealDate.parse(iso);
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fixed); } static now() { return fixed; } };
  return mod.onRequestGet({ request: new Request('https://example.test/api/stop-press') }).then((r) => r.json()).finally(() => { globalThis.Date = RealDate; });
}
async function same(a, b, why) { ran++; const [x, y] = [await at(a), await at(b)]; if (x.today !== y.today) { bad++; console.log('  PROBLEM: ' + why + ': #' + x.today + ' at ' + a + ' but #' + y.today + ' at ' + b); } }
async function next(a, b, why) { ran++; const [x, y] = [await at(a), await at(b)]; if (y.today !== x.today + 1) { bad++; console.log('  PROBLEM: ' + why + ': #' + x.today + ' at ' + a + ' then #' + y.today + ' at ' + b); } }
// an ordinary winter night (GMT): midnight in London is 00:00Z
await same('2027-01-10T00:00:00Z', '2027-01-10T23:59:59Z', 'one edition all day');
await next('2027-01-10T23:59:59Z', '2027-01-11T00:00:00Z', 'changes at midnight');
// an ordinary summer night (BST): midnight in London is 23:00Z
await same('2027-07-10T22:59:59Z', '2027-07-10T12:00:00Z', 'summer: still the same day at 23:59 UK');
await next('2027-07-10T22:59:59Z', '2027-07-10T23:00:00Z', 'summer: changes at midnight UK, not midnight UTC');
// clocks go forward, Sunday 28 March 2027 (01:00 GMT becomes 02:00 BST): a 23-hour day
await next('2027-03-27T23:59:59Z', '2027-03-28T00:00:00Z', 'spring: Saturday to Sunday');
await same('2027-03-28T00:30:00Z', '2027-03-28T01:30:00Z', 'spring: no change when the clocks jump');
await same('2027-03-28T00:30:00Z', '2027-03-28T22:59:59Z', 'spring: one edition for the short day');
await next('2027-03-28T22:59:59Z', '2027-03-28T23:00:00Z', 'spring: Sunday to Monday at midnight BST');
// clocks go back, Sunday 31 October 2027 (02:00 BST becomes 01:00 GMT): a 25-hour day
await next('2027-10-30T22:59:59Z', '2027-10-30T23:00:00Z', 'autumn: Saturday to Sunday at midnight BST');
await same('2027-10-31T00:30:00Z', '2027-10-31T01:30:00Z', 'autumn: no change when the hour repeats');
await same('2027-10-30T23:00:00Z', '2027-10-31T23:59:59Z', 'autumn: one edition for the long day');
await next('2027-10-31T23:59:59Z', '2027-11-01T00:00:00Z', 'autumn: Sunday to Monday at midnight GMT');
// the number matches this script's own sum on every one of 800 days from the start, so no day is skipped or doubled
ran++;
for (let i = 0, prev = 0; i < 800; i++) {
  const iso = dateOf(i + 1), got = (await at(iso + 'T12:00:00Z')).today;
  if (got !== i + 1 || got !== prev + 1) { bad++; console.log('  PROBLEM: ' + iso + ' is #' + got + ', expected #' + (i + 1)); break; }
  prev = got;
}
// before the start the first edition shows; the edition after the last is the first again (compared in memory only)
ran++; if ((await at(dateOf(0) + 'T12:00:00Z')).today !== 1) { bad++; console.log('  PROBLEM: the day before START is not edition #1'); }
ran++;
{
  const get = (n) => mod.onRequestGet({ request: new Request('https://example.test/api/stop-press?n=' + n) }).then((r) => r.json()).then((d) => JSON.stringify(d.drafts));
  const [first, wrap, last] = [await get(1), await get(N + 1), await get(N)];
  if (first !== wrap) { bad++; console.log('  PROBLEM: edition #' + (N + 1) + ' is not a repeat of #1'); }
  if (N > 1 && first === last) { bad++; console.log('  PROBLEM: the first and last editions are the same'); }
}
console.log('\nFixtures: ' + ran + ' run, ' + bad + ' failed (midnight UK time, both clock changes, the repeat after the last edition).');
if (warning) console.log('For the owner: ' + warning);
process.exit(bad ? 1 : 0);
