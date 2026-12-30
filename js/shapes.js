// The parts nobody has a full catalogue for: the shape of our own galaxy, and the web of
// galaxies too far away to have been mapped one by one. Based on what is known, filled in by hand.
import { TO_CENTRE } from './sky.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
export function random(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const bell = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());

// Spiral arms: a point each passes through (angle from the Sun as seen from the centre, and radius
// in light-years), and how bright it is. Roughly after Reid et al. 2019.
const KPC = 3261.56, PITCH = Math.tan(12 * RAD);
export const ARMS = {
  scutum: { angle: 23, radius: 4.91 * KPC, weight: 1 },
  perseus: { angle: 40, radius: 8.87 * KPC, weight: 1 },
  sagittarius: { angle: 24, radius: 6.04 * KPC, weight: 0.55 },
  norma: { angle: 18, radius: 4.46 * KPC, weight: 0.55 },
};
export const onArm = (arm, radius) => arm.angle * RAD - Math.log(radius / arm.radius) / PITCH;
// From the centre of the galaxy, with the Sun at angle zero.
export const inGalaxy = (radius, angle, z = 0) => [-radius * Math.cos(angle), radius * Math.sin(angle), z];
export const fromSun = ([x, y, z]) => [x + TO_CENTRE, y, z];

export function galaxy() {
  const rnd = random(11), arms = Object.values(ARMS), total = arms.reduce((s, a) => s + a.weight, 0);
  const haze = [], dust = [], stars = [];
  const put = (list, p, size, alpha, c) => list.push(...p, size, alpha, ...c);
  const pick = () => { let t = rnd() * total; return arms.find(a => (t -= a.weight) <= 0) ?? arms[0]; };
  const arm = (spread, shift = 0) => {
    // The Orion Spur, the short piece of arm the Sun is in.
    if (rnd() < 0.05) {
      const a = (-22 + 75 * rnd()) * RAD;
      return inGalaxy(8.3 * KPC * Math.exp(-(a - 9 * RAD) * PITCH) + bell(rnd) * 900 * spread + shift, a, bell(rnd) * 250 * spread);
    }
    let r;
    do r = 9500 - 9000 * Math.log(1 - rnd()); while (r > 47000);
    const w = (700 + r * 0.035) * spread;
    return inGalaxy(r + bell(rnd) * w + shift, onArm(pick(), r) + bell(rnd) * 0.05, bell(rnd) * (180 + r * 0.006) * spread);
  };
  const disc = () => {
    let r;
    do r = -8500 * Math.log(1 - rnd() * rnd()); while (r > 50000);
    return inGalaxy(r, rnd() * TAU, bell(rnd) * 650);
  };
  const bar = () => {
    const a = 27 * RAD, x = bell(rnd) * 6200, y = bell(rnd) * 2300;
    return [-(x * Math.cos(a) - y * Math.sin(a)), x * Math.sin(a) + y * Math.cos(a), bell(rnd) * 1700];
  };
  for (let i = 0; i < 2600; i++) put(haze, disc(), 7000, 0.0085, [0.95, 0.80, 0.66]);
  for (let i = 0; i < 1500; i++) put(haze, bar(), 3800, 0.0085, [1.0, 0.72, 0.44]);
  for (let i = 0; i < 9000; i++) {
    const p = arm(1.15), thin = Math.min(1, Math.max(0, (Math.hypot(...p) - 24000) / 16000));   // the ends of the arms fade away
    put(haze, p, 3600 + 3400 * thin, 0.0085 - 0.0062 * thin, [0.44, 0.60, 1.0]);
  }
  for (let i = 0; i < 3400; i++) put(dust, arm(0.55, -900), 500 + 1100 * rnd(), 0.30, [1, 1, 1]);
  for (let i = 0; i < 52000; i++) {
    const k = rnd();
    if (k < 0.6) { const t = rnd(); put(stars, arm(0.8), t > 0.965 ? 260 : 60, t > 0.965 ? 0.55 : 0.30 + 0.5 * rnd() ** 4, t > 0.965 ? [1.0, 0.34, 0.46] : [0.68, 0.80, 1.0]); }
    else if (k < 0.85) put(stars, disc(), 60, 0.26, [1.0, 0.88, 0.72]);
    else put(stars, bar(), 60, 0.30, [1.0, 0.80, 0.55]);
  }
  return { haze: new Float32Array(haze), dust: new Float32Array(dust), stars: new Float32Array(stars) };
}

// Points pulled onto the lines where bubbles meet, which is roughly how galaxies are spread out.
export function web(count = 110000, cells = 11) {
  const rnd = random(5), n = cells + 2, seeds = new Float32Array(n * n * n * 3);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (z * n * n + y * n + x) * 3;
    seeds[i] = x + rnd(); seeds[i + 1] = y + rnd(); seeds[i + 2] = z + rnd();
  }
  const b = new ArrayBuffer(count * 8), xyz = new Int16Array(b), extra = new Uint8Array(b);
  for (let k = 0; k < count;) {
    const p = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1];
    if (p[0] * p[0] + p[1] * p[1] + p[2] * p[2] > 0.985) continue;
    const q = p.map(v => (v * 0.5 + 0.5) * cells + 1), c = q.map(Math.floor);
    const best = [[9e9], [9e9], [9e9]];
    for (let z = c[2] - 1; z <= c[2] + 1; z++) for (let y = c[1] - 1; y <= c[1] + 1; y++) for (let x = c[0] - 1; x <= c[0] + 1; x++) {
      if (x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n) continue;
      const i = (z * n * n + y * n + x) * 3, d = (seeds[i] - q[0]) ** 2 + (seeds[i + 1] - q[1]) ** 2 + (seeds[i + 2] - q[2]) ** 2;
      if (d < best[2][0]) { best[2] = [d, i]; best.sort((a, z2) => a[0] - z2[0]); }
    }
    for (const other of [best[1], best[2]]) {
      if (other[1] === undefined) continue;
      const a = [0, 1, 2].map(j => seeds[best[0][1] + j]), o = [0, 1, 2].map(j => seeds[other[1] + j]);
      const dir = a.map((v, j) => o[j] - v), l = Math.hypot(...dir);
      const gap = (Math.hypot(...o.map((v, j) => v - q[j])) ** 2 - Math.hypot(...a.map((v, j) => v - q[j])) ** 2) / (2 * l);
      const pull = gap * (0.88 + 0.12 * rnd());
      dir.forEach((v, j) => { q[j] += v / l * pull; });
    }
    const at = q.map(v => ((v - 1 + bell(rnd) * 0.022) / cells) * 2 - 1);
    if (Math.hypot(...at) > 0.985) continue;
    at.forEach((v, j) => { xyz[k * 4 + j] = v * 32767; });
    extra[k * 8 + 6] = 40 + 215 * rnd() ** 3;
    extra[k * 8 + 7] = 255 * rnd();
    k++;
  }
  return b;
}
