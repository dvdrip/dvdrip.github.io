import { NOISE } from './shaders.js';
import { random } from './shapes.js';

// What the universe is riding on. Measured in universes: the edge of ours is a ball of radius one
// at the origin, and the turtle swims towards +x underneath it.
const HEAD = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uProj;
uniform float uLift;
uniform vec3 uCentre;     // the universe, from the camera
uniform float uRadius;
uniform float uPx;
uniform mat3 uGround;     // from the screen's axes to the turtle's
uniform float uGain, uTime;
out vec4 o;
${NOISE}
// Three layers of noise are enough at this size.
float gasp(vec3 p) { return (0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.1 + 3.3)) * 1.107; }
`;

// The glowing cloud it swims through
export const seaFrag = `${HEAD}
void main() {
  vec3 d = uGround * normalize(vec3((vAt - vec2(0.0, uLift)) / uProj, -1.0)), drift = vec3(uTime * 0.004, 0.0, 0.0);
  float a = gasp(d * 2.6 + 1.4 * gasp(d * 2.0 + drift) + drift), b = gasp(d * 3.4 + 11.0 - drift);
  vec3 c = mix(vec3(0.010, 0.030, 0.100), vec3(0.030, 0.150, 0.260), smoothstep(0.35, 0.75, a));
  c += vec3(0.20, 0.05, 0.20) * smoothstep(0.48, 0.78, b) + vec3(0.30, 0.10, 0.06) * smoothstep(0.62, 0.85, a * 0.5 + b * 0.5);
  o = vec4(c * (0.25 + a) * (1.0 - smoothstep(0.1, 1.3, length(vAt))) * 0.42 * uGain, 0.0);
}`;

const SHAPE = `
float egg(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.0) / max(length(p / (r * r)), 1e-4); }
float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// A limb from a to b, ra wide at one end and rb at the other, squashed flat
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb, float squash) {
  vec2 pa = p.xy - a.xy, ba = b.xy - a.xy;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return (length(vec3(pa - ba * h, (p.z - mix(a.z, b.z, h)) * squash)) - mix(ra, rb, h)) / squash;
}
float nod() { return 0.12 * sin(uTime * 0.5 + 0.6); }

float shell(vec3 p) {
  // Broad at the shoulders, narrow at the tail, with a low ridge down the middle and a scalloped edge
  float w = 1.0 + 0.045 * (1.6 - p.x) + 0.012 * p.x * p.x;
  vec3 q = vec3(p.x + 0.15, p.y * w, p.z);
  float ang = atan(q.y, q.x), dome = egg(q - vec3(0.0, 0.0, -2.8), vec3(3.45, 2.75, 1.9 + 0.06 * exp(-q.y * q.y * 9.0)));
  float rim = egg(q - vec3(0.0, 0.0, -2.98), vec3(3.75, 3.05, 0.30) + 0.07 * abs(sin(ang * 11.0)));
  return blend(max(dome, -3.0 - p.z), rim, 0.30) * 0.85;
}
vec3 inHead(vec3 p) {   // the head is lifted, so work in axes that are lifted with it
  p -= vec3(4.75, 0.0, -1.72 + nod());
  return vec3(p.x * 0.94 + p.z * 0.34, p.y, p.z * 0.94 - p.x * 0.34);
}
float skin(vec3 p) {
  float beat = uTime * 0.5, side = abs(p.y);
  vec3 q = vec3(p.x, side, p.z);
  float d = egg(p - vec3(-0.1, 0.0, -3.1), vec3(3.2, 2.5, 0.72));
  d = blend(d, limb(p, vec3(2.3, 0.0, -2.95), vec3(4.3, 0.0, -1.98 + nod()), 0.92, 0.56, 1.0), 0.6);
  vec3 h = inHead(p);
  float head = egg(h, vec3(0.92, 0.62, 0.60));
  head = blend(head, egg(h - vec3(0.66, 0.0, -0.07), vec3(0.52, 0.36, 0.40)), 0.30);        // beak
  head = blend(head, egg(vec3(h.x, abs(h.y), h.z) - vec3(0.30, 0.36, 0.27), vec3(0.36, 0.20, 0.15)), 0.16);   // brow
  d = blend(d, head, 0.30);
  // Front flippers row, the back ones steer.
  float up = -0.35 + 0.65 * sin(beat), tip = -0.7 + 1.25 * sin(beat - 0.8);
  vec3 elbow = vec3(3.0, 3.35, -3.0 + up);
  float arm = limb(q, vec3(2.0, 1.6, -3.05), elbow, 0.66, 0.74, 1.9);
  arm = blend(arm, limb(q, elbow, vec3(1.9, 4.9, -3.0 + mix(up, tip, 0.55)), 0.74, 0.56, 3.0), 0.35);
  arm = blend(arm, limb(q, vec3(1.9, 4.9, -3.0 + mix(up, tip, 0.55)), vec3(0.4, 6.0, -3.0 + tip), 0.54, 0.10, 3.4), 0.25);
  d = blend(d, arm, 0.40);
  d = blend(d, limb(q, vec3(-2.4, 1.3, -3.05), vec3(-4.1, 2.3, -3.2 + 0.3 * sin(beat * 0.5)), 0.56, 0.36, 2.6), 0.3);
  return blend(d, limb(p, vec3(-3.2, 0.0, -3.05), vec3(-4.4, 0.0, -3.15), 0.30, 0.04, 1.4), 0.3);
}
float turtle(vec3 p) { return min(shell(p), skin(p)); }


