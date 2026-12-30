import { NOISE } from './shaders.js';

// What the universe is riding on. Measured in universes: the edge of ours is a ball of radius one
// at the origin, and the turtle swims towards +x underneath it.
export const turtleFrag = `#version 300 es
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

float egg(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.0) / max(length(p / (r * r)), 1e-4); }
float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// A flat paddle from a to b, ra wide at one end and rb at the other
float paddle(vec3 p, vec3 a, vec3 b, float ra, float rb, float flat_) {
  p.z = (p.z - mix(a.z, b.z, clamp(dot(p.xy - a.xy, b.xy - a.xy) / dot(b.xy - a.xy, b.xy - a.xy), 0.0, 1.0))) * flat_;
  vec2 pa = p.xy - a.xy, ba = b.xy - a.xy;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return (length(vec3(pa - ba * h, p.z)) - mix(ra, rb, h)) / flat_;
}
float shell(vec3 p) {
  float dome = egg(p - vec3(-0.1, 0.0, -2.75), vec3(3.35, 2.65, 1.85));
  float rim = egg(p - vec3(-0.1, 0.0, -2.95), vec3(3.65, 2.95, 0.34));
  return blend(max(dome, -2.95 - p.z), rim, 0.35);
}
float skin(vec3 p) {
  float beat = uTime * 0.55, side = abs(p.y);
  vec3 q = vec3(p.x, side, p.z);
  float d = egg(p - vec3(-0.1, 0.0, -3.05), vec3(3.2, 2.5, 0.75));
  float nod = 0.10 * sin(beat + 0.6);
  d = blend(d, paddle(p, vec3(2.6, 0.0, -2.9), vec3(4.2, 0.0, -2.55 + nod), 0.75, 0.52, 1.1), 0.5);
  d = blend(d, egg(p - vec3(4.65, 0.0, -2.45 + nod), vec3(0.98, 0.68, 0.62)), 0.35);
  // Front flippers row; the back ones steer.
  float up = 0.75 * sin(beat), tip = 1.5 * sin(beat - 0.7);
  float arm = paddle(q, vec3(2.0, 1.7, -2.95), vec3(2.9, 3.5, -2.95 + up * 0.5), 0.72, 0.68, 2.6);
  arm = blend(arm, paddle(q, vec3(2.9, 3.5, -2.95 + up * 0.5), vec3(1.0, 5.4, -2.95 + tip * 0.75), 0.68, 0.16, 3.2), 0.3);
  d = blend(d, arm, 0.35);
  d = blend(d, paddle(q, vec3(-2.5, 1.4, -3.0), vec3(-4.0, 2.5, -3.05 + 0.25 * sin(beat * 0.5)), 0.6, 0.34, 2.8), 0.3);
  return blend(d, paddle(p, vec3(-3.2, 0.0, -3.0), vec3(-4.4, 0.0, -3.1), 0.34, 0.05, 1.4), 0.3);
}
float turtle(vec3 p) { return min(shell(p), skin(p)); }

// How far into a cell of a honeycomb: 0 on the lines, about 0.5 in the middle
float comb(vec2 p, out vec2 cell) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  bool near = dot(h.xy, h.xy) < dot(h.zw, h.zw);
  vec2 g = near ? h.xy : h.zw;
  cell = near ? c.xy : c.zw + 0.5;
  g = abs(g);
  return 0.5 - max(dot(g, s * 0.5), g.x);
}

// Three layers of noise are enough at this size.
float gasp(vec3 p) { return (0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.1 + 3.3)) * 1.107; }
// Points of light scattered through space. They never get smaller than a pixel, only dimmer.
vec3 stars(vec3 p, float px) {
  ivec3 i = ivec3(floor(p));
  float chance = hash(i), size = max(0.10, px * 1.1);
  if (chance < 0.60) return vec3(0.0);
  vec3 at = 0.3 + 0.4 * vec3(hash(i + 17), hash(i + 31), hash(i + 47));
  float r = length(fract(p) - at) / size, b = (chance - 0.60) / 0.40;
  float dim = 0.10 / size, twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + 2.0 * at.x) + 40.0 * at.y);
  return mix(vec3(0.65, 0.80, 1.0), vec3(1.0, 0.82, 0.60), step(0.5, at.z)) * exp(-r * r * 3.0) * (0.25 + b * b * 1.6) * dim * dim * twinkle;
}

void main() {
  vec3 d = normalize(vec3((vAt - vec2(0.0, uLift)) / uProj, -1.0));
  vec3 from = uGround * -uCentre / uRadius, ray = uGround * d, middle = from - vec3(0.2, 0.0, -2.9);
  float b = dot(middle, ray), c2 = dot(middle, middle) - 40.0, h = b * b - c2;
  if (h < 0.0) discard;
  h = sqrt(h);
  // It lies flat, so only the slice of space it fills needs searching.
  vec2 slice = (vec2(-0.8, -4.7) - from.z) / (abs(ray.z) < 1e-4 ? 1e-4 : ray.z);
  float t = max(max(-b - h, 0.01), min(slice.x, slice.y)), end = min(-b + h, max(slice.x, slice.y)), closest = 1e3, d0 = 1.0;
  bool hit = false;
  if (t >= end) discard;
  for (int i = 0; i < 64 && t < end; i++) {
    d0 = turtle(from + ray * t);
    float px = t / uPx;
    closest = min(closest, d0 / px);
    if (d0 < px * 0.5) { hit = true; break; }
    t += d0 * 0.8;
  }
  float cover = hit ? 1.0 : 1.0 - smoothstep(0.5, 1.6, closest);
  if (cover <= 0.0) discard;
  if (!hit) t = min(t, end);
  vec3 p = from + ray * t;
  vec2 e = vec2(0.012, -0.012);
  vec3 n = normalize(e.xyy * turtle(p + e.xyy) + e.yyx * turtle(p + e.yyx) + e.yxy * turtle(p + e.yxy) + e.xxx * turtle(p + e.xxx));

  float px = t / uPx, facing = max(dot(n, -ray), 0.0), edge = pow(1.0 - facing, 3.4);
  vec3 lamp = -p, key = normalize(vec3(0.45, 0.35, 0.82));
  float away = length(lamp), glow = max(dot(n, lamp / away) * 0.7 + 0.3, 0.0) * 4.0 / (0.6 + away * away);
  float shine = pow(max(dot(reflect(ray, n), key), 0.0), 60.0), soft = max(dot(n, key), 0.0);
  vec3 drift = vec3(uTime * 0.020, 0.0, uTime * 0.008), lit;
  bool plate = shell(p) < skin(p);
  vec2 cell = vec2(0.0);
  float in_ = plate ? comb(p.xy * 0.62 + vec2(0.25, 0.0), cell) : 0.0;
  // The clouds are the slow part, so both materials share one set.
  vec3 deep = plate ? p + refract(ray, n, 0.7) * 0.55 + cell.xyx * 3.7 : p * 0.8 + drift;
  float gas = gasp(deep * 1.4 + 1.5 * noise(deep * 1.3 + drift)), wisps = gasp(deep * 4.0 - drift);

  if (plate) {
    // Each plate is a window onto a nebula of its own, a little way below the surface.
    float pick = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5);
    vec3 hot = pick < 0.34 ? vec3(0.10, 0.62, 0.66) : pick < 0.67 ? vec3(0.95, 0.42, 0.20) : vec3(0.85, 0.22, 0.42);
    vec3 cold = pick < 0.5 ? vec3(0.05, 0.12, 0.42) : vec3(0.03, 0.20, 0.38);
    vec3 cloud = mix(cold, hot, smoothstep(0.42, 0.72, gas)) * pow(smoothstep(0.22, 0.85, gas), 1.6) * (0.55 + 1.1 * wisps);
    bool rim = p.z < -2.78;
    if (rim) { cloud = vec3(0.03, 0.09, 0.20) * (0.5 + wisps); in_ = 0.4; }
    lit = vec3(0.006, 0.010, 0.026) + cloud * (0.75 + 0.5 * glow) * (0.35 + 0.65 * facing);
    lit += stars(deep * 5.0, 5.0 * px) * 4.0 + stars(deep * 2.4 + 5.0, 2.4 * px) * 4.0;
    // Light runs outward along the seams from where the universe sits.
    float wave = 0.5 + 0.5 * sin(length(p.xy) * 2.2 - uTime * 0.9), seam = smoothstep(max(0.05, px), 0.0, in_), haze = exp(-in_ * 13.0);
    lit += vec3(0.45, 0.80, 1.0) * (seam * (0.35 + 0.9 * wave) + haze * (0.05 + 0.20 * wave));
    lit += vec3(0.8, 0.9, 1.0) * shine * 0.5;
  } else {
    // Skin like a clear night, with faint clouds of light in it.
    vec3 cloud = mix(vec3(0.03, 0.10, 0.34), vec3(0.08, 0.50, 0.56), smoothstep(0.45, 0.70, gas)) * smoothstep(0.32, 0.78, gas);
    cloud += vec3(0.62, 0.18, 0.34) * smoothstep(0.50, 0.75, noise(deep * 1.6 + 9.0)) * wisps * 0.9;
    lit = vec3(0.007, 0.012, 0.034) + cloud * (0.30 + 0.75 * wisps) * (0.6 + 0.4 * soft);
    lit += stars(p * 5.0 + drift * 6.0, 5.0 * px) * 4.5 + stars(p * 2.4 + drift * 3.0 + 3.0, 2.4 * px) * 4.5;
    lit += vec3(1.0, 0.82, 0.60) * glow * 0.06 + vec3(0.7, 0.85, 1.0) * shine * 0.12;
    // Eyes like two close stars, which shut now and then
    float nod = 0.10 * sin(uTime * 0.55 + 0.6), open = 1.0 - smoothstep(0.985, 0.995, sin(uTime * 0.9));
    float eye = length(vec3(p.x, abs(p.y), p.z) - vec3(5.05, 0.52, -2.28 + nod));
    lit = mix(lit, vec3(0.002, 0.004, 0.012), smoothstep(0.24, 0.17, eye));
    lit += vec3(1.0, 0.86, 0.62) * open * (smoothstep(0.17, 0.09, eye) * 1.5 + exp(-eye * 7.0) * 0.5);
    // A mouth that is fairly pleased with things
    float smile = -2.66 + nod + 0.12 * (abs(p.y) + max(5.3 - p.x, 0.0));
    if (p.x > 4.85) lit += vec3(0.45, 0.80, 1.0) * smoothstep(max(0.022, px), 0.0, abs(p.z - smile)) * 0.45;
  }
  // Lit from behind, so the outline glows against the dark
  lit += vec3(0.16, 0.42, 0.85) * edge * 0.6;
  o = vec4(lit * cover * uGain, cover * uGain);
}`;
