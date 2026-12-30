// A slow chord made in the browser with Web Audio. It changes as you travel. There are no audio files.
let ctx, master, wet, voices = [], bell = 0, chord = -1;

const CHORDS = [   // one for each stop, in hertz
  [55, 82.41, 123.47, 185], [58.27, 87.31, 130.81, 196], [65.41, 98, 146.83, 220], [73.42, 110, 164.81, 246.94],
  [65.41, 98, 164.81, 246.94], [87.31, 130.81, 196, 261.63], [65.41, 130.81, 196, 329.63],
];

export function start() {
  if (ctx) { ctx.resume(); return level(1); }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ctx = new Audio();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  // A few seconds of fading noise makes a room big enough for space.
  const room = ctx.createConvolver(), n = ctx.sampleRate * 5, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  room.buffer = b;
  wet = ctx.createGain(); wet.gain.value = 0.5;
  wet.connect(room).connect(master);
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass'; soft.frequency.value = 520;
  soft.connect(master); soft.connect(wet);
  voices = CHORDS[0].flatMap((f, i) => [-3, 3].map(cents => {
    const o = ctx.createOscillator(), g = ctx.createGain(), sway = ctx.createOscillator(), depth = ctx.createGain();
    o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = cents;
    g.gain.value = 0.05 / (1 + i * 0.5); depth.gain.value = g.gain.value * 0.6;
    sway.frequency.value = 0.03 + 0.017 * i + (cents > 0 ? 0.011 : 0);
    sway.connect(depth).connect(g.gain); o.connect(g).connect(soft); o.start(); sway.start();
    return { o, i };
  }));
  level(1);
}
function level(v) { if (ctx) master.gain.setTargetAtTime(v * 0.8, ctx.currentTime, v ? 1.2 : 0.25); }
export const stop = () => level(0);
export function pause(hidden) { if (ctx) hidden ? ctx.suspend() : ctx.resume(); }

// Called every frame with the nearest stop.
export function follow(stop) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (stop !== chord) { chord = stop; for (const v of voices) v.o.frequency.setTargetAtTime(CHORDS[stop][v.i], t, 2.5); }
  if (t > bell) {
    if (bell) note(CHORDS[stop][1 + Math.floor(Math.random() * 3)] * (Math.random() < 0.5 ? 2 : 4), t);
    bell = t + 5 + Math.random() * 9;
  }
}
function note(f, t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
  o.connect(g); g.connect(wet); o.start(t); o.stop(t + 4.1);
}
