// Guardrails: the sound player. Web Audio, decoded once, played from buffers.
// A cue with no file is silent. Nothing here makes or replaces a sound.
import { READY, CUES } from './audio/manifest.js';

const BASE = new URL('./audio/', import.meta.url);
const KEY = 'gr:mute';
let ctx = null, master = null, musicGain = null;
let muted = false;
const buffers = {}, pending = {}, loops = {}, shots = {};
let wantMusic = false, musicNode = null, track = 'music_level';

try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

function context() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
  } catch (e) { ctx = null; }
  return ctx;
}

function decode(c, data) {
  return new Promise((ok, no) => {
    const p = c.decodeAudioData(data, ok, no);
    if (p && p.then) p.then(ok, no);
  });
}

function loadOne(name) {
  const cue = CUES[name];
  if (!cue || READY.indexOf(cue.file) < 0) return Promise.resolve();
  if (cue.music && navigator.connection && navigator.connection.saveData) return Promise.resolve();
  if (pending[name]) return pending[name];
  const c = context();
  if (!c) return Promise.resolve();
  pending[name] = fetch(new URL(cue.file, BASE))
    .then(r => r.ok ? r.arrayBuffer() : null)
    .then(d => d && decode(c, d))
    .then(b => { if (b) { buffers[name] = b; if (name === track && wantMusic) music(true); } })
    .catch(() => {});
  return pending[name];
}

export function load(names) { return Promise.all(names.map(loadOne)); }
// Everything else, with only the one music track chosen for this visit.
export function loadRest(name) {
  if (name && CUES[name]) track = name;
  return load(Object.keys(CUES).filter(k => !CUES[k].music || k === track));
}

export function wake() { const c = context(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
export function sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }

function source(name) {
  const b = buffers[name], cue = CUES[name];
  if (!ctx || !b) return null;
  const n = ctx.createBufferSource(); n.buffer = b;
  if (cue.loop) {
    n.loop = true;
    if (Array.isArray(cue.loop)) { n.loopStart = cue.loop[0]; n.loopEnd = cue.loop[1]; }
  }
  return n;
}

const last = {};
// rate bends the pitch (the brick coming back out). The same cue cannot start twice within
// 0.12 s, so several robots lost together do not stack into one very loud sound.
export function play(name, rate) {
  const n = source(name);
  if (!n) return;
  if (ctx.currentTime - (last[name] || -1) < 0.12) return;
  last[name] = ctx.currentTime;
  if (rate) n.playbackRate.value = rate;
  const gn = ctx.createGain(); gn.gain.value = CUES[name].vol == null ? 1 : CUES[name].vol;
  n.connect(gn); gn.connect(master); n.start();
  shots[name] = n;
}
// Cut a one-off sound short (the tunnel run, when the takeover is skipped).
export function stop(name) { if (shots[name]) { try { shots[name].stop(); } catch (e) {} delete shots[name]; } }

// Start or stop a looping effect (push_loop, dig_loop).
export function loop(name, on) {
  if (on && !loops[name]) {
    const n = source(name);
    if (!n) return;
    const gn = ctx.createGain(); gn.gain.value = CUES[name].vol == null ? 1 : CUES[name].vol;
    n.connect(gn); gn.connect(master); n.start();
    loops[name] = n;
  } else if (!on && loops[name]) {
    try { loops[name].stop(); } catch (e) {}
    delete loops[name];
  }
}

// Music never holds anything up: it fades in whenever it has decoded.
export function music(on) {
  wantMusic = on;
  if (!ctx) return;
  const t = ctx.currentTime;
  if (on && !musicNode) {
    const n = source(track);
    if (!n) return;
    n.connect(musicGain); n.start(); musicNode = n;
    musicGain.gain.cancelScheduledValues(t);
    musicGain.gain.setValueAtTime(0, t);
    musicGain.gain.linearRampToValueAtTime(CUES[track].vol, t + 1.2);
  } else if (!on && musicNode) {
    try { musicNode.stop(); } catch (e) {}
    musicNode = null;
  }
}

// Drop the music out under the win and lose stings, or bring it back.
export function duck(down) {
  if (!ctx) return;
  const t = ctx.currentTime;
  musicGain.gain.cancelScheduledValues(t);
  musicGain.gain.setTargetAtTime(down ? 0 : CUES[track].vol, t, 0.12);
}

export const has = (name) => !!buffers[name];
export const isMuted = () => muted;
export function setMuted(m) {
  muted = !!m;
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
  if (master) master.gain.value = muted ? 0 : 1;
}

export function stopAll() {
  Object.keys(loops).forEach(k => loop(k, false));
  music(false);
  if (ctx) { try { ctx.close(); } catch (e) {} }
  ctx = master = musicGain = null;
  // A new context starts its clock at zero, so times kept from the old one must go with it.
  Object.keys(last).forEach(k => delete last[k]);
  Object.keys(shots).forEach(k => delete shots[k]);
  // Decoded buffers belong to the closed context's page and can be reused by a new one.
  Object.keys(pending).forEach(k => { if (!buffers[k]) delete pending[k]; });
}
