import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as sky from '../js/sky.js';
import { TELESCOPES, alongOrbit, fromTable, tracker, usable, below, whereabouts } from '../js/telescopes.js';

const data = JSON.parse(await readFile(new URL('../data/telescopes.json', import.meta.url)));
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
// Hubble's elements for 30 December 2026
const HST = { NORAD_CAT_ID: 20580, EPOCH: '2026-12-30T04:31:48.889920', MEAN_MOTION: 15.32720308, ECCENTRICITY: 0.00022009, INCLINATION: 28.4714, RA_OF_ASC_NODE: 178.936, ARG_OF_PERICENTER: 155.3883, MEAN_ANOMALY: 204.6819, MEAN_MOTION_DOT: 4.357e-5 };

test('Hubble is where NASA says it is', () => {
  // JPL Horizons, target -48, J2000 equator, km. Its clock runs 69 seconds ahead of ours.
  for (const [when, want] of [['2026-12-30T12:00Z', [-411.9, 6018.1, -3240.8]], ['2026-12-31T00:00Z', [6186.9, -2726.8, 1044.2]], ['2026-12-31T12:00Z', [-5492.3, -3345.6, 2335.4]]]) {
    const date = new Date(Date.parse(when) - 69184), got = sky.times(sky.transpose(sky.precession(date)), alongOrbit(HST, date));
    assert.ok(apart(got, want) < 60, `${when}: ${apart(got, want).toFixed(0)} km off`);
  }
});
test('tables are smooth, and end instead of guessing', () => {
  const line = { start: '2027-01-01T00:00Z', step: 2, km: [0, 0, 0, 10, 0, 0, 20, 0, 0, 30, 0, 0] };
  assert.ok(apart(fromTable(line, new Date('2027-01-04T00:00Z')), [15, 0, 0]) < 1e-9);
  assert.equal(fromTable(line, new Date('2026-12-31T00:00Z')), null);
  assert.equal(fromTable(line, new Date('2027-01-08T00:00Z')), null);
});
test('no table has holes or jumps', () => {
  for (const [id, { km, step }] of Object.entries(data.tables)) {
    const p = Array.from({ length: km.length / 3 }, (_, i) => km.slice(i * 3, i * 3 + 3));
    if (id !== 'tess') for (let i = 1; i < p.length - 1; i++) {
      const bend = Math.hypot(...p[i].map((v, c) => p[i - 1][c] - 2 * v + p[i + 1][c]));
      assert.ok(Math.hypot(...p[i]) > 1e6 && apart(p[i], p[i - 1]) > 500 && bend < 60000, `${id} at ${i * step} days: ${bend}`);
    }
    else for (let i = 1; i < p.length; i++) assert.ok(Math.hypot(...p[i]) > 6e4 && apart(p[i], p[i - 1]) < 1.2e5, `tess ${i}`);
  }
});
test('every telescope has a place, at a sensible distance', () => {
  const t = tracker(data), day = new Date('2027-01-05T12:00Z'), km = Object.fromEntries(TELESCOPES.map(s => [s.id, Math.hypot(...t.at(s, day))]));
  for (const id of ['hubble', 'fermi']) assert.ok(km[id] > 6780 && km[id] < 6950, `${id} ${km[id]}`);
  for (const id of ['webb', 'roman', 'euclid']) assert.ok(km[id] > 1.1e6 && km[id] < 2e6, `${id} ${km[id]}`);
  assert.ok(km.chandra > 8000 && km.chandra < 160000 && km.xmm > 8000 && km.xmm < 160000 && km.tess > 60000 && km.tess < 420000, JSON.stringify(km));
  for (const s of TELESCOPES) assert.ok(t.path(s, day, d => sky.times(sky.ECL_TO_GAL, sky.planet('Earth', d))).length > 1, s.id);
});
test('Hubble stays between 28.6 degrees north and south', () => {
  const t = tracker({ orbits: [HST], tables: {} });
  for (let m = 0; m < 200; m += 5) { const d = new Date(Date.parse('2026-12-30T12:00Z') + m * 60000), b = below(t.at(TELESCOPES[0], d), d); assert.ok(Math.abs(b.lat) < 28.6 && b.up > 440 && b.up < 520 && Math.abs(b.lon) <= 180); }
  assert.match(whereabouts(TELESCOPES[0], t.at(TELESCOPES[0], new Date('2026-12-30T12:00Z')), new Date('2026-12-30T12:00Z')), /^\d{3} kilometres above \d+° (north|south), \d+° (east|west)$/);
});
test('only fresher, sane orbits replace the saved ones', () => {
  const t = tracker({ orbits: [HST], tables: {} }), day = new Date('2027-01-02T00:00Z'), before = t.at(TELESCOPES[0], day);
  t.refresh([{ ...HST, EPOCH: '2020-01-01T00:00:00' }, { ...HST, EPOCH: '2027-01-01T00:00:00', MEAN_MOTION: 'x' }, { ...HST, NORAD_CAT_ID: 1 }, null].filter(Boolean));
  assert.deepEqual(t.at(TELESCOPES[0], day), before);
  t.refresh([{ ...HST, EPOCH: '2027-01-01T00:00:00' }]);
  assert.ok(t.age(TELESCOPES[0], day) === 1);
  assert.equal(usable({ ...HST, ECCENTRICITY: 1.2 }), false);
});
