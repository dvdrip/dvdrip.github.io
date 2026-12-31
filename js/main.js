import * as sky from './sky.js';
import * as sound from './sound.js';
import { Renderer } from './renderer.js';
import { look, over, sunny, nearer, stand, glide, smooth, clamp, mix, LAST, CLOSEST, TURTLE, EDGE } from './camera.js';
import { wanted, shelf, drifted, underClouds, SIDE, SETS } from './ground.js';
import { pace } from './pace.js';
import { TELESCOPES, tracker, whereabouts, farOff, KM } from './telescopes.js';
import { PROBES } from './finds.js';
import { galaxy, web, random } from './shapes.js';
import { STOPS, TURTLE_STOP, LANDMARKS, scaleBar } from './places.js';
import { HERE, AT_STOPS, AT_TURTLE, AWAY, reply, pusher } from './quips.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), still = matchMedia('(prefers-reduced-motion: reduce)');
const AU = sky.AU, GOLD = [1.0, 0.80, 0.50], BLUE = [0.42, 0.56, 1.0], AMBER = [1.0, 0.58, 0.20];
const PITCHES = [0.35, 0.32, 0.42, 0.72, 0.35, 0.62, 0.2], pitchAt = i => PITCHES[i] ?? -0.02;
const FACING = -0.55;
const stopAt = i => STOPS[i] ?? TURTLE_STOP;
let first = 0;   // how far out you may go; changes once you have met the turtle
const LOOKS = {   // width of the dot in pixels, colour
  Mercury: [5, [0.75, 0.70, 0.64]], Venus: [7, [1.0, 0.90, 0.68]], Earth: [7, [0.45, 0.68, 1.0]], Mars: [6, [1.0, 0.48, 0.28]],
  Jupiter: [12, [1.0, 0.82, 0.62]], Saturn: [11, [1.0, 0.86, 0.58]], Uranus: [9, [0.62, 0.92, 0.96]], Neptune: [9, [0.42, 0.56, 1.0]],
};

const sharpness = pace();
let gl, mesh, maps, named, nearby, orbits, moonPath, orbitHour;
let s = 0, target = 0, yaw = 1.0, pitch = PITCHES[0];
let trip = null, chosen = null, guided = true, held = false, playing = false, fade = 0, dip = 0;
let last = 0, clock = 0, drift = 0, lastTouch = performance.now(), wander = 0, running = true;
let scopes, asked = false, following = null, path = null, told = 0, traced = 0;
let found = null, pieces = {}, looked = 0, speed = 0, swing = [0, 0], fling = [0, 0], moved = 0;
let bodies = {}, view, stopShown = -1, placed = null, roaming = false;

// ---- Loading

