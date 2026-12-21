// Guardrails: replays a recorded run of the intended solution against the real simulation.
//   node scripts/gr-check.mjs
// The same inputs on the same ticks must give the same result every time, and ship at least 8 of 10.
import { createSim } from '../gr/sim.js';
import level from '../gr/level01.js';

// tick, action, agent (or post) id. Recorded 21 Dec 2026.
const RUN = [
  { t: 336, k: 'dive', id: 4 },   // dig through the dotted patch
  { t: 596, k: 'work', id: 4 },   // the leader bridges the gap
  { t: 627, k: 'rail', id: 6 },   // the next one holds the crowd back
  { t: 1014, k: 'lift', id: 1 }   // lift the post once the bridge is down
];

function play(run) {
  const s = createSim(level); s.start();
  const trace = [];
  while (!s.done) {
    for (const r of run) if (r.t === s.tick) (r.k === 'lift' ? s.lift(r.id) : s.assign(r.k, r.id));
    s.step();
    if (s.tick % 120 === 0) trace.push(s.agents.map(a => a.x + ',' + a.y + a.st[0]).join(' '));
  }
  return { shipped: s.shipped, lost: s.lost, ticks: s.tick, won: s.won, trace: trace.join('|') };
}

let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) bad++; };

const a = play(RUN), b = play(RUN), c = play(RUN);
check(a.won && a.shipped >= 8, `the intended solution ships ${a.shipped} of 10 in ${(a.ticks / 60).toFixed(1)} s`);
check(a.trace === b.trace && b.trace === c.trace && a.ticks === c.ticks, 'three replays are identical, tick for tick');
const idle = play([]);
check(idle.shipped === 0 && idle.lost === 0 && idle.ticks === level.seconds * 60, 'left alone, nobody is lost and the clock runs out');
const noRail = play(RUN.filter(r => r.k !== 'rail' && r.k !== 'lift'));
check(!noRail.won, `without the post the crowd follows the leader off the edge (${noRail.shipped} shipped)`);
const refused = (() => { const s = createSim(level); s.start(); for (let i = 0; i < 200; i++) s.step(); const ok = s.assign('dive', 1); return { ok, left: s.stock.dive }; })();
check(!refused.ok && refused.left === 2, 'Deep Dive on hard ground is refused and keeps its stock');
console.log('failures:', bad);
process.exit(bad ? 1 : 0);
