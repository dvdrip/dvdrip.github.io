import { TABLE } from './scratches.js';

// Material numbers, shared with scene.js.
export const M = {
  TABLE: 0, WOOD: 1, BRASS: 2, BONE: 3, TILE: 4, FLESH: 5, RING: 6, EYE: 7, LID: 8, WATCHER: 9, PLATE: 10, VOID: 11,
};

export const depthVert = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uLightVP, uModel;
void main(){ gl_Position = uLightVP * uModel * vec4(aPos, 1.); }`;

export const depthFrag = `#version 300 es
precision mediump float;
void main(){}`;

export const vert = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
uniform mat4 uVP, uModel, uLightVP;
out vec3 vL, vN, vW;
out vec4 vS;
void main(){
  vec4 w = uModel * vec4(aPos, 1.);
  vL = aPos; vN = aNor; vW = w.xyz; vS = uLightVP * w;
  gl_Position = uVP * w;
}`;

export const frag = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vL, vN, vW;
in vec4 vS;
out vec4 outColor;
uniform mat4 uModel;
uniform vec3 uEye, uLight, uForward;
uniform float uPower, uTime, uRim;
uniform int uMat;
uniform vec4 uP;
uniform float uSeed, uHot, uGlow;
uniform vec2 uGaze;
uniform float uLid, uPupil;
uniform sampler2DShadow uShadow;
uniform sampler2D uScratch;

// Random numbers from integer math, so cells that share a corner always agree on its value.
// The multipliers are the fractions of the golden ratio, root 3 and root 5, scaled to 32 bits.
float corner(ivec2 v){
  uint h = uint(v.x) * 2654435769u + uint(v.y) * 3144134277u;
  h = (h ^ (h >> 15)) * 1013904243u;
  h = (h ^ (h >> 13)) * 2654435769u;
  return float((h ^ (h >> 16)) & 16777215u) / 16777216.;
}
float hash(vec2 p){ return corner(floatBitsToInt(p + .5)); }
float noise(vec2 p){
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(corner(i), corner(i + ivec2(1,0)), f.x), mix(corner(i + ivec2(0,1)), corner(i + ivec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float a = .5, s = 0.;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; }
  return s;
}
float seg(vec2 p, vec2 a, vec2 b){
  vec2 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-4), 0., 1.));
}
// One made-up letter in a cell from -1 to 1.
float glyph(vec2 q, float s){
  float d = 9.;
  vec2 last = floor(vec2(hash(vec2(s, 1.7)), hash(vec2(s, 9.1))) * 3.) - 1.;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    vec2 next = floor(vec2(hash(vec2(s + k, 3.3)), hash(vec2(s + k, 7.9))) * 3.) - 1.;
    d = min(d, seg(q, last * .72, next * .72));
    last = next;
  }
  return smoothstep(.2, .1, d);
}
vec2 flatUV(vec3 p, vec3 n){
  n = abs(n);
  return n.z > n.x && n.z > n.y ? p.xy : n.x > n.y ? p.zy : p.xz;
}
float crackX(float y){
  return .045 * (abs(fract(y * 4.3) - .5) * 4. - 1.) + .02 * (abs(fract(y * 11.) - .5) * 4. - 1.);
}
float crack(vec2 p){
  if (p.y < .04) return 0.;
  float w = .017 + .012 * noise(vec2(p.y * 30., 4.));
  return smoothstep(w + .006, w - .004, abs(p.x - crackX(p.y)));
}

struct Surf { vec3 color; float rough, metal, height; vec3 emit; };