async function load() {
  gl = new Renderer(canvas);
  gl.hatch();
  const get = async (f, kind) => { const r = await fetch(`data/${f}`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r[kind](); };
  const [stars, galaxies, quasars, names, near, orbiting] = await Promise.all([
    get('stars.bin', 'arrayBuffer'), get('galaxies.bin', 'arrayBuffer'), get('quasars.bin', 'arrayBuffer'),
    get('named.json', 'json'), get('nearby.json', 'json'),
    get('telescopes.json', 'json').catch(e => { console.warn('No telescopes', e); return { orbits: [], tables: {} }; })]);
  scopes = tracker(orbiting);
  const coming = pictures(get);
  named = names;
  const g = galaxy(), rnd = random(3);
  // The rest of the neighbourhood. Andromeda, Triangulum and the two clouds are drawn on their own.
  const own = ['MESSIER031', 'MESSIER033'], list = near.filter(n => !own.includes(n[0]));
  nearby = Object.fromEntries(near.map(n => [n[0], n]));
  const soft = list.flatMap(([, x, y, z, size, mag, type]) => {
    const old = type <= 0, bright = clamp((-mag - 6) / 14, 0.12, 1);
    return [x, y, z, Math.max(3500, size * 1.5), 0.5 + bright * 0.6, ...(old ? [1.0, 0.80, 0.58] : [0.68, 0.79, 1.0])];
  });
  // The two clouds up close, as loose handfuls of stars.
  const loose = ['LMC', 'SMC'].flatMap((n, k) => {
    const [, x, y, z, size] = nearby[n], out = [];
    for (let i = 0; i < 1500 - k * 700; i++) {
      const p = [0, 1, 2].map(() => (rnd() + rnd() + rnd() - 1.5) * size * 0.32);
      out.push(x + p[0], y + p[1], z + p[2] * 0.6, i % 9 ? 60 : 5000, i % 9 ? 0.3 : 0.018, ...(i % 31 ? [0.74, 0.83, 1.0] : [1.0, 0.4, 0.5]));
    }
    return out;
  });
  mesh = {
    stars: gl.starMesh(new Uint8Array([...sunAsStar(), ...new Uint8Array(stars)])),
    galaxies: gl.dotMesh(galaxies), quasars: gl.dotMesh(quasars), web: gl.dotMesh(web()),
    haze: gl.cloudMesh(g.haze), dust: gl.cloudMesh(g.dust), glitter: gl.cloudMesh(g.stars),
    nearby: gl.cloudMesh(new Float32Array(soft)), clouds: gl.cloudMesh(new Float32Array(loose)),
  };
  for (const l of LANDMARKS) {
    if (l.star) l.at = named[l.star];
    if (l.near) l.at = nearby[l.near].slice(1, 4);
    if (l.at?.some(v => !Number.isFinite(v)) || (!l.at && !l.body)) throw new Error(`No position for ${l.name}`);
  }
  await Promise.race([coming, new Promise(r => setTimeout(r, 1500))]);
}
// The pictures of Earth and the Moon. On a slow connection the map opens without them, with a plain
// blue Earth and grey Moon until they arrive.
async function pictures(get) {
  const plain = (...rgb) => gl.picture(new ImageData(new Uint8ClampedArray([...rgb, 255]), 1, 1));
  maps = { Earth: [plain(22, 48, 92), gl.none, gl.none], Moon: [plain(120, 116, 112)] };
  const small = Math.min(screen.width, screen.height) < 600 || gl.gl.getParameter(gl.gl.MAX_TEXTURE_SIZE) < 4096;
  if (small) gl.steps = 8;
  await Promise.all([['Earth', 0, small ? 'earth-small.jpg' : 'earth.jpg'], ['Earth', 1, 'clouds.jpg', true], ['Earth', 2, 'lights.jpg', true], ['Moon', 0, 'moon.jpg']].map(async ([body, i, file, grey]) => {
    try { maps[body][i] = gl.picture(await createImageBitmap(await get(file, 'blob'), { colorSpaceConversion: 'none' }), grey); }
    catch (e) { console.warn('Left out a picture', e); }
  }));
}
// Close to the ground, fetch sharp pieces of it, and of the clouds and city lights. Without them the whole pictures still show, only softer.
function sharpen(dt) {
  // How many of a piece's pixels one on the screen covers. Any more than this and none of the detail would show.
  const covers = (view.D / sky.EARTH_RADIUS - 1) / gl.px * SIDE * SETS.ground.across / (2 * Math.PI);
  if (view.near > 0 && covers < 3.5 && !navigator.connection?.saveData && clock - looked > 0.2) {
    looked = clock;
    const phone = Math.min(screen.width, screen.height) < 600 ? 1 : 0;
    const across = [0, 1, 2].map(c => sky.times(bodies.ground.Earth, view.rows[c]));   // the screen's axes, seen from the ground
    const eye = { centre: view.seen(bodies.Earth), radius: sky.EARTH_RADIUS / view.D, sun: view.turn(bodies.Earth.map(v => -v / Math.hypot(...bodies.Earth))),
      wide: innerWidth / innerHeight / view.f, high: 1 / view.f, lift: view.lift };
    let made = false;   // setting memory aside takes a moment, so only for one kind at a time
    for (const [name, set] of Object.entries(SETS)) {
      const list = wanted({ ...eye, set, toGround: n => {
        const at = [0, 1, 2].map(k => across[0][k] * n[0] + across[1][k] * n[1] + across[2][k] * n[2]);
        return name === 'clouds' ? underClouds(at, drifted(drift)) : at;
      } });
      if (!pieces[name]) {
        if (!list.length || made) continue;
        made = true;
        gl.shelve(name, set.slots[phone], SIDE, set);
        pieces[name] = shelf(set.slots[phone], async key => {
          const r = await fetch(`data/${name}/${Math.floor(key / set.across)}-${key % set.across}.jpg`, { signal: AbortSignal.timeout?.(60000) });
          if (!r.ok) throw new Error(r.status);
          return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
        }, (slot, image) => gl.putPiece(name, slot, image));
      }
      pieces[name].want(list, clock);
    }
  }
  let room = true;   // for one new piece a frame, of any kind
  for (const [name, p] of Object.entries(pieces)) {
    const now = room && p.due;
    if (p.step(dt, clock, now)) gl.listPieces(name, p.held);
    if (now) room = false;
  }
}
// Graphics drivers do a lot of work the first time each thing is drawn, so draw every stop once
// while the loading screen is still up. Otherwise each would freeze the first journey for a moment.
async function rehearse() {
  for (let i = 0; i < 60 && gl.hatched() === 'wait'; i++) await new Promise(r => setTimeout(r, 25));
  const now = new Date();
  placeBodies(now);
  fade = 1;
  for (const i of [CLOSEST, LAST, 5.6, 5, 4, 3, 2, 1, ...(gl.hatched() === 'yes' ? [TURTLE] : []), 0]) {
    s = i;
    aim();
    draw(now);
  }
  fade = 0;
}
function aim() {
  view = look({ s, yaw, pitch, aspect: innerWidth / innerHeight }, bodies.Earth);
  view.lift = innerWidth <= 720 && innerHeight > innerWidth ? 0.24 : 0;
}
function sunAsStar() {
  const b = new DataView(new ArrayBuffer(16));
  b.setInt16(12, 483, true); b.setInt16(14, 650, true);
  return new Uint8Array(b.buffer);
}

// ---- Where the planets are

const toGal = v => sky.times(sky.ECL_TO_GAL, v).map(x => x * AU);
function placeBodies(now) {
  const earth = sky.planet('Earth', now), moon = sky.moon(now);
  bodies = { earthAU: earth, Sun: [0, 0, 0] };
  for (const n of sky.PLANETS) bodies[n] = toGal(sky.planet(n, now));
  const m = toGal(moon);
  bodies.moonAway = m;
  bodies.Moon = bodies.Earth.map((v, i) => v + m[i]);
  bodies.ground = { Earth: sky.galToGround(now), Moon: sky.galToMoon(m) };
  for (const t of TELESCOPES) { const at = scopes.at(t, now); bodies[t.id] = at && bodies.Earth.map((v, i) => v + at[i] * KM); }
  for (const { id } of PROBES) bodies[id] = scopes.probe(id, now)?.map(v => v * AU);
  const hour = Math.floor(now / 3600000);
  if (hour === orbitHour) return;
  orbitHour = hour;
  for (const o of [...Object.values(orbits ?? {}), moonPath]) if (o) gl.gl.deleteVertexArray(o.vao);
  // Each path is brightest just behind the planet and fades towards where it is going.
  orbits = Object.fromEntries(sky.PLANETS.map(n => {
    const path = sky.orbit(n, now, 360), p = sky.planet(n, now);
    let k = 0, best = 9e9;
    path.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < best) { best = d; k = i; } });
    const loop = [p, ...Array.from({ length: 357 }, (_, i) => path[(k + 2 + i) % 360]), p];
    return [n, gl.lineMesh(new Float32Array(loop.flatMap((q, i) => [...sky.times(sky.ECL_TO_GAL, q), i / (loop.length - 1)])))];
  }));
  const month = Array.from({ length: 241 }, (_, i) => new Date(+now - (1 - i / 240) * 27.32 * 86400000));
  moonPath = gl.lineMesh(new Float32Array(month.flatMap((d, i) => [...sky.times(sky.ECL_TO_GAL, sky.moon(d)), i / 240])));
}

