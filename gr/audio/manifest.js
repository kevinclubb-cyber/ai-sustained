// Guardrails audio: which file plays for each cue, how loud, and where a loop turns.
// READY lists the files that are really in this folder. Only those are fetched, so an
// empty folder means a silent game and no failed requests.
// After adding or removing a file run:  python3 -I scripts/gr.py audio
export const READY = ['brick.mp3', 'hatch.mp3', 'lost.mp3', 'music_level.mp3', 'music_level_b.mp3', 'shipped.mp3', 'tunnel_journey.mp3', 'unlock.mp3', 'walk_loop.mp3'];
// loop: true loops the whole file; loop: [start, end] in seconds loops between two points
// (use this for MP3, which carries a little silence at each end).
export const CUES = {
  // The wall on the home page: one brick going in. Played a little lower when a brick comes back out.
  brick:       { file: 'brick.mp3',       vol: 0.8 },
  unlock:      { file: 'unlock.mp3',      vol: 0.9 },
  robot:       { file: 'robot.mp3',       vol: 0.8 },
  tunnel_open: { file: 'tunnel_open.mp3', vol: 0.9 },
  push_loop:   { file: 'push_loop.mp3',   vol: 0.7, loop: true },
  crumble:     { file: 'crumble.mp3',     vol: 0.9 },
  // One file for the whole tunnel run. When it is present it replaces tunnel_open, push_loop and crumble.
  tunnel_journey: { file: 'tunnel_journey.mp3', vol: 0.9 },
  // Two level tracks. The game plays one per visit and swaps on the next, so a visitor only ever downloads one.
  music_level:   { file: 'music_level.mp3',   vol: 0.38, loop: [0.05, 118.0], music: true },
  music_level_b: { file: 'music_level_b.mp3', vol: 0.34, loop: [0.05, 150.05], music: true },
  hatch:       { file: 'hatch.mp3',       vol: 0.55 },
  assign:      { file: 'assign.mp3',      vol: 0.7 },
  refuse:      { file: 'refuse.mp3',      vol: 0.7 },
  dig_loop:    { file: 'dig_loop.mp3',    vol: 0.6, loop: true },
  walk_loop:   { file: 'walk_loop.mp3',   vol: 0.3, loop: [0.3, 2.7] },
  plank:       { file: 'plank.mp3',       vol: 0.6 },
  post:        { file: 'post.mp3',        vol: 0.7 },
  shipped:     { file: 'shipped.mp3',     vol: 0.7 },
  lost:        { file: 'lost.mp3',        vol: 0.6 },
  win:         { file: 'win.mp3',         vol: 0.9 },
  lose:        { file: 'lose.mp3',        vol: 0.9 }
};
export const TAKEOVER = ['brick', 'unlock', 'robot', 'tunnel_open', 'push_loop', 'crumble', 'tunnel_journey'];
export const TRACKS = ['music_level', 'music_level_b'];