Surf wood(vec2 uv, float s, vec3 dark, vec3 light){
  Surf o;
  float g = fbm(vec2(uv.x * 1.6 + s * 3.1, uv.y * 13. + s * 7.7 + 1.5 * noise(uv * 2. + s)));
  float fine = noise(vec2(uv.x * 9. + s, uv.y * 120.));
  o.color = mix(dark, light, smoothstep(.25, .8, g)) * (.75 + .35 * fine);
  o.rough = .34 + .25 * g;
  o.metal = 0.;
  o.height = g * .010 + fine * .0022;
  o.emit = vec3(0);
  return o;
}
Surf brass(vec2 uv, float s){
  Surf o;
  float t = fbm(uv * 7. + s * 5.), f = fbm(uv * 38. + s);
  float dirt = smoothstep(.42, .72, t);
  o.color = mix(vec3(.78,.53,.22), vec3(.16,.13,.075), dirt);
  o.rough = mix(.27, .7, dirt) + .12 * f;
  o.metal = mix(1., .55, dirt);
  o.height = f * .006 + t * .004;
  o.emit = vec3(0);
  return o;
}
void inlay(inout Surf o, vec2 uv, float mask){
  Surf b = brass(uv, uSeed + 2.);
  o.color = mix(o.color, b.color * 1.1, mask);
  o.rough = mix(o.rough, b.rough, mask);
  o.metal = mix(o.metal, b.metal, mask);
  o.height -= mask * .005;
}

// The eye on the sliding tiles, over the whole face from -1 to 1.
Surf tileEye(vec2 p, vec2 local){
  float open = max(uLid, .02);
  float almond = 1. - pow(abs(p.x) / .93, 2.2);
  float edge = open * .56 * almond - abs(p.y - .06 * almond * (1. - open));
  Surf o = wood(local, uSeed, vec3(.045,.012,.008), vec3(.17,.05,.026));
  float a = atan(p.y, p.x), r = length(p * vec2(1., 1.25));
  float lash = smoothstep(.035, .012, abs(fract(a * 28. / 6.28318) - .5) / 4.5 * r) * step(.02, -edge) * smoothstep(.62, .7, r + .06 * sin(a * 14.));
  inlay(o, local, max(lash, smoothstep(.026, .014, abs(edge + .02))));
  if (edge > 0.) {
    vec2 q = p - uGaze * vec2(.34, .14);
    float d = length(q), ang = atan(q.y, q.x);
    float vein = smoothstep(.62, .8, fbm(vec2(ang * 5., d * 3. + 3.))) * smoothstep(.3, .9, d);
    o.color = mix(vec3(.74,.65,.48), vec3(.42,.06,.03), vein * .8);
    float iris = smoothstep(.41, .395, d);
    vec3 ic = mix(vec3(.30,.17,.03), vec3(.08,.11,.05), fbm(vec2(ang * 7., d * 5.)));
    ic *= .55 + .9 * noise(vec2(ang * 26., 2.));
    o.color = mix(o.color, ic * smoothstep(.43, .3, d), iris);
    o.color = mix(o.color, vec3(.002), smoothstep(uPupil + .015, uPupil - .015, d));
    o.color *= smoothstep(-.02, .16, edge);
    o.rough = .16; o.metal = 0.;
    o.height = .012 * smoothstep(0., .1, edge);
  }
  return o;
}