// ---- Drawing

const TILTED = {   // pointing of the two big spirals: tilt and turn on the sky, in radians
  MESSIER031: { size: 1.45, tilt: 1.34, turn: 0.66, gain: 1.0 },
  MESSIER033: { size: 0.55, tilt: 0.95, turn: 0.40, gain: 0.9 },
};
const chain = (v, axes) => axes.flatMap(a => v.turn(a));   // the axes as seen on screen, column by column

function draw(now) {
  const { log, D } = view, on = (a, b, c, d) => smooth(a, b, log) * (c === undefined ? 1 : 1 - smooth(c, d, log));
  const rot = view.rot, origin = view.seen([0, 0, 0]);
  gl.begin(view);

  // What it all rides on
  const beneath = smooth(0.12, 0.6, -s), alone = 1 - 0.9 * smooth(0, 1, -s), share = mix(1, 0.25, beneath);
  if (beneath > 0) {
    const there = gl.hatched();
    if (there === 'yes') gl.turtle({ centre: origin, radius: EDGE / D, ground: view.rows.flat(), gain: beneath, time: drift });
    else if (there === 'no' && first === TURTLE) { first = 0; travel(0); }
  }

  // The far universe
  let k = on(9.4, 10.6);
  if (k > 0) {
    const rim = () => gl.sphere(2, { centre: origin, radius: EDGE / D, ground: view.rows.flat(), gain: k * (1 + beneath * 2) });
    beneath > 0.5 ? rim() : gl.soft(rim);   // too faint and wide to need every pixel, until it shrinks to a ball
    gl.dots(mesh.web, { rot, off: origin, scale: 4.55e10 / D, gain: k * 0.7 * alone / share }, { share, slab: 0.07, size: 0.0042, min: 1.1, max: 5, a: [0.30, 0.46, 1.0], b: [0.60, 0.52, 0.95], hole: [0.03, 0.10] });
  }
  k = on(9.4, 9.9, 10.2, 11.0);
  if (k > 0) gl.dots(mesh.web, { rot, off: origin, scale: 6e9 / D, gain: k * 0.35 }, { slab: 0.12, size: 0.0042, min: 1.1, max: 5, a: [0.30, 0.46, 1.0], b: [0.60, 0.52, 0.95], hole: [0.10, 0.19] });
  k = on(8.6, 9.8);
  if (k > 0) gl.dots(mesh.quasars, { rot, off: origin, scale: 4.7e10 / D, gain: k * 0.30 * alone }, { size: 0.0030, min: 1.2, max: 6, a: [1.0, 0.86, 0.62], b: [1.0, 0.50, 0.26] });

  // Mapped galaxies
  k = on(5.8, 7.1);
  if (k > 0) {
    const tint = on(8.0, 8.7, 9.7, 10.3), u = 1.05e9;
    gl.dots(mesh.galaxies, { rot, off: origin, scale: u / D, gain: k * mix(0.42, 0.05, on(9.0, 9.9)) * mix(1, 0.01, on(9.9, 11)) },
      { size: 0.0030, min: 1.2, max: 6, a: [0.42, 0.56, 1.0], b: [0.72, 0.76, 0.98], region: [...sky.polar(322, -4, 190e6 / u), 255e6 / u * (tint > 0.02 ? 1 : 0)], regionCol: [mix(0.6, 2.4, tint), mix(0.68, 1.35, tint), mix(1.0, 0.42, tint)] });
  }
  k = on(5.2, 6.2, 7.9, 8.6);
  if (k > 0) {
    gl.clouds(mesh.nearby, { rot, off: origin, scale: 1 / D, gain: k }, 5, 60);
    for (const [name, t] of Object.entries(TILTED)) {
      const at = nearby[name].slice(1, 4), place = { rot: chain(view, sky.facing(t, at)), off: view.seen(at), scale: t.size / D, gain: k * t.gain * 3.5 };
      gl.clouds(mesh.haze, place, 1, 40);
      gl.clouds(mesh.glitter, { ...place, gain: place.gain * 0.5 }, 1, 6, 0.3);
    }
  }
  k = on(3.8, 4.8, 6.6, 7.2);
  if (k > 0) gl.clouds(mesh.clouds, { rot, off: origin, scale: 1 / D, gain: k }, 1, 40);

  // The Milky Way, from outside and then from within
  const inside = 1 - smooth(3.6, 4.6, log);
  if (inside > 0) gl.soft(() => gl.sphere(3, { centre: [0, 0, -1], radius: 1, ground: view.rows.flat(), gain: inside * 0.10 }));
  k = (1 - smooth(7.4, 8.3, log)) * (1 - inside);
  if (k > 0) {
    const off = view.seen([sky.TO_CENTRE, 0, 0]);
    const place = gain => ({ rot, off, scale: 1 / D, gain: gain * k });
    gl.soft(() => {
      gl.clouds(mesh.haze, place(1.5), 1, 170);
      if (log < 6.4) gl.clouds(mesh.dust, { ...place(1), dust: true }, 1, 150);
    });
    gl.clouds(mesh.glitter, place(0.9), 1.1, 7);
  }

  // Stars. From far off only the nearest few would show, so the view is brightened on the way in.
  k = 1 - smooth(2.4, 3.5, log);
  if (k > 0) gl.stars(mesh.stars, { rot, off: origin, scale: 1 / D, gain: k * mix(0.75, 1, smooth(-3, 1, log)) }, D, mix(7.1, 10.4, smooth(-1.5, 1.2, log)));

  // The Solar System
  if (log < -0.4) {
    const near = 1 - smooth(-2.0, -0.6, log), sun = view.seen(bodies.Sun);
    const wide = Math.max(2 * sky.SUN_RADIUS / D / Math.hypot(...sun) * gl.px / gl.dpr, 9);
    gl.light(sun, Math.min(wide * 6, 400), [1.0, 0.72, 0.40], near * 0.55);
    gl.light(sun, Math.min(wide * 1.7, 300), [1.0, 0.93, 0.80], near * 2.2, true);
    const small = 1 - smooth(-6.4, -5.2, log);
    for (const n of sky.PLANETS) {
      const [size, colour] = LOOKS[n];
      const hide = n === 'Earth' ? 1 - earthShown() : 1;
      if (hide > 0) gl.light(view.seen(bodies[n]), mix(size, size * 0.5, small), colour, near * 1.5 * hide);
    }
  }
  const ball = earthShown();
  if (ball > 0) {
    const pair = [['Earth', sky.EARTH_RADIUS, 0], ['Moon', sky.MOON_RADIUS, 1]].map(([n, r, kind]) => ({ n, kind, radius: r / D, centre: view.seen(bodies[n]) }));
    const sunward = view.turn(bodies.Earth.map(v => -v / Math.hypot(...bodies.Earth)));
    // Screen to galaxy to ground, column by column
    const ground = n => [0, 1, 2].flatMap(c => sky.times(bodies.ground[n], view.rows[c]));
    pair.sort((a, b) => a.centre[2] - b.centre[2]);
    for (const p of pair) {
      const px = p.radius / Math.hypot(...p.centre) * gl.px / gl.dpr;
      if (p.kind === 1 && px < 2.5) gl.light(p.centre, 5, [0.82, 0.80, 0.76], ball * 0.8);
      else {
        const place = { centre: p.centre, radius: p.radius, sun: sunward, ground: ground(p.n), maps: maps[p.n], close: p.kind === 0 && view.near > 0, gain: ball, turn: drifted(drift) };
        gl.sphere(p.kind, place);
        if (p.kind === 0) gl.aurora(place, drift);
      }
    }
  }
  const globe = [...view.seen(bodies.Earth), sky.EARTH_RADIUS / D];
  for (const l of FINDS) {
    const near = l.quiet || l.id === 'centre' ? 0 : smooth(l.show[0] - 0.08, l.show[0], s) * (1 - smooth(l.show[1], l.show[1] + 0.08, s));
    const picked = l === chosen && kept(l), at = (picked || near > 0) && placeOf(l), p = at && view.seen(at);
    if (!p || p[2] > -1e-4 || (l.scope && hidden(p, globe))) continue;
    if (picked) gl.light(p, 13, GLOW[l.kind], 1.6, l.kind !== 'star');
    else gl.light(p, 6, GLOW[l.kind], near);
  }
  gl.finish(fade * (1 - dip));

  if (log < -1) {
    const near = (1 - smooth(-2.2, -1.2, log)) * smooth(-6.3, -4.2, log) * fade;
    if (near > 0) for (const n of sky.PLANETS) gl.line(orbits[n], { rot, off: origin, scale: AU / D }, [...LOOKS[n][1].map(c => c * 0.8), 0.42 * near]);
    const month = smooth(-8.3, -7.4, log) * (1 - smooth(-5.8, -4.8, log)) * fade;
    if (chosen?.kind === 'probe' && path) gl.line(path, { rot, off: origin, scale: AU / D }, [0.66, 0.78, 0.95, 0.6 * fade * (1 - smooth(-1.6, -1.1, log))]);
    if (chosen?.scope && path) gl.line(path, { rot, off: view.seen(bodies.Earth), scale: 1e6 * KM / D, ball: globe }, [0.66, 0.78, 0.95, 0.6 * smooth(5.2, 5.5, s) * fade]);
    if (month > 0) gl.line(moonPath, { rot, off: view.seen(bodies.Earth), scale: AU / D, ball: globe }, [0.72, 0.72, 0.70, 0.5 * month]);
  }
}
// Things the finder can go to. Those that move are looked up, the rest stay put.
const FINDS = LANDMARKS.filter(l => l.kind), GLOW = { scope: [0.80, 0.90, 1.0], probe: [0.80, 0.90, 1.0], hole: [0.86, 0.80, 1.0], star: [1.0, 0.48, 0.32] };
const placeOf = l => l.body ? bodies[l.body] : l.at;
const kept = l => !!l.keep && s >= l.keep[0] && s <= l.keep[1];
// Whether the Earth is in the way
function hidden(p, [x, y, z, r]) {
  const far = Math.hypot(...p), t = (p[0] * x + p[1] * y + p[2] * z) / far;
  return far > t && t > 0 && Math.hypot(x - p[0] / far * t, y - p[1] / far * t, z - p[2] / far * t) < r;
}
const earthPixels = () => sky.EARTH_RADIUS / Math.sqrt(view.D ** 2 - sky.EARTH_RADIUS ** 2) * gl.px / gl.dpr;
const earthShown = () => smooth(0.8, 3, earthPixels());

