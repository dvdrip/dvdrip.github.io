import test from 'node:test';
import assert from 'node:assert/strict';
import { DEPTHS, LAST, depth, look, frame } from '../js/camera.js';
import { STOPS, LANDMARKS, scaleBar } from '../js/places.js';
import { web } from '../js/shapes.js';
import * as sky from '../js/sky.js';

const day = new Date('2026-12-30T12:00Z');
const earth = sky.times(sky.ECL_TO_GAL, sky.planet('Earth', day)).map(v => v * sky.AU);

test('travelling never doubles back', () => {
  assert.equal(STOPS.length, DEPTHS.length);
  DEPTHS.forEach((d, i) => assert.ok(Math.abs(depth(i) - d) < 1e-9));
  for (let s = 0; s < LAST; s += 0.01) assert.ok(depth(s + 0.01) < depth(s), `turned back at ${s}`);
});

test('past the edge the view keeps growing, without a jump, and then stops', () => {
  assert.ok(Math.abs(depth(-1e-6) - depth(0)) < 1e-4);
  for (let s = -1; s < -0.01; s += 0.05) assert.ok(depth(s) > depth(s + 0.05));
  assert.equal(depth(-1), depth(-3));
});

test('we stay in the picture all the way, from every side', () => {
  for (const aspect of [16 / 9, 0.46]) for (let s = -1; s <= LAST; s += 0.02) for (let yaw = 0; yaw < 6.2; yaw += 0.7) for (const pitch of [-1.2, 0.3, 1.2]) {
    const v = look({ s, yaw, pitch, aspect }, earth);
    const [x, y, z] = v.seen(v.log > -2 ? [0, 0, 0] : earth);
    assert.ok(z < 0, `behind us at ${s}`);
    const across = Math.abs(x / z * v.f / aspect), up = Math.abs(y / z * v.f);
    assert.ok(up < 1 && across < 1, `out of view at ${s.toFixed(2)}, yaw ${yaw.toFixed(1)}, aspect ${aspect.toFixed(2)}: ${across.toFixed(2)}, ${up.toFixed(2)}`);
  }
});

test('the camera frame stays square', () => {
  for (let log = -9; log < 11; log += 0.5) {
    const f = frame(log), i = sky.product(f, sky.transpose(f));
    i.forEach((r, a) => r.forEach((v, b) => assert.ok(Math.abs(v - (a === b ? 1 : 0)) < 1e-9)));
  }
});

test('labels can be reached and explain themselves', () => {
  const ids = new Set(LANDMARKS.map(l => l.id));
  assert.equal(ids.size, LANDMARKS.length);
  for (const l of LANDMARKS) {
    assert.ok(l.name && l.size && l.text, l.id);
    assert.ok(l.show[0] < l.show[1] && l.show[1] > 0 && l.show[0] < LAST, l.id);
    assert.equal([l.at, l.star, l.near, l.body].filter(Boolean).length, 1, l.id);
    if (l.at) assert.ok(l.at.every(Number.isFinite), l.id);
  }
});

test('the scale bar fits and reads well', () => {
  assert.equal(scaleBar(2.4e10).text, '20 billion light-years');
  assert.equal(scaleBar(1.3).text, '1 light-year');
  assert.equal(scaleBar(12 * sky.AU).text, '10 Earth–Sun distances');
  for (let p = -11; p < 11; p += 0.137) {
    const w = 10 ** p, b = scaleBar(w);
    assert.ok(b.length <= w * 1.00001 && b.length > w * 0.39, `${w}: ${b.text}`);
  }
});

test('the web stays inside the edge', () => {
  const xyz = new Int16Array(web(2000, 11));
  for (let i = 0; i < xyz.length; i += 4) assert.ok(Math.hypot(xyz[i], xyz[i + 1], xyz[i + 2]) <= 32767);
});
