// Every sound is made in the browser with Web Audio. There are no audio files.

let ctx, master, noise, roomGain, whisperGain, breathGain;
let muted = false, nextBeat = 0;

export const isMuted = () => muted;

export function start(silent) {
  muted = silent;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ctx = new Audio();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 12;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(limit).connect(ctx.destination);

  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  roomGain = gain(0);
  roomGain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 6);
  for (const f of [41, 41.7, 61.3]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.connect(filter('lowpass', 120, 2, roomGain));
    o.start();
  }
  breathGain = gain(0);
  loopNoise(filter('bandpass', 420, 0.8, breathGain));
  whisperGain = gain(0);
  for (const f of [1700, 2900, 4300]) loopNoise(filter('bandpass', f, 7, whisperGain));
}

export function setMuted(m) {
  muted = m;
  if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
}

export function pause(hidden) {
  if (ctx) hidden ? ctx.suspend() : ctx.resume();
}

function gain(v, to = master) { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
function filter(type, f, q, to) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to);
  return b;
}
function loopNoise(to) {
  const s = ctx.createBufferSource();
  s.buffer = noise; s.loop = true; s.connect(to); s.start(0, Math.random() * 2);
}

function tone(type, from, to, length, volume, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = gain(0);
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g); o.start(t); o.stop(t + length + 0.05);
}
function hiss(type, f, q, length, volume, delay = 0) {
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), g = gain(0);
  s.buffer = noise;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(filter(type, f, q, g));
  s.start(t, Math.random() * 2, length + 0.1);
}

const heard = fn => (...args) => { if (ctx && !muted) fn(...args); };

export const ratchet = heard(() => {
  for (let i = 0; i < 4; i++) hiss('bandpass', 2300 - i * 180, 9, 0.05, 0.5, i * 0.06);
  tone('triangle', 190, 90, 0.2, 0.2, 0.24);
});
export const squelch = heard(() => {
  hiss('lowpass', 700, 6, 0.22, 0.6);
  tone('sine', 150, 55, 0.2, 0.35);
  hiss('bandpass', 1500, 5, 0.09, 0.3, 0.1);
});
export const slide = heard(() => { hiss('bandpass', 620, 2, 0.2, 0.45); tone('triangle', 130, 70, 0.12, 0.3, 0.14); });
export const stuck = heard(() => tone('triangle', 85, 60, 0.12, 0.3));
export const knock = heard((i, volume = 0.8) => {
  const f = [150, 118, 92, 70][i];
  tone('sine', f * 1.8, f, 0.22, volume);
  hiss('lowpass', 900, 1, 0.05, volume * 0.7);
});
export const wrong = heard(() => { tone('sawtooth', 58, 38, 0.9, 0.5); hiss('lowpass', 300, 3, 0.7, 0.5); });
export const bolt = heard(() => {
  hiss('bandpass', 480, 4, 0.8, 0.6);
  tone('square', 70, 45, 0.3, 0.25, 0.7);
  tone('sine', 110, 36, 1.4, 0.7, 0.72);
});
export const fall = heard(() => { for (let i = 0; i < 9; i++) tone('triangle', 1500 + Math.random() * 1200, 900, 0.05, 0.12, 0.1 + i * 0.07 + Math.random() * 0.05); });

export const creak = heard((length = 2.6) => {
  const t = ctx.currentTime, o = ctx.createOscillator(), g = gain(0);
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(34, t);
  for (let i = 1; i < 14; i++) o.frequency.linearRampToValueAtTime(24 + Math.random() * 46, t + length * i / 14);
  g.gain.linearRampToValueAtTime(0.5, t + 0.3);
  g.gain.linearRampToValueAtTime(0, t + length);
  o.connect(filter('bandpass', 640, 5, g));
  o.start(t); o.stop(t + length);
});

export const scream = heard(() => {
  const t = ctx.currentTime, g = gain(0);
  g.gain.linearRampToValueAtTime(0.55, t + 0.03);
  g.gain.setValueAtTime(0.55, t + 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
  for (const f of [311, 330, 466, 701, 739]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.6, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(f * 1.2, t + 1);
    o.connect(filter('bandpass', 1300, 0.7, g));
    o.start(t); o.stop(t + 1.15);
  }
  hiss('highpass', 900, 0.7, 0.8, 0.5);
  tone('sine', 90, 24, 1.6, 0.9);
});

// Called every frame. dread runs from 0 to 1; rate is heartbeats per second, 0 for none.
export function ambience(dread, rate, breathing) {
  if (!ctx || muted) return false;
  const t = ctx.currentTime;
  const word = Math.max(0, Math.sin(t * 11 + Math.sin(t * 3.1) * 4)) * Math.max(0, Math.sin(t * 0.37));
  whisperGain.gain.setTargetAtTime(dread > 0.4 ? word * (dread - 0.35) * 0.09 : 0, t, 0.03);
  breathGain.gain.setTargetAtTime(breathing * (0.5 + 0.5 * Math.sin(t * 1.5)) * 0.14, t, 0.12);
  if (rate > 0 && t >= nextBeat) {
    nextBeat = t + 1 / rate;
    tone('sine', 62, 38, 0.2, 0.35 + dread * 0.4);
    tone('sine', 54, 34, 0.24, 0.22 + dread * 0.3, 0.2);
  }
  return true;
}
export function silence() {
  if (!ctx) return;
  for (const g of [whisperGain, breathGain, roomGain]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
}
export function room(level) {
  if (ctx) roomGain.gain.setTargetAtTime(level, ctx.currentTime, 0.3);
}