// ---- Labels

const buttons = LANDMARKS.map(l => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = l.name; b.hidden = true; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => chosen === l ? choose(null) : l.kind ? find(l) : choose(l));
  $('labels').append(b);
  return { l, b, w: 0, on: false };
});
let keepOff = [];
function measure() {
  keepOff = ['place', 'rail', 'tools', 'title'].map(id => $(id).getBoundingClientRect()).filter(r => r.width);
}
function spot(at) {
  const v = view.seen(at);
  if (v[2] > -1e-4) return null;
  const h = innerHeight, k = view.f * h / 2 / -v[2];
  return [innerWidth / 2 + v[0] * k, h / 2 * (1 - view.lift) - v[1] * k, v];
}
function labels() {
  const taken = [], here = $('here'), us = spot(view.log > -4.8 ? [0, 0, 0] : bodies.Earth), solar = view.log < -2.0;
  const at = solar ? spot(bodies.Earth) : us, close = earthPixels() >= 14;
  const showHere = at && view.log < 13 && (!close || (quip.text !== HERE && s > 5.9));
  here.hidden = !showHere;
  if (showHere) {
    if (!quip.box) quip.box = [$('here-text').offsetWidth, $('here-text').offsetHeight];
    const [w, h] = quip.box;
    // Up close the Earth is its own marker, so the words sit above it.
    let y = close ? Math.max(h + 20, at[1] - earthPixels() - 12) : at[1];
    const top = close && $('title').getBoundingClientRect();   // and never on the title
    if (top && y - h < top.bottom + 8 && at[0] - w / 2 < top.right + 8) y = top.bottom + 8 + h;
    here.style.transform = `translate(${at[0].toFixed(1)}px, ${y.toFixed(1)}px)`;
    here.classList.toggle('above', close);
    // Beside the marker, but never off the screen or under the line of stops.
    const left = Math.max(8, Math.min(at[0] + (close ? -w / 2 : 8), innerWidth - 56 - w));
    $('here-text').style.transform = `translateX(${(left - at[0]).toFixed(1)}px)`;
    taken.push([Math.min(left, at[0] - 14), y - h - 14, Math.max(left + w, at[0] + 14), y + 10]);
  }
  const earth = view.log < -5 ? spot(bodies.Earth) : null, globe = [...view.seen(bodies.Earth), sky.EARTH_RADIUS / view.D];
  for (const e of chosen ? [...buttons].sort((a, b) => (b.l === chosen) - (a.l === chosen)) : buttons) {   // the chosen one gets its place first
    const { l, b } = e;
    const place = placeOf(l);
    let p = place && ((!l.quiet && s >= l.show[0] && s <= l.show[1]) || (l === chosen && kept(l))) ? spot(place) : null;
    if (p && l.scope && hidden(p[2], globe)) p = null;
    if (p && earth && l.body && !l.kind) {   // behind the Earth
      const away = Math.hypot(p[0] - earth[0], p[1] - earth[1]);
      if (away < earthPixels() * 1.05 && Math.hypot(...p[2]) > Math.hypot(...earth[2])) p = null;
    }
    if (p) {
      if (!e.w) { b.hidden = false; e.w = b.offsetWidth; }
      // Try the right-hand side of the point, then the left.
      const [, y] = p, fits = flip => {
        const x = flip ? p[0] - e.w : p[0], hits = r => x < r[2] && x + e.w > r[0] && y - 16 < r[3] && y + 16 > r[1];
        return x > 4 && x + e.w < innerWidth - 4 && y > 18 && y < innerHeight - 18
          && !keepOff.some(r => hits([r.left - 4, r.top - 4, r.right + 4, r.bottom + 4])) && !(l !== chosen && taken.some(hits));
      };
      const sides = [e.flip ?? false, !(e.flip ?? false)], flip = sides.find(fits);
      if (flip === undefined) p = null;
      else {
        const x = flip ? p[0] - e.w : p[0];
        e.flip = flip;
        taken.push([x, y - 16, x + e.w, y + 16]);
        b.style.transform = `translate(${x.toFixed(1)}px, ${(p[1] - 16).toFixed(1)}px)`;
        b.classList.toggle('flip', flip);
      }
    }
    // Never pull a label out from under the keyboard.
    if (b.hidden === !!p) { if (p || document.activeElement !== b) b.hidden = !p; }
    b.classList.toggle('gone', !p);
  }
}