Surf surface(vec3 p, vec3 n){
  vec2 uv = flatUV(p, n);
  Surf o;
  if (uMat == ${M.TABLE}) {
    vec2 w = vW.xz + (p.xz - vL.xz);
    float plank = floor(w.y / .82 + .5), gap = min(fract(w.y / .82 + .5), 1. - fract(w.y / .82 + .5)) * .82;
    o = wood(w * .8, plank + 40., vec3(.020,.013,.009), vec3(.080,.050,.031));
    o.rough = .62 + .2 * noise(w * 3.);
    vec2 t = w / ${TABLE.toFixed(1)} + .5;
    float cut = 0.;
    if (t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1.) cut = texture(uScratch, t).r;
    o.color = mix(o.color, vec3(.34,.23,.13) * (.6 + .6 * noise(w * 60.)), cut * .85);
    o.height -= cut * .012;
    float g = smoothstep(.014, .002, gap);
    o.color *= 1. - .92 * g; o.height -= g * .02;
    // An old stain, spreading from under the box.
    float stain = smoothstep(.12, -.1, length(max(abs(w - vec2(.25,-.1)) - .8, 0.)) - .55 + .7 * (fbm(w * 1.7 + 3.) - .5));
    o.color = mix(o.color, vec3(.022,.004,.003), stain * .8 * (1. - cut * .7));
    o.rough = mix(o.rough, .2, stain);
  } else if (uMat == ${M.WOOD}) {
    bool tall = uP.x > .5;
    vec2 g = tall ? uv.yx : uv;
    o = wood(g, uSeed, vec3(.026,.007,.005), vec3(.125,.031,.017));
    if (uP.y == 1.) {
      float cell = .15, k = floor(g.x / cell), side = floor(dot(abs(n), vec3(3., 5., 7.)) + .5);
      vec2 q = vec2((fract(g.x / cell) - .5) * cell, g.y) / .052;
      if (abs(g.x) < .6 && abs(q.x) < 1.2 && abs(q.y) < 1.2) inlay(o, uv, glyph(tall ? q.yx : q, k + side * 13. + uSeed * 29.));
      inlay(o, uv, smoothstep(.005, .002, abs(abs(g.y) - .082)) * step(abs(g.x), .64));
    } else if (uP.y == 2.) {
      float m = min(p.y + .77, (-p.y - abs(p.x)) * .7071);
      inlay(o, uv, smoothstep(.007, .003, abs(m - .075)));
      vec2 q = vec2(abs(p.x) - .3, p.y + .6) / .05;
      if (n.z > .7 && max(abs(q.x), abs(q.y)) < 1.2) inlay(o, uv, glyph(q, uSeed * 7. + step(0., p.x)));
    } else if (uP.y == 3. && n.z > .7) {
      float c = crack(p.xy) * step(.6, length(p.xy));
      o.color = mix(o.color, mix(vec3(.6,.5,.34), vec3(.9,.25,.05), uGlow), c);
      o.height -= c * .008;
      o.emit = vec3(1.6,.26,.03) * c * uGlow;
      float r = length(p.xy);
      inlay(o, uv, smoothstep(.007, .003, abs(r - .752)));
    }
  } else if (uMat == ${M.BRASS}) {
    o = brass(uv, uSeed);
    if (uP.x > 0. && n.z > .7) {
      vec2 q = p.xy / uP.x;
      float cut = max(glyph(q * 1.7, uSeed * 31. + 5.), smoothstep(.05, .02, abs(length(q) - .8)));
      o.color *= 1. - .82 * cut; o.rough += .3 * cut; o.height -= cut * .01;
    }
  } else if (uMat == ${M.RING}) {
    o = brass(p.xy, uSeed);
    float r = length(p.xy), mid = (uP.x + uP.y) * .5, half_ = (uP.y - uP.x) * .5;
    if (n.z > .7) {
      float a = atan(p.x, p.y) / 6.28318 * uP.z, k = floor(a);
      float w = mid * 6.28318 / uP.z;
      vec2 q = vec2((fract(a) - .5) * w, r - mid) / min(half_ * .62, w * .5);
      float cut = abs(p.x) < .1 && p.y > 0. ? 0. : (max(abs(q.x), abs(q.y)) < 1.2 ? glyph(q, k * 3. + uSeed * 17.) : 0.);
      cut = max(cut, smoothstep(.006, .003, abs(abs(r - mid) - half_ + .024)));
      o.color *= 1. - .85 * cut; o.rough += .3 * cut; o.height -= cut * .009;
      float c = crack(p.xy);
      o.color = mix(o.color, mix(vec3(.72,.62,.44), vec3(.9,.25,.05), uGlow), c);
      o.metal *= 1. - c; o.rough = mix(o.rough, .5, c); o.height -= c * .006;
      o.emit = vec3(1.6,.26,.03) * c * uGlow;
    }
  } else if (uMat == ${M.PLATE}) {
    o = brass(p.xy, uSeed);
    if (n.z > .7) {
      vec2 q = p.xy / .36;
      float cut = glyph(q * 1.75 , uSeed * 53. + 3.);
      float rim = smoothstep(.03, .012, abs(max(abs(q.x), abs(q.y)) - .84));
      cut = max(cut, rim);
      o.color *= 1. - .85 * cut; o.rough += .3 * cut; o.height -= cut * .012;
      o.emit = vec3(2.6,.52,.07) * cut * uGlow;
    }
  } else if (uMat == ${M.BONE}) {
    float s = fbm(vec2(p.x * 22. + uSeed * 9., p.z * 4.) + p.y * 9.), t = fbm(p.xz * 40. + uSeed);
    float root = smoothstep(.26, -.08, p.z);
    o.color = mix(vec3(.70,.60,.42), vec3(.33,.20,.09), smoothstep(.4, .8, s) * .7 + root * .55);
    o.color = mix(o.color, vec3(.16,.03,.02), smoothstep(.05, -.12, p.z));
    o.rough = .3 + .3 * s; o.metal = 0.; o.height = s * .006 + t * .002; o.emit = vec3(0);
  } else if (uMat == ${M.TILE}) {
    o = tileEye((p.xy + uP.xy) / .77, p.xy + uP.xy);
  } else if (uMat == ${M.FLESH}) {
    float f = fbm(uv * 9. + uSeed), g = fbm(uv * 30.);
    o.color = mix(vec3(.035,.004,.006), vec3(.17,.026,.026), smoothstep(.25, .75, f)) * uP.x;
    o.rough = .22 + .2 * g; o.metal = 0.; o.height = f * .06 + g * .008; o.emit = vec3(0);
  } else if (uMat == ${M.EYE}) {
    float d = acos(clamp(p.z, -1., 1.)), ang = atan(p.y, p.x);
    float vein = smoothstep(.55, .74, fbm(vec2(ang * 6. + 2. * noise(vec2(d * 9., ang * 2.)), d * 2.6))) * smoothstep(.55, 1.3, d);
    o.color = mix(vec3(.72,.64,.50), vec3(.45,.03,.02), vein);
    float fib = noise(vec2(ang * 30., d * 4.)) * .6 + .4 * noise(vec2(ang * 70., d * 9.));
    vec3 ic = mix(vec3(.10,.06,.012), vec3(.62,.36,.06), fib) * smoothstep(.58, .44, d);
    o.color = mix(o.color, ic, smoothstep(.57, .54, d));
    o.color = mix(o.color, vec3(.001), smoothstep(uPupil + .02, uPupil - .02, d));
    o.rough = .09; o.metal = 0.; o.height = 0.; o.emit = vec3(0);
  } else if (uMat == ${M.LID}) {
    float f = fbm(p.xy * 6. + 4.), g = fbm(p.xy * vec2(9., 34.));
    float open = uLid * .8 * sqrt(max(0., 1. - pow(abs(p.x) / .97, 2.4)));
    if (p.z > 0. && abs(p.y) < open) discard;
    float lip = smoothstep(.16, 0., abs(p.y) - open) * step(0., p.z);
    o.color = mix(vec3(.13,.05,.04), vec3(.27,.13,.095), f);
    o.color = mix(o.color, vec3(.2,.022,.02), lip);
    o.rough = mix(.45, .18, lip); o.metal = 0.; o.height = g * .05 + f * .03; o.emit = vec3(0);
  } else if (uMat == ${M.WATCHER}) {
    o.color = vec3(0); o.rough = 1.; o.metal = 0.; o.height = 0.;
    o.emit = vec3(.85,.62,.2) * uGlow;
  } else {
    o.color = vec3(.002); o.rough = 1.; o.metal = 0.; o.height = 0.; o.emit = vec3(0);
  }
  return o;
}

