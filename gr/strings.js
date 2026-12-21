// Guardrails: every word the game shows, by language.
// Spanish falls back to English until its keys are filled in.
const en = {
  dialog: 'Guardrails, a hidden game',
  title: 'GUARDRAILS',
  strap: 'Governance first. Build second.',
  brief: 'Level 01: Unsupervised. Ten agents. No supervision. Get eight to Production.',
  start: 'Release the agents',
  dive: 'Deep Dive', work: 'Workaround', rail: 'Guardrail',
  diveHint: 'Digs straight down through soft ground.',
  workHint: 'Bridges the next gap it meets.',
  railHint: 'Plants a post. Everyone turns round. Tap the post to lift it.',
  noTool: 'Pick a tool, then an agent.',
  win: 'Shipped {n}/10. Nobody filed an incident report.',
  perfect: '10/10. Suspiciously competent.',
  lose: 'Shipped {n}/10. The post-mortem is going to be long.',
  skip: 'Skip', again: 'Go again', back: 'Back to work',
  pause: 'Pause', resume: 'Resume', fast: 'Double speed', restart: 'Restart',
  mute: 'Mute', unmute: 'Sound on',
  shipped: 'Shipped', lost: 'Lost', time: 'Time', left: 'left',
  best: 'Best so far: {n}/10 in {t}.',
  rotate: 'Drag the level to look along it. Sideways shows it all.',
  turn: 'Turn your phone sideways to play.', turnNote: 'Rotation locked? Play upright and drag the level along.',
  field: 'Playfield. Keys 1 to 3 choose a tool, the square brackets pick an agent or a post, Enter applies.',
  agent: 'Agent {n}', postName: 'Post',
  say: 'Shipped {s}. Lost {l}.'
};
const es = {};
export function strings(lang) {
  return Object.assign({}, en, /^es/i.test(lang || '') ? es : null);
}