// ---- The panel

function show(entry) {
  $('name').textContent = entry.name;
  $('size').textContent = entry.size;
  $('text').textContent = entry.text;
  requestAnimationFrame(measure);
}
// Small screens keep the description folded away until you ask. The saved copy of an older page has no button, so it shows it all.
function fold(brief) {
  if (!$('read')) return;
  $('place').classList.toggle('brief', brief);
  $('read').textContent = brief ? 'Read more' : 'Read less';
  $('read').hidden = false;
}
fold(true);
$('read')?.addEventListener('click', () => { fold(!$('place').classList.contains('brief')); measure(); });
const announce = t => { $('say').textContent = t; };
// A place is read out once, however often the marker has talked in between.
const say = entry => { if (placed !== entry) { placed = entry; announce(`${entry.name}. ${entry.size}. ${entry.text}`); } };
function choose(l) {
  mark(l);
  say(l ?? stopAt(stopShown));
}
function mark(l) {
  chosen = l;
  following = null;
  for (const e of buttons) e.b.setAttribute('aria-pressed', String(e.l === l));
  show(l ?? stopAt(stopShown));
}

// ---- Finding things

// Fresh orbits from CelesTrak, at most every few hours. Without them the saved ones do, less exactly.
async function refresh() {
  if (asked) return;
  asked = true;
  const KEEP = 'orbits', HOURS = 6;
  try {
    const old = JSON.parse(localStorage.getItem(KEEP) ?? 'null');
    if (old && old.at <= Date.now() && Date.now() - old.at < HOURS * 3600000) return scopes.refresh(old.list);
  } catch { /* no storage, or an odd copy: ask again */ }
  try {
    const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=science&FORMAT=json', { signal: AbortSignal.timeout?.(15000), credentials: 'omit' });
    if (!r.ok) throw new Error(r.status);
    const wanted = TELESCOPES.map(t => t.number), list = (await r.json()).filter(o => wanted.includes(o?.NORAD_CAT_ID));
    scopes.refresh(list);
    if (chosen?.scope && path) trace(chosen);
    try { localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), list })); } catch { /* fine without */ }
  } catch (e) { console.warn('Using the saved orbits', e); }
}
function trace(l) {
  const now = new Date(), small = l.scope ? 1e6 : 1;   // millions of kilometres, or Earth-Sun distances
  const points = l.scope ? scopes.path(l.scope, now, d => sky.times(sky.ECL_TO_GAL, sky.planet('Earth', d))) : l.kind === 'probe' ? scopes.trail(l.id, now) : [];
  traced = clock;
  if (path) gl.drop(path);
  path = points.length > 1 ? gl.lineMesh(new Float32Array(points.flatMap((p, i) => [...p.map(v => v / small), i / (points.length - 1)]))) : null;
}
const nowAt = l => {
  if (l.kind === 'probe') return farOff(bodies[l.id]?.map(v => v / AU), bodies.Earth.map(v => v / AU));
  if (!l.scope) return l.size;
  const now = new Date(), old = scopes.age(l.scope, now), at = scopes.at(l.scope, now);
  return whereabouts(l.scope, at, now) + (at && old > (l.scope.low ? 7 : 60) ? `, roughly. Its last known orbit is ${Math.round(old)} days old` : at && scopes.rough(l.scope, now) ? ', roughly' : '');
};
function find(l) {
  if (l.scope) refresh();
  const at = placeOf(l);
  if (!at) return;
  l.size = nowAt(l);
  let goal = LAST;
  fold(true);   // so the words cannot cover what you came to see
  if (!l.low) {
    mark(l); measure();   // the panel's new size decides how much room there is
    l.stand = stand({ at, far: Math.hypot(...at.map((v, i) => v - (l.scope ? bodies.Earth[i] : 0))), label: l.name.length * 8 + 30,
      w: innerWidth, h: innerHeight, lift: view.lift, keepOff, earth: bodies.Earth });
    goal = l.stand.s;
  }
  if (!l.scope) l.keep = [goal - 0.7, goal + 0.7];
  travel(goal, 0, l.name);
  mark(l);   // read out on arrival
  if (trip) trip.pick = l;
  following = l;
  trace(l);
}
// Keep a low telescope in front of the Earth. For the rest, turn to the place picked above.
function follow(l, dt) {
  if (!placeOf(l)) return;
  let turnTo = l.stand?.yaw, tilt = l.stand?.pitch;
  if (l.low) {
    const v = sky.times(sky.transpose(sky.ECL_TO_GAL), placeOf(l).map((v, i) => v - bodies.Earth[i]));
    [turnTo, tilt] = over(v, s);
  }
  const gap = Math.atan2(Math.sin(turnTo - yaw), Math.cos(turnTo - yaw)), k = still.matches ? 1 : (1 - Math.exp(-dt * 1.8)) * (1 - smooth(0.6, 1.4, Math.abs(s - (trip?.to ?? target))));
  yaw += gap * k; pitch += (tilt - pitch) * k;
  if ((held || still.matches) && !trip && Math.abs(target - s) < 0.001 && Math.abs(gap) < 0.02 && Math.abs(tilt - pitch) < 0.02) following = null, found = l;   // found it, now hold still
}
// For a few minutes after an update, a browser can pair this script with its saved copy of the older page, which has no list.
const finder = !$('finder') ? [] : [['scope', 'Space telescopes'], ['probe', 'Space probes'], ['hole', 'Biggest black holes, and ours'], ['star', 'Biggest stars']].flatMap(([kind, title]) => {
  const group = document.createElement('section'), h = document.createElement('h3'), ul = document.createElement('ul');
  h.id = `find-${kind}`; h.textContent = title; ul.setAttribute('aria-labelledby', h.id);
  group.append(h, ul); $('scopes').append(group);
  return FINDS.filter(l => l.kind === kind).sort((a, b) => kind === 'hole' ? (a.id === 'centre') - (b.id === 'centre') : 0).map(l => {
  const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('span'), where = document.createElement('span');
  b.type = 'button'; name.textContent = l.name; b.append(name, where);
  b.addEventListener('click', () => { $('finder').close(); find(l); });
  li.append(b); ul.append(li);
  return { l, b, where };
  });
});
function listWhere() {
  for (const { l, b, where } of finder) { where.textContent = l.brief ?? nowAt(l).split('. Light')[0]; b.disabled = !placeOf(l); }
}