// The stretch of the line of sight that could meet it, or false if it can't
bool within(out vec3 from, out vec3 ray, out float t, out float end) {
  vec3 d = normalize(vec3((vAt - vec2(0.0, uLift)) / uProj, -1.0));
  from = uGround * -uCentre / uRadius; ray = uGround * d;
  vec3 middle = from - vec3(0.4, 0.0, -2.8);
  float b = dot(middle, ray), h = b * b - dot(middle, middle) + 42.0;
  if (h < 0.0) return false;
  h = sqrt(h);
  // It lies flat, so only the slice of space it fills needs searching.
  vec2 slice = (vec2(-0.75, -6.1) - from.z) / (abs(ray.z) < 1e-4 ? 1e-4 : ray.z);
  t = max(max(-b - h, 0.01), min(slice.x, slice.y)); end = min(-b + h, max(slice.x, slice.y));
  return t < end;
}
`;

// How far one can safely go before anything is near, for a whole block of pixels at once. Zero if nothing is.
export const scoutFrag = `${HEAD}${SHAPE}
void main() {
  vec3 from, ray; float t, end;
  o = vec4(0.0);
  if (!within(from, ray, t, end)) return;
  for (int i = 0; i < 80 && t < end; i++) {
    float gap = turtle(from + ray * t);
    if (gap < t / uPx * 2.0) break;
    t += gap * 0.8;
  }
  if (t < end) o.r = t;
}`;

export const turtleFrag = `${HEAD}${SHAPE}
uniform sampler2D uNear;
uniform bool uScouted;
// The plates of a sea turtle's shell: five down the middle and four each side.
// Gives the distance to the nearest seam, and the way to the plate's middle in out_.
float plates(vec2 p, out vec2 out_, out float id) {
  const vec2 at[9] = vec2[9](vec2(2.35, 0.0), vec2(1.15, 0.0), vec2(-0.1, 0.0), vec2(-1.35, 0.0), vec2(-2.6, 0.0),
                             vec2(1.95, 1.55), vec2(0.55, 1.85), vec2(-0.85, 1.75), vec2(-2.1, 1.35));
  vec2 q = vec2(p.x, abs(p.y));
  float near = 1e3; int who = 0;
  for (int i = 0; i < 9; i++) { vec2 r = q - at[i]; float d = dot(r, r); if (d < near) { near = d; who = i; } }
  float seam = 1e3;
  for (int i = 0; i < 9; i++) if (i != who) { vec2 way = at[i] - at[who]; seam = min(seam, dot(0.5 * (at[i] + at[who]) - q, normalize(way))); }
  if (who > 4) seam = min(seam, q.y - 0.72); else seam = min(seam, 0.72 - q.y + 0.10 * abs(sin(q.x * 2.5)));
  out_ = q - at[who];
  id = float(who) + (p.y < 0.0 && who > 4 ? 9.0 : 0.0);
  return abs(seam);
}
// Scales: like a cracked surface. Gives the distance to the nearest crack.
float scales(vec3 p, out vec3 out_, out float id) {
  ivec3 c = ivec3(floor(p)); vec3 f = fract(p);
  float a = 9.0, b = 9.0;
  for (int k = 0; k < 27; k++) {
    ivec3 g = ivec3(k % 3, (k / 3) % 3, k / 9) - 1;
    uint h = mix32(uint(c.x + g.x) * 73856093u ^ uint(c.y + g.y) * 19349663u ^ uint(c.z + g.z) * 83492791u);
    vec3 r = f - vec3(g) - 0.15 - 0.7 * vec3(h & 1023u, (h >> 10) & 1023u, (h >> 20) & 1023u) / 1023.0;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; out_ = r; id = float(h >> 8 & 255u) / 255.0; } else b = min(b, d);
  }
  return sqrt(b) - sqrt(a);
}
// Points of light scattered through space. They never get smaller than a pixel, only dimmer.
vec3 stars(vec3 p, float px) {
  ivec3 i = ivec3(floor(p));
  float chance = hash(i), size = max(0.09, px * 1.1);
  if (chance < 0.62) return vec3(0.0);
  vec3 at = 0.3 + 0.4 * vec3(hash(i + 17), hash(i + 31), hash(i + 47));
  float r = length(fract(p) - at) / size, b = (chance - 0.62) / 0.38, dim = 0.09 / size;
  float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + 2.0 * at.x) + 40.0 * at.y);
  return mix(vec3(0.65, 0.85, 1.0), vec3(1.0, 0.70, 0.50), step(0.5, at.z)) * exp(-r * r * 3.0) * (0.3 + b * b * 2.0) * dim * dim * twinkle;
}