vec3 shade(vec3 n, vec3 v, vec3 l, Surf s){
  vec3 h = normalize(l + v);
  float nl = max(dot(n, l), 0.), nv = max(dot(n, v), .02), nh = max(dot(n, h), 0.), vh = max(dot(v, h), 0.);
  float a = s.rough * s.rough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (3.14159 * d * d), k = a * .5 + .02;
  float G = 1. / (4. * (nl * (1. - k) + k) * (nv * (1. - k) + k));
  vec3 f0 = mix(vec3(.045), s.color, s.metal);
  vec3 F = f0 + (1. - f0) * pow(1. - vh, 5.);
  return ((1. - F) * (1. - s.metal) * s.color / 3.14159 + D * G * F) * nl;
}

float shadow(float nl){
  vec3 q = vS.xyz / vS.w * .5 + .5;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. || q.z > 1.) return 1.;
  q.z -= mix(.0022, .0005, nl);
  float s = 0., turn = hash(gl_FragCoord.xy) * 6.28318;
  mat2 r = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  for (int i = 0; i < 12; i++) {
    float k = float(i), rad = sqrt((k + .5) / 12.) * .0052;
    s += texture(uShadow, vec3(q.xy + r * vec2(cos(k * 2.4), sin(k * 2.4)) * rad, q.z));
  }
  return s / 12.;
}