const railButtons = STOPS.map((stop, i) => {
  const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span');
  b.type = 'button'; t.textContent = stop.name; b.append(t);
  b.addEventListener('click', () => travel(i));
  li.append(b); $('stops').append(li);
  return b;
});
function panel() {
  if (chosen && trip?.pick !== chosen && (chosen.kind ? !kept(chosen) : s < chosen.show[0] || s > chosen.show[1])) {
    chosen = following = null;
    for (const e of buttons) e.b.setAttribute('aria-pressed', 'false');
    show(stopAt(stopShown));
  }
  if (clock - told > 1) {
    told = clock;
    if (chosen?.body && chosen.kind) { chosen.size = nowAt(chosen); if ($('size').textContent !== chosen.size) { $('size').textContent = chosen.size; requestAnimationFrame(measure); } }
    // Keep the trail joined to the telescope.
    if (chosen?.scope && path && clock - traced > (chosen.low ? 8 : 600)) trace(chosen);
  }
  if (s > 4.8) refresh();
  const i = Math.round(s);
  if (i !== stopShown) {
    stopShown = i;
    railButtons.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
    $('home').textContent = i === LAST ? 'See it all again' : 'Take me home';
    if (!chosen) show(stopAt(i));
  }
  // Say where we are on arrival, but not while it wanders by itself.
  if (!trip && !roaming && Math.abs(target - s) < 0.02) say(chosen ?? stopAt(i));
  $('rail').style.setProperty('--at', (clamp(s, 0, LAST) / LAST).toFixed(4));
  const widest = Math.min(190, innerWidth * 0.4), perPixel = view.range * 2 / view.f / innerHeight, bar = scaleBar(widest * perPixel);
  $('bar').style.width = `${(bar.length / perPixel).toFixed(1)}px`;
  if ($('distance').textContent !== bar.text) $('distance').textContent = bar.text;
}

// ---- What the marker says

