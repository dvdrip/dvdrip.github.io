import test from 'node:test';
import assert from 'node:assert/strict';
import { DEPTHS, LAST, CLOSEST, depth, look, over, frame, glide, nearer, stand } from '../js/camera.js';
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

test('leaning in at Earth is smooth, stops above the ground and keeps the horizon in view', () => {
  assert.ok(Math.abs(depth(LAST + 1e-6) - depth(LAST)) < 1e-4);
  assert.equal(depth(CLOSEST), depth(CLOSEST + 1));
  for (const aspect of [16 / 9, 0.46]) {
    let last = Infinity;
    for (let s = LAST; s <= CLOSEST + 1e-9; s += 0.01) {
      const v = look({ s, yaw: 1, pitch: 0.2, aspect }, earth), [, y, z] = v.seen(earth);
      assert.ok(v.D < last && v.range > 0 && z < 0, `at ${s}`);
      last = v.D;
      const horizon = Math.atan2(y, -z) + Math.asin(sky.EARTH_RADIUS / v.D);
      if (aspect > 1 && s > CLOSEST - 0.01) assert.ok(horizon < 22.5 * Math.PI / 180, 'horizon out of view');
    }
    const up = (last / sky.EARTH_RADIUS - 1) * 6371;
    assert.ok(up > 3000 && up < 3600, `${up} km up`);
  }
});

test('a low telescope stays in the picture all the way down', () => {
  const r = sky.EARTH_RADIUS * 6878 / 6371;
  for (const [w, h, lift] of [[1280, 800, 0], [375, 667, 0.24]]) for (let s = LAST; s <= CLOSEST + 1e-9; s += 0.02) for (let lon = 0; lon < 6.2; lon += 0.5) for (const lat of [-0.9, 0, 0.9]) {
    const v = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)].map(x => x * r), [yaw, pitch] = over(v, s);
    const cam = look({ s, yaw, pitch, aspect: w / h }, earth), [x, y, z] = cam.seen(sky.times(sky.ECL_TO_GAL, v).map((p, i) => p + earth[i]));
    const k = cam.f * h / 2, at = [w / 2 - x * k / z, h / 2 * (1 - lift) + y * k / z];
    assert.ok(z < 0 && at[0] > 0 && at[0] < w && at[1] > 0 && at[1] < h, `${at} at ${s.toFixed(2)}, ${w} wide`);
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

test('scrolling glides: no sudden change of speed, no overshoot, soon there', () => {
  let s = 3, v = 0, goal = 3, last = 0;
  for (let i = 0; i < 180; i++) {
    if (i === 10 || i === 22 || i === 30) goal += 0.11;   // clicks of a wheel
    [s, v] = glide(s, goal, v, 1 / 60);
    assert.ok(Math.abs(v - last) < 0.11 * 7 * 7 / 60 * 1.05, `speed jumped by ${v - last}`);
    assert.ok(s <= goal + 1e-9);
    last = v;
  }
  assert.ok(goal - s < 1e-3);
  const [one] = glide(0, 1, 0, 0.05), half = glide(0, 1, 0, 0.025), [two] = glide(half[0], 1, half[1], 0.025);
  assert.ok(Math.abs(one - two) < 1e-9, 'the same at any frame rate');
});
test('the camera can be asked for a distance', () => {
  for (const far of [1e-8, 1e-7, 8e-7]) assert.ok(Math.abs(depth(nearer(far)) - Math.log10(far)) < 1e-6);
  assert.equal(nearer(1e-12), LAST);
});

test('things to find have a place in the right part of the sky and a short description', () => {
  const finds = LANDMARKS.filter(l => l.kind), count = k => finds.filter(l => l.kind === k).length;
  assert.deepEqual(['scope', 'probe', 'hole', 'star'].map(count), [8, 3, 6, 5]);
  for (const l of finds) if (l.kind === 'hole' || l.kind === 'star') assert.ok(l.brief && (l.at || l.star), l.id);
  // Published galactic longitude and latitude
  for (const [id, lon, lat] of [['m87', 283.78, 74.49], ['vycma', 239.35, -5.07], ['dfk1', 26.1, -0.07], ['mucep', 100.6, 4.32]]) {
    const at = finds.find(l => l.id === id).at, want = sky.polar(lon, lat), r = Math.hypot(...at);
    assert.ok(Math.hypot(...at.map((v, i) => v / r - want[i])) < 0.004, id);
  }
  assert.equal(nearer(1e13), 0);
});
test('everything fixed can be seen together with us, clear of the words, on wide and narrow screens', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom });
  const screens = [
    { w: 1280, h: 800, lift: 0, keepOff: [box(24, 446, 416, 728), box(1080, 246, 1256, 556), box(24, 736, 703, 780), box(24, 24, 346, 74)] },
    { w: 375, h: 667, lift: 0.24, keepOff: [box(16, 316, 319, 539), box(327, 113, 371, 421), box(16, 555, 359, 651), box(16, 16, 318, 69)] },
    { w: 667, h: 375, lift: 0, keepOff: [box(16, 130, 283, 305), box(620, 33, 663, 341), box(16, 315, 440, 359), box(16, 16, 212, 45)] },
    // With the description folded away, and held sideways with it open
    { w: 390, h: 760, lift: 0.24, keepOff: [box(16, 533, 374, 640), box(342, 150, 386, 458), box(16, 648, 374, 744), box(16, 16, 318, 69)] },
    { w: 320, h: 568, lift: 0.24, keepOff: [box(16, 341, 272, 448), box(272, 73, 316, 381), box(16, 456, 304, 552), box(16, 16, 304, 69)] },
    { w: 740, h: 360, lift: 0, keepOff: [box(24, 69, 352, 296), box(676, 26, 720, 334), box(24, 304, 699, 348), box(24, 20, 212, 50)] },
  ];
  for (const l of LANDMARKS.filter(l => l.kind && l.at)) for (const screen of screens) {
    const { w, h, lift, keepOff } = screen, got = stand({ ...screen, at: l.at, far: Math.hypot(...l.at), label: l.name.length * 8 + 30, earth });
    const v = look({ ...got, aspect: w / h }, earth), k = v.f * h / 2;
    for (const p of [l.at, [0, 0, 0]]) {
      const [x, y, z] = v.seen(p), at = [w / 2 - x * k / z, h / 2 * (1 - lift) + y * k / z];
      assert.ok(z < 0 && at[0] > 8 && at[0] < w - 8 && at[1] > 20 && at[1] < h - 20, `${l.id} at ${w}: off screen`);
      assert.ok(!keepOff.some(r => at[0] > r.left && at[0] < r.right && at[1] > r.top && at[1] < r.bottom), `${l.id} at ${w}: under the words`);
    }
  }
});