float occlusion(vec3 n){
  if (uMat == ${M.WATCHER}) return 1.;
  if (uMat == ${M.TABLE}) return 1. - .85 * exp(-3.2 * length(max(abs(vW.xz) - 1., 0.)));
  vec3 a = abs(vW);
  float big = max(a.x, max(a.y, a.z)), mid = big == a.x ? max(a.y, a.z) : big == a.y ? max(a.x, a.z) : max(a.x, a.y);
  float wall = mix(1., smoothstep(-.02, .3, .78 - mid), clamp((1. - big) * 3.4, 0., .75));
  float inside = uMat == ${M.EYE} || uMat == ${M.LID} ? mix(.25, 1., smoothstep(.2, 1.1, vW.y)) : smoothstep(.5, .72, big);
  return wall * inside * (.55 + .45 * smoothstep(-1., .1, vW.y + n.y));
}

void main(){
  vec3 N = normalize(vN);
  vec3 T = normalize(abs(N.z) > .7 ? cross(vec3(0,1,0), N) : cross(vec3(0,0,1), N)), B = cross(N, T);
  Surf s = surface(vL, N);
  const float e = .0022;
  float hx = surface(vL + T * e, N).height, hy = surface(vL + B * e, N).height;
  vec3 nl_ = normalize(N - (T * (hx - s.height) + B * (hy - s.height)) / e * .62 * smoothstep(.02, .004, fwidth(vL.x) + fwidth(vL.y) + fwidth(vL.z)));
  vec3 n = normalize(mat3(uModel) * nl_);
  vec3 v = normalize(uEye - vW);
  if (dot(n, v) < 0. && uMat != ${M.TABLE}) n = normalize(n - 1.02 * dot(n, v) * v);
  s.rough = clamp(s.rough, .06, 1.);

  vec3 L = uLight - vW;
  float d2 = dot(L, L);
  vec3 l = L / sqrt(d2);
  float ao = occlusion(n);
  // The inside of the box swallows light.
  float swallow = 1.;
  if ((uMat == ${M.WOOD} || uMat == ${M.FLESH}) && max(abs(vW.x), abs(vW.z)) < .71 && vW.y < .8) swallow = .03 + .22 * smoothstep(-.1, .85, vW.y);
  vec3 candle = vec3(1., .57, .25) * uPower / d2;
  vec3 col = shade(n, v, l, s) * candle * shadow(max(dot(n, l), 0.)) * mix(ao, 1., .55);

  // A little cold light from behind the box keeps its outline readable.
  vec3 back = normalize(uForward * .8 + vec3(0., .45, 0.));
  float rim = uMat == ${M.TABLE} ? .1 : mix(1., .12, max(n.y, 0.));
  col += shade(n, v, back, s) * vec3(.30,.36,.42) * uRim * ao * rim;

  // Rough stand-in for a dark room reflected in the brass.
  vec3 ref = reflect(-v, n);
  float env = smoothstep(.2, 1., dot(ref, l)) * .5 + .06 * smoothstep(-.3, .9, ref.y);
  vec3 f0 = mix(vec3(.04), s.color, s.metal);
  col += f0 * env * candle * .12 * ao * (1. - s.rough * .7);
  col += s.color * vec3(.012,.010,.011) * uPower * .16 * ao;

  col *= 1. + uHot * .55;
  col += uHot * s.color * vec3(.05,.03,.015);
  col = col * swallow + s.emit;
  if (uMat == ${M.TABLE}) col *= exp(-.085 * pow(max(length(vW.xz) - 1.8, 0.), 2.));

  col *= 1.25;
  col = col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14);
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  col += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .022;
  outColor = vec4(col, 1.);
}`;
