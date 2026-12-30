// The camera always looks at us. Where it is comes down to three numbers: how far along the
// journey it is (0 is the whole universe, 6 is Earth) and two angles.
import { AU, TO_CENTRE, ECL_TO_GAL, EARTH_RADIUS, transpose } from './sky.js';

export const FOV = 45 * Math.PI / 180;
// Distance from the camera at each stop, as a power of ten in light-years.
export const DEPTHS = [11.12, 8.97, 6.72, 5.14, 1.55, -2.88, -8.58];
export const LAST = DEPTHS.length - 1;
// One step further out than the map admits to.
export const TURTLE = -1;
// Past the last stop you can lean in, down to about 3,300 kilometres above the ground.
export const CLOSEST = LAST + 0.4;
const LEAN = 0.6, EASE = 0.06;   // how fast that goes, and how soon it slows to it

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

// A smooth curve through the stops that never turns back on itself (Fritsch-Carlson).
const steps = DEPTHS.slice(1).map((v, i) => v - DEPTHS[i]);
const slopes = DEPTHS.map((_, i) => i === 0 ? steps[0] : i === LAST ? steps[LAST - 1] * 0.6 : 2 * steps[i - 1] * steps[i] / (steps[i - 1] + steps[i]));
export function depth(s) {
  if (s < 0) return DEPTHS[0] + 0.8 * (1 - Math.exp(slopes[0] * Math.min(-s, 1) / 0.8));
  if (s > LAST) { const x = Math.min(s, CLOSEST) - LAST; return DEPTHS[LAST] - EASE * (-slopes[LAST] - LEAN) * (1 - Math.exp(-x / EASE)) - LEAN * x; }
  const i = Math.min(LAST - 1, Math.floor(s)), t = s - i, u = 1 - t;
  return (1 + 2 * t) * u * u * DEPTHS[i] + t * u * u * slopes[i] + t * t * (3 - 2 * t) * DEPTHS[i + 1] - t * t * u * slopes[i + 1];
}

// The place on the journey from which the camera is a given distance away
export function nearer(far) {
  let a = 0, b = LAST;
  if (depth(b) > Math.log10(far)) return LAST;
  if (depth(a) < Math.log10(far)) return 0;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; depth(m) > Math.log10(far) ? a = m : b = m; }
  return b;
}

// Follows a goal without ever changing speed suddenly. Returns the new place and speed.
export function glide(at, goal, speed, dt, stiff = 7) {
  const gap = at - goal, k = (speed + stiff * gap) * dt, e = Math.exp(-stiff * dt);
  return [goal + (gap + k) * e, (speed - stiff * k) * e];
}

// The point looked at, in light-years from the Sun. Far out it leans towards whatever fills the
// view; close in it settles on the Sun, then on Earth. Each lean shrinks faster than the view
// does, so we never slide out of the picture on the way in.
const leaning = (log, size) => { const r = 10 ** (2 * log) / size ** 2; return r / (r + 1); };
export function focus(log, earth, aspect = 2) {
  const room = Math.min(1, aspect);   // narrow screens have less room to lean
  const lean = leaning(log, TO_CENTRE) * 0.78 * TO_CENTRE * room;
  const between = leaning(log, 1.4e6) * 0.42 * room;
  const home = 1 - leaning(log, 3 * AU);
  return [
    lean + ANDROMEDA[0] * between + earth[0] * home,
    ANDROMEDA[1] * between + earth[1] * home,
    ANDROMEDA[2] * between + earth[2] * home,
  ];
}
const ANDROMEDA = [-1.207e6, 1.927e6, -0.931e6];

