import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as sky from '../js/sky.js';

const at = s => new Date(s);
const angle = (a, b) => Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)) * 180 / Math.PI;
const minus = (a, b) => a.map((v, i) => v - b[i]);
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: got ${got}, wanted ${want} within ${by}`);

test('Earth is closest to the Sun in early January and farthest in early July', () => {
  near(Math.hypot(...sky.planet('Earth', at('2026-01-03T17:00Z'))), 0.9833, 0.0002, 'perihelion');
  near(Math.hypot(...sky.planet('Earth', at('2026-07-06T17:00Z'))), 1.0166, 0.0002, 'aphelion');
});

test('Jupiter and Saturn met in the sky on 21 December 2020', () => {
  const d = at('2020-12-21T18:00Z'), e = sky.planet('Earth', d);
  assert.ok(angle(minus(sky.planet('Jupiter', d), e), minus(sky.planet('Saturn', d), e)) < 0.4);
});

test('Venus crossed the Sun on 6 June 2012', () => {
  const d = at('2012-06-06T01:30Z'), e = sky.planet('Earth', d);
  assert.ok(angle(minus(sky.planet('Venus', d), e), e.map(v => -v)) < 0.3);
});

test('every planet lies on its own drawn orbit', () => {
  const d = at('2026-12-30T00:00Z');
  for (const name of sky.PLANETS) {
    const p = sky.planet(name, d), r = Math.hypot(...p);
    const gap = Math.min(...sky.orbit(name, d, 720).map(q => Math.hypot(...minus(p, q))));
    assert.ok(gap < r * 0.01, `${name} is ${gap} AU off its orbit`);
  }
});

test('the Moon covers the Sun at the 2024 eclipse and faces it at the 2025 one', () => {
  const sun = d => sky.planet('Earth', d).map(v => -v);
  let d = at('2024-04-08T18:20Z');
  assert.ok(angle(sky.moon(d), sun(d)) < 1.2);
  d = at('2025-03-14T06:59Z');
  assert.ok(angle(sky.moon(d), sun(d)) > 178.5);
  near(Math.hypot(...sky.moon(d)) * 149597870.7, 401700, 4000, 'distance in km');
});

test('the Sun is overhead where it should be', () => {
  const over = d => {
    const v = sky.times(sky.galToGround(d), sky.times(sky.ECL_TO_GAL, sky.planet('Earth', d).map(x => -x))), r = Math.hypot(...v);
    return [Math.atan2(v[1], v[0]) * 180 / Math.PI, Math.asin(v[2] / r) * 180 / Math.PI];
  };
  let [lon, lat] = over(at('2026-03-20T12:07Z'));
  near(lon, 0, 0.7, 'longitude at the equinox'); near(lat, 0, 0.5, 'latitude at the equinox');
  [lon, lat] = over(at('2026-06-21T00:02Z'));
  near(Math.abs(lon), 180, 1, 'longitude at midnight UTC'); near(lat, 23.4, 0.3, 'latitude at the solstice');
});

test('galactic coordinates point at the centre of the galaxy', () => {
  assert.ok(angle(sky.fromEquatorial(266.405, -28.936, 1), [1, 0, 0]) < 0.05);
  assert.ok(angle(sky.fromEquatorial(192.8595, 27.1283, 1), [0, 0, 1]) < 0.01);
});

test('the north-west side of Andromeda is the near one', () => {
  const at = sky.fromEquatorial(10.685, 41.269, 1), [long, flat] = sky.facing({ tilt: 1.34, turn: 0.66 }, at);
  const north = sky.EQ_TO_GAL.map(r => r[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  assert.ok(dot(long, north) > 0 && Math.abs(dot(long, at)) < 1e-9);
  const west = sky.fromEquatorial(10.685 - 90, 0, 1);
  assert.ok(dot(flat, west) > 0 && dot(flat, at) < 0);
});

test('redshift distances match the standard ones', () => {
  near(sky.comoving(0.0231) / 1e6, 332, 5, 'Coma Cluster');
  near(sky.comoving(1100) > 0 ? sky.comoving(6) / 1e9 : 0, 27.5, 0.6, 'redshift 6');
});

test('the Moon keeps its face to Earth, the right way up and not mirrored', () => {
  const away = sky.times(sky.ECL_TO_GAL, sky.moon(at('2026-12-30T12:00Z'))), m = sky.galToMoon(away);
  const seen = v => sky.times(m, v), north = sky.ECL_TO_GAL.map(r => r[2]);
  near(angle(seen(away), [-1, 0, 0]), 0, 0.001, 'near side');
  near(angle(seen(north), [0, 0, 1]), 0, 5.4, 'north');
  // With north up, someone on Earth sees lunar east on their right.
  const right = [0, 1, 2].map(i => away[(i + 1) % 3] * north[(i + 2) % 3] - away[(i + 2) % 3] * north[(i + 1) % 3]);
  near(angle(seen(right), [0, 1, 0]), 0, 0.001, 'east');
});

test('the data files hold what the map expects', async () => {
  const read = f => readFile(new URL(`../data/${f}`, import.meta.url));
  const named = JSON.parse(await read('named.json'));
  near(Math.hypot(...named.sirius), 8.6, 0.05, 'Sirius');
  near(Math.hypot(...named.proxima), 4.22, 0.03, 'Proxima');
  assert.equal((await read('stars.bin')).length, 10699 * 16);
  assert.equal((await read('galaxies.bin')).length, 42453 * 8);
  assert.equal((await read('quasars.bin')).length, 45000 * 8);
  const m31 = JSON.parse(await read('nearby.json')).find(g => g[0] === "MESSIER031");
  near(Math.hypot(m31[1], m31[2], m31[3]) / 1e6, 2.5, 0.1, 'Andromeda');
  for (const f of ['earth', 'earth-small', 'clouds', 'lights', 'moon']) assert.deepEqual([...(await read(`${f}.jpg`)).subarray(0, 3)], [0xff, 0xd8, 0xff], f);
});