const quip = { text: HERE, until: 0, box: null, rest: 0, told: {}, last: {} };
const push = pusher();
let flips = [], way = 0, spin = 0;
function speak(text) {
  if (quip.text === text) return;
  $('here-text').textContent = quip.text = text;
  quip.until = clock + 3 + text.length * 0.07;
  quip.box = null;
}
// An answer to something you did. It keeps quiet for a while after each kind.
function answer(kind, wait = 20) {
  if (clock - (quip.last[kind] ?? -99) < wait) return;
  quip.last[kind] = clock;
  speak(reply(kind));
  if (kind !== 'home') announce(quip.text);   // on the way home, the place is announced instead
}
function chat(dt) {
  if (quip.text !== HERE && clock > quip.until) speak(HERE);
  spin *= Math.exp(-dt * 0.35);
  quip.rest = !trip && Math.abs(target - s) < 0.02 && !chosen ? quip.rest + dt : 0;
  const i = stopShown, n = quip.told[i] ?? 0, lines = AT_STOPS[i] ?? AT_TURTLE;
  if (!held && !still.matches && quip.text === HERE && n < lines.length && Math.abs(s - i) < 0.1 && quip.rest > (n ? 20 : 6)) {
    quip.told[i] = n + 1;
    quip.rest = 0;
    speak(lines[n]);
  }
}
function tapped(x, y) {
  const at = view && spot(bodies.Earth), us = view && (view.log < -2 ? at : spot([0, 0, 0]));
  if (at && earthPixels() >= 14) { if (Math.hypot(x - at[0], y - at[1]) < earthPixels()) answer('poke', 0.5); }
  else if (us && Math.hypot(x - us[0], y - us[1]) < 22) answer('marker', 0.5);
  else if (us && s < -0.6 && Math.hypot((x - us[0]) / 2, y - us[1] - 2.8 * EDGE / view.D * gl.px / gl.dpr) < 2.4 * EDGE / view.D * gl.px / gl.dpr) answer('turtle', 0.5);
}

// ---- Moving about

function travel(to, quick, name = stopAt(to).name) {
  if (chosen) {
    chosen = null;
    for (const e of buttons) e.b.setAttribute('aria-pressed', 'false');
    show(stopAt(stopShown));
  }
  following = null;
  guided = true;
  swing = [0, 0];
  roaming = !!quick;
  if (!roaming && Math.abs(to - s) > 0.1) placed = null, announce(`Travelling to ${name}`);
  if (still.matches) { trip = { to, jump: true, t: 0 }; return; }
  const far = Math.abs(to - s);
  if (far < 0.01) { trip = null; target = to; return; }
  trip = { from: s, to, t: 0, length: quick || clamp(far * 6.5, 4, 38) };
}
function zoom(by) {
  if (by < 0 && trip?.to === TURTLE) return;   // already on the way out
  trip = null;
  roaming = false;
  dip = 0;
  // Going in and out over and over, or pushing against either end
  const now = Math.sign(by);
  if (way && now !== way) flips = [...flips.filter(t => clock - t < 8), clock];
  if (flips.length >= 4) { flips = []; answer('lost'); }
  way = now;
  const what = push(by, by < 0 ? target <= first : target >= CLOSEST, clock);
  if (what === 'out') gl.hatch();
  if (what === 'through' && first === 0 && gl.hatched() !== 'no') {   // you did insist
    first = TURTLE;
    travel(TURTLE);
    if (!trip.jump) trip.length = 7;
    return;
  }
  if (what) answer(what !== 'through' ? what : first === TURTLE ? 'beyond' : 'out');
  target = clamp(target + by, first, CLOSEST);
  if (chosen?.low && found === chosen) following = chosen;   // coming closer, keep it in the picture
  if (still.matches) s = target;
}
const grip = () => mix(1, 0.16, view?.near ?? 0);   // near the ground, a small turn goes a long way
function turn(dx, dy, now = still.matches) {
  guided = false;
  following = found = null;
  spin += Math.abs(dx);
  if (spin > 9) { spin = 0; answer('dizzy'); }
  dx *= grip(); dy *= grip();
  if (now) { yaw -= dx; pitch = clamp(pitch + dy, -1.45, 1.45); }
  else { swing[0] += dx; swing[1] += dy; }   // spread over the next few frames
}
function touched() {
  lastTouch = performance.now();
  wander = 0;
  document.body.classList.remove('idle');
}

function arrived() { if (trip.home) answer('home', 60); }

function move(dt) {
  const k = 1 - Math.exp(-dt * 7), [dx, dy] = swing;
  yaw -= dx * k; pitch = clamp(pitch + dy * k, -1.45, 1.45);
  swing = [dx * (1 - k), dy * (1 - k)];
  const from = s;
  if (trip?.jump) {
    trip.t += dt / 0.35;
    if (trip.t >= 1 && s !== trip.to) {
      s = target = trip.to;
      pitch = pitchAt(s);
      if (s > 5) yaw = sunny(bodies.earthAU);
      if (s < 0) yaw = FACING;
      if (following) follow(following, dt);
      speed = 0;
    }
    dip = trip.t < 1 ? trip.t : Math.max(0, 2 - trip.t);
    if (trip.t >= 2) { arrived(); trip = null; dip = 0; }
    return;
  }
  if (trip) {
    trip.t = Math.min(1, trip.t + dt / trip.length);
    // Ease in, hold a steady pace, ease out.
    const e = Math.min(0.3, 2.2 / trip.length), top = 1 / (1 - e), t = trip.t;
    const p = t < e ? top * t * t / 2 / e : t > 1 - e ? 1 - top * (1 - t) ** 2 / 2 / e : top * (t - e / 2);
    s = target = trip.from + (trip.to - trip.from) * p;
    speed = (s - from) / dt;
    if (trip.t >= 1) { s = target = trip.to; speed = 0; arrived(); trip = null; }
  } else if (still.matches) s = target;
  else [s, speed] = glide(s, target, speed, dt);

  if (following && Math.abs(s - (trip?.to ?? target)) < 1.4) follow(following, dt);
  else if (guided && (following || !chosen?.kind)) {
    const i = Math.min(LAST - 1, Math.floor(s));
    const want = mix(pitchAt(i), pitchAt(i + 1), smooth(0, 1, s - i));
    pitch += (want - pitch) * (still.matches ? 1 : 1 - Math.exp(-dt * 1.2));
    // Face the sunlit side of Earth, or have the turtle swim to the right.
    if (s > 5.1 || s < 0) {
      const goal = s < 0 ? FACING : sunny(bodies.earthAU), gap = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw));
      yaw += gap * (still.matches ? 1 : 1 - Math.exp(-dt * 0.9 * (s < 0 ? smooth(0, 0.3, -s) : smooth(5.1, 5.6, s))));
    }
  }
  if (!held && !still.matches && !pointers.size && !chosen?.kind) yaw += dt * 0.014 * grip() * (guided ? (1 - smooth(5.1, 5.6, s)) * (1 - smooth(0, 0.3, -s)) : 1);

  // Left alone for a minute, it wanders by itself.
  const alone = (performance.now() - lastTouch) / 1000;
  if (!held && !still.matches && alone > 60 && !trip && !reading()) {
    if (alone > 65) document.body.classList.add('idle');
    wander += dt;
    if (wander > 22) {
      wander = 0;
      const here = Math.round(s);
      travel(here === LAST ? here - 1 : here <= 0 ? here + 1 : here + (Math.random() < 0.55 ? 1 : -1), 13);
    }
  }
}