void main() {
  vec3 from, ray; float t, end, closest = 1e3;
  if (!within(from, ray, t, end)) discard;
  if (uScouted) {
    ivec2 size = textureSize(uNear, 0);
    float near = texelFetch(uNear, clamp(ivec2((vAt * 0.5 + 0.5) * vec2(size)), ivec2(0), size - 1), 0).r;
    if (near <= 0.0) discard;
    t = max(t, near - 0.02);
  }
  bool hit = false;
  for (int i = 0; i < 72 && t < end; i++) {
    float gap = turtle(from + ray * t), px = t / uPx;
    closest = min(closest, gap / px);
    if (gap < px * 0.5) { hit = true; break; }
    t += gap * 0.8;
  }
  float cover = hit ? 1.0 : 1.0 - smoothstep(0.5, 1.6, closest);
  if (cover <= 0.0) discard;
  t = min(t, end);
  vec3 p = from + ray * t;
  vec2 e = vec2(0.012, -0.012);
  vec3 n = normalize(e.xyy * turtle(p + e.xyy) + e.yyx * turtle(p + e.yyx) + e.yxy * turtle(p + e.yxy) + e.xxx * turtle(p + e.xxx));

  float px = t / uPx, id, crack, pulse = 0.5 + 0.5 * sin(length(p.xy) * 1.9 - uTime * 0.9);
  bool plate = shell(p) < skin(p), rim = plate && p.z < -2.86;
  vec3 drift = vec3(uTime * 0.015, 0.0, 0.0), h3 = inHead(p), body, seams, bump = n;
  float cloud = gasp(p * 0.9 + drift + 3.0), grain = gasp(p * 5.0);
  // Cold colours on top and behind, hot ones underneath and towards the throat
  float warm = smoothstep(-0.25, 0.9, -n.z * 0.75 + 0.16 * (p.x - 1.5) + (cloud - 0.5) * 1.3);

  if (plate && !rim) {
    // Unroll the dome first, so plates on its steep sides keep their shape.
    vec3 v = (p - vec3(-0.15, 0.0, -2.9)) / vec3(3.45, 2.75, 1.9);
    float out_ = max(length(v.xy), 1e-3);
    vec2 r; crack = plates(vec2(-0.15, 0.0) + (p.xy + vec2(0.15, 0.0)) / out_ * atan(out_, max(v.z, 0.0)) * 0.6366, r, id);
    float far = length(r), a = atan(r.y, r.x), streak = noise(vec3(cos(a) * 9.0, sin(a) * 9.0, far * 0.7 + id * 5.0));
    streak = pow(smoothstep(0.38, 0.82, streak), 1.5) * smoothstep(0.10, 0.9, far);
    float hue = fract(id * 0.37 + cloud * 0.8);
    vec3 fire = hue < 0.33 ? vec3(0.10, 0.42, 1.00) : hue < 0.66 ? vec3(0.52, 0.16, 0.95) : vec3(0.95, 0.22, 0.62);
    body = mix(vec3(0.010, 0.014, 0.060), vec3(0.035, 0.050, 0.200), cloud) + fire * (0.04 + 0.95 * streak * cloud) + vec3(0.02, 0.20, 0.30) * grain * grain;
    seams = mix(vec3(0.35, 0.75, 1.0), vec3(0.95, 0.50, 1.0), smoothstep(0.35, 0.7, cloud));
    seams *= (1.0 - smoothstep(0.0, max(0.040, px), crack)) * (0.55 + 1.0 * pulse) + exp(-crack * 16.0) * (0.06 + 0.22 * pulse);
    bump = normalize(n + vec3(r.x, r.y * sign(p.y), 0.0) * 0.22);
  } else {
    vec3 r;
    float size = rim ? 1.5 : 3.1;
    crack = scales(p * size, r, id);
    float inside = smoothstep(0.04, 0.30, crack);
    vec3 cold = mix(vec3(0.02, 0.10, 0.34), vec3(0.20, 0.06, 0.40), smoothstep(0.3, 0.7, id * 0.5 + cloud * 0.5));
    vec3 hot = mix(vec3(0.62, 0.16, 0.05), vec3(0.50, 0.05, 0.24), id);
    body = mix(cold, hot, warm) * (0.35 + 0.9 * grain) * (0.30 + 0.70 * inside);
    seams = mix(vec3(0.25, 0.60, 1.0), vec3(1.0, 0.52, 0.22), warm);
    seams *= (1.0 - smoothstep(0.0, 0.13 + px * size, crack)) * (0.30 + 0.45 * pulse) * (0.45 + 0.9 * cloud);
    bump = normalize(n + r * 0.55);
  }

  vec3 key = normalize(vec3(-0.25, -0.35, 0.90)), fire = normalize(vec3(0.75, -0.45, -0.45)), lamp = normalize(-p);
  float near = 4.0 / (0.8 + dot(p, p)), facing = max(dot(n, -ray), 0.0), edge = pow(1.0 - facing, 3.0);
  vec3 lit = body * (vec3(0.70, 0.85, 1.15) * (pow(max(dot(bump, key), 0.0), 1.6) * 1.15 + 0.10) + vec3(1.7, 0.72, 0.36) * max(dot(bump, fire), 0.0) * 1.0
           + vec3(1.0, 0.9, 0.8) * max(dot(bump, lamp), 0.0) * near * 1.3);
  lit += vec3(0.65, 0.85, 1.0) * pow(max(dot(reflect(ray, bump), key), 0.0), 40.0) * 0.30;
  lit += vec3(1.0, 0.55, 0.28) * pow(max(dot(reflect(ray, bump), fire), 0.0), 18.0) * 0.30;
  lit += seams + stars(p * 4.2 + drift * 4.0, 4.2 * px) * 2.6 + stars(p * 2.0 + drift * 2.0 + 3.0, 2.0 * px) * 3.4;

  // An old, calm face
  if (h3.x > -0.6 && !plate) {
    vec3 at = vec3(h3.x, abs(h3.y), h3.z) - vec3(0.36, 0.515, 0.085);
    float eye = length(at * vec3(1.0, 0.8, 1.15)), shut = smoothstep(0.985, 0.995, sin(uTime * 0.7));
    float lid = (1.0 - smoothstep(0.19, 0.235, eye)) * (1.0 - shut), ball = (1.0 - smoothstep(0.150, 0.165, eye)) * (1.0 - shut);
    lit = mix(lit, vec3(0.012, 0.016, 0.045) + vec3(0.10, 0.20, 0.38) * (1.0 - smoothstep(0.0, 0.03, abs(eye - 0.20))), lid);
    lit = mix(lit, mix(vec3(0.42, 0.17, 0.04), vec3(0.004), (1.0 - smoothstep(0.095, 0.135, eye))), ball);
    lit += vec3(1.0, 0.95, 0.9) * ball * (1.0 - smoothstep(0.018, 0.040, length(at - vec3(0.035, 0.0, 0.055)))) * 2.0;
    lit *= 1.0 - 0.8 * shut * (1.0 - smoothstep(0.14, 0.17, eye)) * (1.0 - smoothstep(0.0, max(0.024, px), abs(at.z + 0.03 - at.x * at.x * 1.5)));
    float smile = -0.20 + 0.10 * (1.0 - smoothstep(0.0, 0.9, h3.x)) * 1.2 - 0.05 * h3.x;
    if (h3.x > 0.10) lit *= 1.0 - 0.8 * (1.0 - smoothstep(0.0, max(0.026, px), abs(h3.z - smile)));
  }
  lit += mix(vec3(0.16, 0.45, 1.0), vec3(1.0, 0.35, 0.40), warm) * edge * 0.50;
  o = vec4(lit * cover * uGain, cover * uGain);
}`;

// Star dust drifting round it: small sharp ones and a few big soft ones out of focus.
export function dust(count = 620) {
  const rnd = random(11), out = [];
  while (out.length < count * 8) {
    const x = rnd() * 26 - 13, y = rnd() * 26 - 13, z = rnd() * 14 - 9.5;
    if (Math.hypot(x / 6.5, y / 6.5, (z + 2.8) / 3.2) < 1) continue;   // not inside the turtle
    const big = rnd() < 0.10, c = rnd();
    out.push(x, y, z, big ? 0.35 + rnd() * 0.5 : 0.05 + rnd() * 0.12, big ? 0.05 + rnd() * 0.07 : 0.5 + rnd() ** 3 * 2.2,
      ...(c < 0.55 ? [0.55, 0.80, 1.0] : c < 0.8 ? [1.0, 0.55, 0.30] : [1.0, 0.45, 0.80]));
  }
  return new Float32Array(out);
}
