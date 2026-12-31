export const pointVert = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aData;
layout(location=2) in vec3 aCol;
uniform mat3 uRot;      // from the layer's own axes to the screen's
uniform vec3 uOff;      // the layer's origin as seen from the camera
uniform float uScale;   // layer units to view units
uniform vec2 uProj;
uniform float uLift;    // moves the middle of the picture up, to clear the text on tall screens
uniform float uPx;      // pixels per view unit at distance one
uniform float uDpr;
uniform int uKind;      // 0 stars, 1 dots, 2 clouds
uniform float uD;       // light-years in one view unit
uniform float uGain;
uniform vec4 uSize;     // dots: size, min px, max px. clouds: min px, max px. stars: faintest magnitude
uniform vec3 uColA, uColB;
uniform vec4 uRegion;   // a sphere to tint, in layer units
uniform vec3 uRegionCol;
uniform vec2 uHole;     // fade out nearer than this to the layer's origin
uniform float uSlab;    // show mostly a slice this thick, facing the camera, so the pattern isn't buried
out vec3 vCol;
flat out float vCore;

vec3 starColour(float bv) {
  bv = clamp(bv, -0.3, 1.9);
  return bv < 0.4 ? mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.98, 0.95), (bv + 0.3) / 0.7)
       : bv < 0.9 ? mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.85, 0.62), (bv - 0.4) / 0.5)
       : mix(vec3(1.0, 0.85, 0.62), vec3(1.0, 0.60, 0.34), bv - 0.9);
}
void main() {
  vec3 v = uRot * aPos * uScale + uOff;
  gl_Position = vec4(v.xy * uProj - vec2(0.0, uLift * v.z), 0.0, -v.z);
  float dist = max(length(v), 1e-9), px, light = uGain;
  vCore = 0.0;
  if (uKind == 0) {
    float m = aData.x / 100.0 + 5.0 * log(dist * uD / 32.616) / log(10.0);
    float b = pow(10.0, 0.4 * (uSize.x - m) * 0.62);
    px = (1.5 + 1.35 * log2(1.0 + b * 0.22)) * uDpr;
    px = min(px, 13.0 * uDpr);
    light *= min(b * 0.16, 2.2) * smoothstep(0.0, 0.02, dist);
    vCol = starColour(aData.y / 1000.0) * light;
    vCore = 1.0;
  } else if (uKind == 1) {
    float want = uSize.x * uPx / dist * (0.6 + aData.x);
    px = clamp(want, uSize.y * uDpr, uSize.z * uDpr);
    light *= (0.25 + aData.x * 1.1) * min(1.0, 0.3 + want / px) * smoothstep(0.02, 0.12, dist);
    if (uHole.y > 0.0) light *= smoothstep(uHole.x, uHole.y, length(aPos));
    if (uSlab > 0.0) { float z = (uRot * aPos).z / uSlab; light *= 0.035 + exp(-z * z); }
    vCol = mix(uColA, uColB, aData.y);
    if (uRegion.w > 0.0) vCol = mix(vCol, uRegionCol, 1.0 - smoothstep(uRegion.w * 0.75, uRegion.w * 1.1, distance(aPos, uRegion.xyz)));
    vCol *= light;
  } else {
    float want = aData.x * uScale * uPx / dist;
    px = clamp(want, uSize.x * uDpr, uSize.y * uDpr);
    float r = want / px;
    light *= aData.y * min(1.0, r * r) * (1.0 - smoothstep(1.5, 5.0, r));
    vCol = aCol * light;
  }
  // A point narrower than about three pixels blinks as it drifts from one to the next, so spread its light over a few.
  float wide = max(px, uKind == 0 ? 3.6 : 3.0);
  vCol *= px * px / (wide * wide);
  gl_PointSize = light < 0.0004 ? 0.0 : wide;
  if (light < 0.0004) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
}`;

export const pointFrag = `#version 300 es
precision highp float;
in vec3 vCol;
flat in float vCore;
uniform bool uDust;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  if (r > 1.0) discard;
  float edge = (1.0 - r) * (1.0 - r), a = mix(exp(-r * 2.2), exp(-r * 6.0) + 0.05, vCore) * edge;
  o = uDust ? vec4(0.0, 0.0, 0.0, vCol.r * a) : vec4(vCol * a, 0.0);
}`;

export const flatVert = `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
out vec2 vAt;
void main() { vAt = P[gl_VertexID]; gl_Position = vec4(vAt, 0.0, 1.0); }`;

export const NOISE = `
uint mix32(uint h) { h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
float hash(ivec3 p) { return float(mix32(uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ uint(p.z) * 83492791u) >> 8) / 16777215.0; }
float noise(vec3 p) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(hash(i), hash(i + ivec3(1,0,0)), f.x), mix(hash(i + ivec3(0,1,0)), hash(i + ivec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + ivec3(0,0,1)), hash(i + ivec3(1,0,1)), f.x), mix(hash(i + ivec3(0,1,1)), hash(i + ivec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

// Reading the pictures of the Earth, for the globe and for its clouds
const MAPS = `
const float PI = 3.1415927;
vec2 onMap(vec3 g) { return vec2(atan(g.y, g.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(g.z, -1.0, 1.0)) / PI); }
// Far off or at a slant, a pixel covers several of a piece's. The whole picture is smoother there.
float detail(vec2 grid, vec2 dx, vec2 dy) { vec2 size = grid * 1024.0; return (1.0 - smoothstep(1.8, 4.0, max(length(dx * size), length(dy * size)))); }
vec3 sharper(vec3 whole, highp sampler2DArray pieces, sampler2D table, vec2 grid, vec2 at, float much) {
  if (much <= 0.0) return whole;
  vec2 cell = vec2(fract(at.x), clamp(at.y, 0.0, 1.0)) * grid, which = min(floor(cell), grid - 1.0), kept = texelFetch(table, ivec2(which), 0).rg;
  if (kept.g <= 0.0) return whole;
  return mix(whole, textureLod(pieces, vec3(((cell - which) * 1022.0 + 1.0) / 1024.0, floor(kept.r * 255.0 + 0.5)), 0.0).rgb, kept.g * much);
}
// How much the clouds stand up here: not at all from afar, near the horizon, at night, and where the map pinches at the poles.
float standing(float tall, float face, float sun, float polar) {
  return smoothstep(1.5, 5.0, tall) * smoothstep(0.10, 0.35, face) * smoothstep(-0.15, 0.0, sun) * smoothstep(0.08, 0.25, polar);
}`;

// Spheres are drawn by asking, for each pixel, where the line of sight meets them.
export const bodyFrag = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uProj;
uniform float uLift;
uniform vec3 uCentre;     // from the camera, in view units
uniform float uRadius;
uniform float uPx;
uniform int uBody;        // 0 Earth, 1 Moon, 2 the edge of the observable universe, 3 the Milky Way across our sky
uniform vec3 uSun;
uniform mat3 uGround;     // from the screen's axes to ones fixed to the body
uniform float uGain;
uniform float uTurn;      // how far round the clouds have drifted, in turns
uniform sampler2D uMap, uClouds, uLights;
// The ground, clouds and lights up close, in pieces, and for each piece where it is kept and how much of it shows
uniform highp sampler2DArray uGroundIn, uCloudsIn, uLightsIn;
uniform sampler2D uGroundAt, uCloudsAt, uLightsAt;
uniform bool uClose;
uniform float uFloat;     // how high the clouds are, in Earth radii
uniform float uDeep;      // and how far their tops rise above their undersides
uniform sampler2D uPuffy; // the thick clouds, already drawn
out vec4 o;
${NOISE}
${MAPS}
float cloudAt(vec2 at, vec2 dx, vec2 dy, float much) {
  return smoothstep(0.10, 0.92, sharper(vec3(textureGrad(uClouds, at, dx, dy).r), uCloudsIn, uCloudsAt, vec2(8.0, 4.0), at, much).r);
}
void main() {
  vec3 d = normalize(vec3((vAt - vec2(0.0, uLift)) / uProj, -1.0));
  if (uBody == 3) {
    vec3 g = uGround * d;
    float l = atan(g.y, g.x), b = asin(clamp(g.z, -1.0, 1.0)), toward = 0.5 + 0.5 * cos(l);
    float rough = fbm(g * 5.0), fine = fbm(g * 17.0);
    float band = exp(-pow(abs(b) / (0.12 + 0.08 * toward), 1.4)) * (0.22 + 0.78 * toward * toward) * (0.55 + 0.9 * rough);
    float bulge = exp(-l * l / 0.13 - b * b / 0.035);
    float lane = smoothstep(0.40, 0.62, fbm(g * vec3(6.0, 6.0, 15.0) + 2.0) + 0.12 * (fine - 0.5)) * exp(-pow(abs(b - 0.015) / (0.07 + 0.05 * toward), 2.0));
    vec3 c = band * mix(vec3(0.34, 0.48, 0.90), vec3(1.0, 0.74, 0.50), toward * toward) + bulge * vec3(1.0, 0.74, 0.46) * 0.9;
    c *= (1.0 - 0.86 * lane) * (0.75 + 0.5 * fine);
    c *= c * 1.5;
    vec2 q = vec2(l + 1.387, b + 0.574); c += vec3(0.6, 0.68, 0.9) * 0.16 * exp(-dot(q, q) * 1000.0) * (0.5 + fine);
    q = vec2(l + 0.998, b + 0.773); c += vec3(0.6, 0.68, 0.9) * 0.12 * exp(-dot(q, q) * 2600.0) * (0.5 + fine);
    o = vec4(c * uGain, 0.0);
    return;
  }
  float along = dot(uCentre, d), miss = length(uCentre - along * d);
  float soft = max(along, 1e-6) / uPx;
  if (uBody == 2) {
    if (miss > uRadius) discard;
    float h = sqrt(max(uRadius * uRadius - miss * miss, 0.0));
    vec3 n = uGround * ((d * (along - h) - uCentre) / uRadius), f = uGround * ((d * (along + h) - uCentre) / uRadius);
    float rim = pow(miss / uRadius, 14.0) * smoothstep(0.0, 0.01, 1.0 - miss / uRadius);
    float g = mix(fbm(n * 9.0), fbm(f * 9.0), 0.4);
    vec3 c = mix(vec3(0.10, 0.20, 0.42), vec3(0.75, 0.42, 0.22), smoothstep(0.38, 0.62, g));
    o = vec4(c * (0.010 + 0.30 * rim) * uGain, 0.0);
    return;
  }
  float cover = clamp((uRadius - miss) / soft + 0.5, 0.0, 1.0), h = sqrt(max(uRadius * uRadius - miss * miss, 0.0));
  vec3 n = normalize(d * (along - h) - uCentre), g = uGround * n;
  // Where that is on the map. The step from one pixel to the next must not jump where the map's ends meet.
  vec2 at = onMap(g), dx = dFdx(at), dy = dFdy(at);
  dx.x -= round(dx.x); dy.x -= round(dy.x);
  // The clouds float a little higher, so they slide across the ground as you move. cAt is the one in front of this spot.
  float top = uRadius * (1.0 + uFloat);
  vec2 drift = vec2(uTurn, 0.0), cAt = onMap(uGround * normalize(d * (along - sqrt(max(top * top - miss * miss, 0.0))) - uCentre)) - drift, cx = dFdx(cAt), cy = dFdy(cAt);
  cx.x -= round(cx.x); cy.x -= round(cy.x);
  // Air glowing past the edge of the globe
  vec3 halo = vec3(0.0);
  if (uBody == 0 && along > 0.0) {
    float above = max(miss / uRadius - 1.0, 0.0), lit = smoothstep(-0.30, 0.6, dot(normalize(d * along - uCentre), uSun));
    halo = vec3(0.13, 0.32, 0.80) * exp(-above * 75.0) * (1.0 - smoothstep(0.02, 0.14, above)) * lit * 0.60;
  }
  if (cover <= 0.0) {
    if (uBody == 1 || along < 0.0) discard;
    o = vec4(halo * uGain, 0.0);
    return;
  }
  float sun = dot(n, uSun), face = max(dot(n, -d), 0.0);
  vec3 c = textureGrad(uMap, at, dx, dy).rgb;
  float much = uClose ? detail(vec2(16.0, 8.0), dx, dy) : 0.0;
  c = sharper(c, uGroundIn, uGroundAt, vec2(16.0, 8.0), at, much);
  if (uBody == 1) {
    c *= 1.5 * (max(sun, 0.0) * 1.3 + 0.006);
  } else {
    float near = uClose ? detail(vec2(8.0, 4.0), cx, cy) : 0.0;
    // Which way the Sun is from here, as a step across the map: clouds drop their shadows the other way.
    float round_ = max(length(g.xy), 0.05);
    vec3 s = uGround * uSun, east = vec3(-g.y, g.x, 0.0) / round_, north = cross(g, east);
    vec2 aside = vec2(dot(s, east) / (6.2831853 * round_), -dot(s, north) / 3.1415927) ;
    float cloud = cloudAt(cAt, cx, cy, near), shade = cloudAt(at - drift + aside * uFloat / max(sun, 0.25), dx, dy, near);
    // Up close, the side of a cloud that faces the Sun is brighter.
    float body = uDeep > 0.0 ? standing(uRadius * uDeep / soft, face, sun, length(g.xy)) : 0.0;
    float lump = near > 0.0 && body < 1.0 ? (cloud - cloudAt(cAt + aside * 0.0015, cx, cy, near)) * near : 0.0;
    float sea = smoothstep(1.2, 2.2, c.b / (c.r + 0.002)), day = smoothstep(-0.10, 0.20, sun);
    vec3 look = reflect(d, n);
    float glint = max(dot(look, uSun), 0.0);
    // Sunlight reddens where it comes in low.
    vec3 light = mix(vec3(1.0, 0.74, 0.54), vec3(1.0, 0.98, 0.95), smoothstep(0.0, 0.22, sun)) * ((sun + sqrt(sun * sun + 0.006)) * 0.85 + 0.002);
    c = (c * 1.25 + sea * vec3(0.001, 0.006, 0.014)) * light * (1.0 - 0.55 * shade);
    c += sea * vec3(1.0, 0.90, 0.74) * (pow(glint, 60.0) * 0.12 + pow(glint, 12.0) * 0.05) * (1.0 - shade * 0.8) * day;
    vec3 flat_ = vec3(0.88, 0.92, 0.97) * light * (1.0 + 0.5 * lump);
    // Thin cloud lies flat, and the thick of it stands on top.
    c = mix(c, flat_, cloud * mix(0.93, 0.72, body));
    if (body > 0.0) {
      vec4 puff = textureLod(uPuffy, vAt * 0.5 + 0.5, 0.0);
      c = c * (1.0 - puff.a) + puff.rgb * light;
      cloud = max(cloud, puff.a);
    }
    float towns = day < 1.0 ? sharper(vec3(textureGrad(uLights, at, dx, dy).r), uLightsIn, uLightsAt, vec2(16.0, 8.0), at, much).r : 0.0;
    c += vec3(1.0, 0.66, 0.32) * towns * towns * (1.0 - day) * (1.0 - cloud * 0.8) * 1.6;
    // Air, thicker towards the edge
    float air = pow(1.0 - face, 3.6), noon = smoothstep(-0.12, 0.55, sun);
    c = mix(c, vec3(0.16, 0.34, 0.74) * noon, clamp(0.035 + 0.62 * air, 0.0, 1.0) * noon);
    c += vec3(0.80, 0.30, 0.10) * air * (1.0 - smoothstep(0.0, 0.22, abs(sun + 0.02))) * 0.09;
  }
  o = vec4((c * cover + halo * (1.0 - cover)) * uGain, cover);
}`;

// The thick clouds, drawn small and laid over the globe. They are soft, so nobody can tell, and it costs a fraction.
export const cloudFrag = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uProj;
uniform float uLift, uRadius, uPx, uTurn, uFloat, uDeep;
uniform vec3 uCentre, uSun;
uniform mat3 uGround;
uniform sampler2D uClouds, uCloudsAt;
uniform highp sampler2DArray uCloudsIn;
uniform lowp sampler3D uPuffs;
uniform bool uClose;
uniform int uSteps;       // how many times to look for cloud on the way down through them
out vec4 o;
${MAPS}
// Clouds with a body. The photograph says where they are and, by its brightness, how tall. A block of rounded lumps
// (puffs.js) gives them billows: big ones, and smaller ones on those where a pixel is fine enough to show them.
float puffs(vec3 p, float level) { return 0.62 * textureLod(uPuffs, p * 10.0, level).r + 0.38 * textureLod(uPuffs, p * 27.0 + 0.37, level + 1.43).r; }
float cloudIn(vec2 at, float level, float much) {
  return smoothstep(0.22, 0.95, sharper(vec3(textureLod(uClouds, at, level).r), uCloudsIn, uCloudsAt, vec2(8.0, 4.0), at, much).r);
}
// Follows the line of sight down through the clouds. Gives their colour, before sunlight, and how much they hide.
vec4 puffy(vec3 d, float along, float miss, float soft, float much, float deep) {
  float low = uRadius * (1.0 + uFloat * 0.5), top = low + uRadius * deep, tall = top - low;
  float t0 = along - sqrt(top * top - miss * miss), t1 = along - sqrt(low * low - miss * miss);
  vec3 a = uGround * (d * t0 - uCentre) / uRadius, b = uGround * (d * t1 - uCentre) / uRadius, g = normalize(a + b), s = uGround * uSun;
  vec2 from = onMap(normalize(a)) - vec2(uTurn, 0.0), to = onMap(normalize(b)) - vec2(uTurn, 0.0);
  to.x -= round(to.x - from.x);
  float level = max(log2(soft / uRadius / 6.2831853 * float(textureSize(uClouds, 0).x)), 0.0);
  // Broad banks of cloud stand taller in the middle. Where there are none at all, stop here: most of the sky costs next to nothing.
  float bank = textureLod(uClouds, mix(from, to, 0.5), 4.0).r;
  if (max(bank, max(textureLod(uClouds, from, 4.0).r, textureLod(uClouds, to, 4.0).r)) < 0.03) return vec4(0.0);
  bank = 0.45 + 0.55 * smoothstep(0.1, 0.7, bank);
  float turn = uTurn * 6.2831853, c = cos(turn), z = sin(turn);
  mat3 back = mat3(c, -z, 0.0, z, c, 0.0, 0.0, 0.0, 1.0);   // the billows go round with the clouds
  a = back * a; b = back * b;
  float round_ = max(length(g.xy), 0.05), up = max(dot(g, s), 0.0), fine = max(log2(soft / uRadius * 10.0 * float(textureSize(uPuffs, 0).x)), 0.0);
  float grain = 0.35 + 0.3 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));   // hides the steps
  float clear = 1.0, seen = 0.0, high = 0.0, far = 0.0, thick = 0.0, stride = (t1 - t0) / tall / float(uSteps);
  for (int i = 0; i < uSteps; i++) {
    float f = (float(i) + grain) / float(uSteps), h = 1.0 - f;
    float m = cloudIn(mix(from, to, f), level, much), body = m * bank;
    if (body <= h * 0.95) continue;   // above even the tallest billow here
    float hide = 1.0 - exp(-smoothstep(0.0, 0.35, body * (0.1 + puffs(mix(a, b, f), fine)) - h) * stride * 10.0);
    seen += clear * hide; far += clear * hide * f; thick += clear * hide * m;
    clear *= 1.0 - hide;
    if (clear < 0.03) break;
  }
  if (seen < 0.004) return vec4(0.0);
  far /= seen; thick /= seen; high = 1.0 - far;
  // Then from there towards the Sun: whatever stands in the way casts its shade here.
  vec3 east = vec3(-g.y, g.x, 0.0) / round_, north = cross(g, east), here = mix(a, b, far), sunny = back * s;
  vec2 aside = vec2(dot(s, east) / (6.2831853 * round_), -dot(s, north) / 3.1415927), spot = mix(from, to, far);
  float block = 0.0, puff = puffs(here, fine);
  for (int i = 0; i < 3; i++) {
    float reach = float(i * i) * 0.8 + 0.3;
    block += max(cloudIn(spot + aside * reach * deep, level, much) * bank * (0.1 + puffs(here + sunny * reach * deep, fine)) - high - reach * up * 0.6, 0.0);
  }
  float lean = puff - puffs(here + sunny * 0.004, fine);   // which way this side of a billow faces
  float lit = exp(-block * 2.4) * clamp(-0.05 + 1.15 * puff + 1.6 * lean, 0.0, 1.0);
  return vec4(mix(vec3(0.27, 0.33, 0.45), vec3(0.98, 0.98, 0.99), lit), seen * smoothstep(0.0, 0.25, thick));
}
void main() {
  vec3 d = normalize(vec3((vAt - vec2(0.0, uLift)) / uProj, -1.0));
  float along = dot(uCentre, d), miss = length(uCentre - along * d), soft = max(along, 1e-6) / uPx;
  if (along < 0.0 || miss > uRadius) discard;
  vec3 n = normalize(d * (along - sqrt(uRadius * uRadius - miss * miss)) - uCentre);
  float face = max(dot(n, -d), 0.0), body = standing(uRadius * uDeep / soft * 2.0, face, dot(n, uSun), length((uGround * n).xy));
  if (body < 0.001) discard;
  // Sharp pieces show wherever they would on the full picture, not only where these bigger pixels need them.
  float much = uClose ? (1.0 - smoothstep(3.6, 8.0, soft / uRadius / face / 6.2831853 * 8.0 * 1024.0)) : 0.0;
  vec4 c = puffy(d, along, miss, soft, much, uDeep * body);
  o = vec4(c.rgb, 1.0) * c.a * body;
}`;

// The aurora: thin glowing curtains in a ring around each magnetic pole, on the night side. Drawn small, then added on top.
export const auroraFrag = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uProj;
uniform float uLift, uRadius, uPx, uGain, uTime;
uniform vec3 uCentre, uSun;
uniform mat3 uGround;
out vec4 o;
${NOISE}
const float LOW = 1.016, HIGH = 1.062;   // about 100 to 400 kilometres up, like the real one
float hump(float x) { return exp(-x * x); }
const vec3 POLE = vec3(0.0481, -0.1543, 0.9869);   // the magnetic pole, in the north of Canada
void main() {
  vec3 d = normalize(vec3((vAt - vec2(0.0, uLift)) / uProj, -1.0));
  float along = dot(uCentre, d), miss = length(uCentre - along * d) / uRadius;
  if (along < 0.0 || miss > HIGH) discard;
  float reach = sqrt(HIGH * HIGH - miss * miss);
  // From where the line of sight comes in, down to the bottom of the curtains, or past the edge of the globe and out again
  float t0 = along / uRadius - reach, t1 = along / uRadius + (miss < LOW ? -sqrt(LOW * LOW - miss * miss) : reach);
  // What hangs behind the globe comes into view over a couple of pixels, so its edge is smooth.
  float behind = smoothstep(1.0, 1.0 + 2.5 * along / uPx / uRadius, miss);
  if (behind > 0.0) t1 = along / uRadius + reach;
  vec3 a = uGround * (d * t0 - uCentre / uRadius), b = uGround * (d * t1 - uCentre / uRadius), m = (a + b) * 0.5, sun = uGround * uSun;
  float most = max(abs(dot(normalize(m), POLE)), max(abs(dot(normalize(a), POLE)), abs(dot(normalize(b), POLE))));
  if (most < 0.80 || min(dot(a, sun), min(dot(b, sun), dot(m, sun))) > 0.05) discard;   // most of the globe has none
  // Looking along the edge of the globe goes through far more of it than looking down, and takes more steps.
  float steps = clamp((t1 - t0) / 0.014, 12.0, 48.0), stride = (t1 - t0) / steps, fine = (1.0 - smoothstep(0.005, 0.011, stride));
  vec3 sum = vec3(0.0);
  for (float i = 0.0; i < steps; i++) {
    float part = min(steps - i, 1.0), f = (i + 0.5 * part) / steps;   // the last step may be a short one
    vec3 p = mix(a, b, f);
    float r = length(p), h = (r - LOW) / (HIGH - LOW);
    vec3 g = p / r;
    float side = dot(g, POLE), off = acos(min(abs(side), 1.0)), dark = (1.0 - smoothstep(-0.22, 0.02, dot(g, sun)));
    if (off < 0.16 || off > 0.62 || h < 0.0 || dark <= 0.0) continue;
    vec3 round_ = normalize(g - POLE * side) + side;   // where around the ring this is
    // The ring sags towards midnight, and folds drift along it.
    float from = off - 0.36 - 0.05 * dark - 0.13 * (noise(round_ * 2.6 + vec3(0.0, 0.0, uTime * 0.030)) - 0.5);
    if (from < -0.13 || from > 0.17) continue;
    from -= 0.065 * (noise(round_ * 9.0 - vec3(uTime * 0.06, 0.0, 0.0)) - 0.5);
    // Bright stretches stand taller than faint ones, and there are gaps between.
    float patchy = smoothstep(0.28, 0.74, noise(round_ * 5.0 + vec3(uTime * 0.045, 5.0, 0.0))), up = h / (0.55 + 0.45 * patchy);
    vec3 green = vec3(0.10, 0.95, 0.42) * exp(-up * 7.0) * smoothstep(0.0, 0.06, h);
    vec3 red = vec3(0.60, 0.015, 0.045) * smoothstep(0.10, 0.45, up) * (1.0 - smoothstep(0.45, 1.0, up)) * (1.0 - smoothstep(0.8, 1.0, h));
    vec3 c = (green * 0.09 + red * 0.03) * hump((from - 0.02) / 0.05) * smoothstep(0.16, 0.30, off);
    // Two curtains, one inside the other. The fine rays are only worth working out where one hangs.
    float wide = max(0.0065, stride * 0.9), room = wide * 2.6 + 0.006;
    if (abs(from) < room || abs(from - 0.055) < room) {
      from -= 0.012 * (noise(round_ * 34.0 + vec3(uTime * 0.12)) - 0.5);
      float w = from / wide, w2 = (from - 0.055) / wide, sheet = (hump(w) + 0.5 * hump(w2)) * 0.010 / wide;
      float rays = 0.25 + 1.5 * noise(round_ * 55.0 + vec3(0.0, uTime * 0.35, 0.0)) * mix(0.5, noise(round_ * 150.0 - vec3(uTime * 0.5, 0.0, 0.0)), fine);
      c += (green + red * 0.08) * sheet * rays * 1.3;
    }
    sum += c * (0.06 + 0.94 * patchy) * dark * part * (behind > 0.0 && f > 0.5 ? behind : 1.0);
  }
  o = vec4(sum * stride * 26.0 * uGain, 0.0);
}`;

export const lineVert = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in float aAge;
uniform mat3 uRot; uniform vec3 uOff; uniform float uScale; uniform vec2 uProj; uniform float uLift;
out float vAge; out vec3 vAt;
void main() { vec3 v = uRot * aPos * uScale + uOff; vAge = aAge; vAt = v; gl_Position = vec4(v.xy * uProj - vec2(0.0, uLift * v.z), 0.0, -v.z); }`;
export const lineFrag = `#version 300 es
precision highp float;
in float vAge; in vec3 vAt; uniform vec4 uCol, uBall; out vec4 o;
void main() {
  // The part behind the Earth doesn't show.
  vec3 d = normalize(vAt); float t = dot(uBall.xyz, d);
  if (uBall.w > 0.0 && t > 0.0 && length(vAt) > t && length(uBall.xyz - d * t) < uBall.w) discard;
  float a = uCol.a * mix(0.22, 1.0, vAge * vAge); o = vec4(uCol.rgb * a, a); }`;

export const addFrag = `#version 300 es
precision highp float;
in vec2 vAt; uniform sampler2D uImage; out vec4 o;
void main() { o = vec4(texture(uImage, vAt * 0.5 + 0.5).rgb, 0.0); }`;

export const postFrag = `#version 300 es
precision highp float;
in vec2 vAt; uniform sampler2D uImage; uniform float uGain; out vec4 o;
void main() {
  vec3 c = texture(uImage, vAt * 0.5 + 0.5).rgb;
  c = pow(1.0 - exp(-c * 1.25), vec3(0.4545));
  vec3 ground = vec3(0.020, 0.025, 0.040) * (1.0 - 0.45 * dot(vAt, vAt) * 0.5);
  c = ground + c * (1.0 - ground);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  o = vec4(c * uGain + (n - 0.5) / 255.0, 1.0);
}`;