// ---- Input

const pointers = new Map();
let pinch = 0, tap = null;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  tap = pointers.size === 1 ? [e.clientX, e.clientY] : null;
  pinch = 0;
  swing = [0, 0]; fling = [0, 0]; moved = e.timeStamp;
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  p[0] = e.clientX; p[1] = e.clientY;
  if (pointers.size === 1) {
    turn(dx * 0.005, dy * 0.005, true);   // straight away, so it stays with the hand
    // How fast the hand is going, over the last few moves
    const gone = Math.max(1, e.timeStamp - moved), w = Math.min(1, gone / 50);
    fling = [fling[0] * (1 - w) + dx * 0.005 / gone * w, fling[1] * (1 - w) + dy * 0.005 / gone * w];
    moved = e.timeStamp;
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch && d > 1) zoom(Math.log2(d / pinch) * 0.55);
    pinch = d;
  }
});
canvas.addEventListener('pointerup', e => {
  if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 6) tapped(e.clientX, e.clientY);
  else if (pointers.size === 1 && !still.matches && !held && e.timeStamp - moved < 60) swing = swing.map((v, i) => v + fling[i] * 140 * grip());   // let go while moving: roll on a little
  tap = null;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, e => {
  pointers.delete(e.pointerId);
  pinch = 0;
  if (!pointers.size) canvas.classList.remove('dragging');
});
addEventListener('wheel', e => {
  if (e.target.closest?.('dialog')) return;
  e.preventDefault();
  if (!gl || !running) return;
  const lines = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
  zoom(clamp(-e.deltaY * lines, -240, 240) * (e.ctrlKey ? 0.006 : 0.0011));
}, { passive: false });
addEventListener('keydown', e => {
  const heading = Math.round(trip && !roaming ? trip.to : s);
  touched();
  roaming = false;
  if (reading() || e.ctrlKey || e.metaKey || e.altKey || !gl) return;
  const k = e.key;
  if (k === '+' || k === '=') zoom(0.12);
  else if (k === '-' || k === '_') zoom(-0.12);
  else if (k === 'ArrowLeft') turn(0.08, 0);
  else if (k === 'ArrowRight') turn(-0.08, 0);
  else if (k === 'ArrowUp') turn(0, 0.06);
  else if (k === 'ArrowDown') turn(0, -0.06);
  else if (k === 'PageDown') travel(Math.min(LAST, heading + 1));
  else if (k === 'PageUp') travel(Math.max(first, heading - 1));
  else if (k === 'Escape' && chosen) choose(null);
  else return;
  e.preventDefault();
});
for (const type of ['pointerdown', 'pointermove', 'wheel', 'focusin']) addEventListener(type, touched, { passive: true });
addEventListener('pointerdown', () => { roaming = false; });

$('home').addEventListener('click', () => {
  const home = stopShown !== LAST;
  travel(home ? LAST : 0);
  if (trip) trip.home = home;
});
$('hold').addEventListener('click', () => {
  held = !held;
  if (held) { trip = null; target = s; answer('hold'); }
  $('hold').textContent = held ? 'Drift' : 'Hold still';
});
$('sound').addEventListener('click', () => {
  playing = !playing;
  playing ? sound.start() : sound.stop();
  $('sound').textContent = playing ? 'Sound off' : 'Sound on';
});
const reading = () => $('about').open || !!$('finder')?.open;
$('more').addEventListener('click', () => $('about').showModal());
$('find')?.addEventListener('click', () => { listWhere(); $('finder').showModal(); });
$('close').addEventListener('click', () => $('about').close());
$('shut')?.addEventListener('click', () => $('finder').close());
for (const id of ['about', 'finder']) $(id)?.addEventListener('click', e => {
  const r = $(id).getBoundingClientRect();
  if (e.target === $(id) && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $(id).close();
});
const title = document.title;
document.addEventListener('visibilitychange', () => {
  if (playing) sound.pause(document.hidden);
  document.title = document.hidden && running ? AWAY : title;
  last = 0;
});
const setMotion = () => { $('hold').hidden = still.matches; };
still.addEventListener('change', setMotion);
addEventListener('resize', () => { measure(); quip.box = null; });
document.fonts.addEventListener('loadingdone', () => { measure(); quip.box = null; for (const e of buttons) e.w = 0; });   // names change width with the font

// ---- The loop

function frame(t) {
  if (!running) return;
  requestAnimationFrame(frame);
  const real = last ? (t - last) / 1000 : 0.016, dt = Math.min(real, 0.05);
  last = t;
  clock += dt;
  if (!held && !still.matches) drift += dt;   // stops where it is, so nothing jumps
  fade = Math.min(1, fade + dt / 1.6);
  gl.quality = sharpness(real);
  const now = new Date();
  placeBodies(now);
  move(dt);
  aim();
  sharpen(dt);
  draw(now);
  labels();
  panel();
  chat(dt);
  if (playing) sound.follow(Math.max(0, Math.round(s)));
}
function fail(error, words) {
  console.error(error);
  running = false;
  if (playing) sound.stop();
  if (words) $('why').textContent = words;
  document.body.className = 'failed';
  $('broken').hidden = false;
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('WebGL context lost', 'The browser took the graphics away. Reload the page to start again.'); });

setMotion();
load().then(rehearse).then(() => {
  document.body.className = '';
  lastTouch = performance.now();
  measure();
  requestAnimationFrame(frame);
}).catch(e => fail(e, /WebGL/.test(e.message) ? undefined : 'Part of the map didn’t load. Check your connection and reload the page.'));
