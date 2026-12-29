// Small matrix and mesh helpers. Matrices are column-major, as WebGL expects.

export const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function mul(a, ...rest) {
  let m = a;
  for (const b of rest) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = m[r] * b[c * 4] + m[4 + r] * b[c * 4 + 1] + m[8 + r] * b[c * 4 + 2] + m[12 + r] * b[c * 4 + 3];
    }
    m = o;
  }
  return m;
}
export const move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const scale = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export function rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
export function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }
export function rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }

export function apply(m, [x, y, z], w = 1) {
  return [0, 1, 2, 3].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i] * w);
}
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), d = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * d, -1, 0, 0, 2 * far * near * d, 0];
}
export function lookAt(eye, target, up = [0, 1, 0]) {
  const z = norm(sub(eye, target)), x = norm(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}

// Meshes are flat arrays of position and normal, six numbers per vertex.

function polygon(out, pts, centre) {
  let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  if (dot(n, sub(pts[0], centre)) < 0) n = n.map(v => -v);
  for (let i = 1; i + 1 < pts.length; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) out.push(...p, ...n);
}

// A convex outline pushed out along z, with bevelled edges.
export function prism(outline, z0, z1, bevel) {
  const n = outline.length, out = [];
  const inset = outline.map((p, i) => {
    const a = outline[(i + n - 1) % n], b = outline[(i + 1) % n];
    const d1 = norm([p[0] - a[0], p[1] - a[1], 0]), d2 = norm([b[0] - p[0], b[1] - p[1], 0]);
    const n1 = [-d1[1], d1[0]], n2 = [-d2[1], d2[0]];
    const k = bevel / (1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
  });
  const cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n;
  const centre = [cx, cy, (z0 + z1) / 2];
  const layers = [
    inset.map(p => [...p, z0]), outline.map(p => [...p, z0 + bevel]),
    outline.map(p => [...p, z1 - bevel]), inset.map(p => [...p, z1]),
  ];
  polygon(out, layers[0], centre);
  polygon(out, layers[3], centre);
  for (let l = 0; l < 3; l++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    polygon(out, [layers[l][i], layers[l][j], layers[l + 1][j], layers[l + 1][i]], centre);
  }
  return new Float32Array(out);
}

export function box(w, h, d, bevel = 0.015) {
  const x = w / 2, y = h / 2;
  return prism([[-x, -y], [x, -y], [x, y], [-x, y]], -d / 2, d / 2, bevel);
}

// Spins a list of [radius, z] points round the z axis.
export function lathe(profile, segments = 72, smooth = false) {
  const out = [];
  const flat = profile.slice(1).map((p, i) => {
    const q = profile[i];
    const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
    return [(p[1] - q[1]) / l, -(p[0] - q[0]) / l];
  });
  const at = (i, seg) => {
    if (!smooth) return flat[seg];
    const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i)];
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  const vertex = (i, seg, a) => {
    const [r, z] = profile[i], [nr, nz] = at(i, seg), c = Math.cos(a), s = Math.sin(a);
    out.push(r * c, r * s, z, nr * c, nr * s, nz);
  };
  for (let s = 0; s < segments; s++) {
    const a = s / segments * Math.PI * 2, b = (s + 1) / segments * Math.PI * 2;
    for (let i = 0; i + 1 < profile.length; i++) {
      vertex(i, i, a); vertex(i, i, b); vertex(i + 1, i, b);
      vertex(i, i, a); vertex(i + 1, i, b); vertex(i + 1, i, a);
    }
  }
  return new Float32Array(out);
}

export const ring = (r0, r1, h, b = 0.014) =>
  lathe([[r0, 0], [r1, 0], [r1, h - b], [r1 - b, h], [r0 + b, h], [r0, h - b], [r0, 0]], 96);
export const disc = (r, h, b = 0.02) => lathe([[r, 0], [r, h - b], [r - b, h], [0, h]], 64);
export const sphere = () =>
  lathe(Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + i / 40 * Math.PI; return [Math.cos(a), Math.sin(a)]; }), 64, true);
export const tooth = () =>
  lathe([[0.075, -0.16], [0.095, -0.05], [0.108, 0.06], [0.104, 0.16], [0.086, 0.27], [0.058, 0.37], [0.028, 0.44], [0, 0.465]], 28, true);