const quat = m => {   // from three rows whose columns are the axes; the matrix never needs a half turn here
  const w = Math.sqrt(Math.max(0, 1 + m[0][0] + m[1][1] + m[2][2])) / 2;
  return [w, (m[2][1] - m[1][2]) / (4 * w), (m[0][2] - m[2][0]) / (4 * w), (m[1][0] - m[0][1]) / (4 * w)];
};
const ECLIPTIC = quat(ECL_TO_GAL);
const unquat = ([w, x, y, z]) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
  [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
  [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
];
// "Up" is galactic north among the stars and turns to the north of Earth's orbit on the way in.
export function frame(log) {
  const t = 1 - smooth(-2.6, 0.6, log), q = ECLIPTIC, sign = q[0] < 0 ? -1 : 1;
  const half = Math.acos(clamp(q[0] * sign)), k = half < 1e-6 ? 0 : Math.sin(half * t) / Math.sin(half);
  return unquat([Math.cos(half * t), q[1] * sign * k, q[2] * sign * k, q[3] * sign * k]);
}

export const EDGE = 4.62e10;   // light-years to the edge of what we can see
export function look({ s, yaw, pitch, aspect }, earth) {
  const near = smooth(LAST, CLOSEST, s);
  const log = depth(s) + Math.log10(clamp(1 / aspect, 1, 2.4)) * (1 - near), D = 10 ** log, F = frame(log);
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const col = (a, b, c) => F.map(r => r[0] * a + r[1] * b + r[2] * c);
  const back = col(cp * cy, cp * sy, sp), up = col(-sp * cy, -sp * sy, cp), right = col(-sy, cy, 0);
  const at = focus(log, earth, aspect);
  at[2] -= smooth(0, 1, -s) * 2.5 * EDGE;   // make room for what is underneath
  const eye = at.map((v, i) => v + back[i] * D);
  // Close to the ground, look up a little, so the edge of the Earth stays in the picture.
  const tilt = near * 0.48, ct = Math.cos(tilt), st = Math.sin(tilt);
  const rows = [right, up.map((v, i) => v * ct + back[i] * st), back.map((v, i) => v * ct - up[i] * st)];
  // How far off the thing in the middle is: the Earth's centre, or close in, the ground.
  const ground = D * ct - Math.sqrt(Math.max(0, EARTH_RADIUS ** 2 - (D * st) ** 2));
  return {
    log, D, F, near, range: near ? mix(D, ground, near) : D, at, eye, rows, f: 1 / Math.tan(FOV / 2),
    rot: [0, 1, 2].flatMap(c => rows.map(r => r[c])),   // column by column, for WebGL
    // Where something is on the way from the eye, in camera distances. Subtracting the focus first keeps small things exact.
    seen: p => { const d = p.map((v, i) => (v - at[i]) / D - back[i]); return rows.map(r => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]); },
    turn: v => rows.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]),
  };
}

// The angles that keep something low above the Earth in view, given where it is from the Earth's centre (ecliptic)
export function over(v, s) {
  const near = smooth(LAST, CLOSEST, s);
  return [Math.atan2(v[1], v[0]) - mix(0.45, 0.04, near), clamp(Math.asin(v[2] / Math.hypot(...v)) - mix(0.12, 0.34, near), -1.2, 1.2)];
}

// The angle to stand at so the Sun lights most of the side facing us.
export function sunny(earthInAU) {
  return Math.atan2(-earthInAU[1], -earthInAU[0]) + 0.95;
}
export { AU, transpose };

// Try standing all round, and pick the view that shows both it and us, clear of the words on the screen (keepOff).
export function stand({ at, far, label, w, h, lift, keepOff, earth }) {
  const apart = Math.min(w, h) * 0.32;
  const covered = (x0, x1, y) => x0 < 8 || x1 > w - 8 || y < 24 || y > h - 24 || keepOff.some(r => x0 < r.right + 6 && x1 > r.left - 6 && y - 24 < r.bottom && y + 40 > r.top);
  let best = { cost: Infinity };
  for (const back of [3.6, 5, 7]) {
    if (best.cost < 200) break;   // good enough from here
    const s = nearer(far * back);
    for (let yaw = -Math.PI; yaw < Math.PI; yaw += 0.2) for (const pitch of [0.2, 0.4, 0.7, 1, 1.25, -0.3, -0.7, -1.1]) {
      const v = look({ s, yaw, pitch, aspect: w / h }, earth), k = v.f * h / 2;
      const [[x, y, deep], [hx, hy, hz]] = [at, v.log < -2 ? earth : [0, 0, 0]].map(p => { const q = v.seen(p); return [w / 2 + q[0] * k / -q[2], h / 2 * (1 - lift) - q[1] * k / -q[2], q[2]]; });
      if (deep > -0.1 || hz > -0.1) continue;
      const cost = (covered(x - 12, x + label, y) && covered(x - label, x + 12, y) ? 2000 : 0) + (covered(hx - 12, hx + 12, hy) ? 1000 : 0)
        + Math.abs(Math.hypot(x - hx, y - hy) - apart) + Math.abs(pitch - 0.3) * 60 + (back - 3.6) * 30;
      if (cost < best.cost) best = { cost, s, yaw, pitch };
    }
  }
  return best;
}
