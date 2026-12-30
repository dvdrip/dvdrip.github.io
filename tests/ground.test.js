import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { wanted, pieceAt, shelf, drifted, underClouds, SETS } from '../js/ground.js';

const { across: ACROSS, down: DOWN } = SETS.ground;
const settle = () => new Promise(r => setTimeout(r, 0));

test('every piece of the ground, clouds and lights is there', async () => {
  for (const [name, { across, down }] of Object.entries(SETS)) {
    const there = new Set(await readdir(new URL(`../data/${name}/`, import.meta.url)));
    assert.equal(there.size, across * down, name);
    for (let k = 0; k < across * down; k++) assert.ok(there.has(`${Math.floor(k / across)}-${k % across}.jpg`), `${name} ${k}`);
  }
});

test('pieces run from the date line eastwards and from north to south', () => {
  const at = (lat, lon) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return pieceAt([Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)]); };
  assert.equal(at(89, -179), 0);
  assert.equal(at(-89, 179), ACROSS * DOWN - 1);
  assert.equal(at(1, 1), 3 * ACROSS + 8);
  assert.equal(pieceAt([0, 0, 1]) < ACROSS, true);
  assert.equal(pieceAt([-1, 0, 0]) < ACROSS * DOWN, true);
});

test('only pieces in view and in daylight are asked for, the middle one first', () => {
  const view = { centre: [0, 0, -1.5], radius: 1, sun: [0, 0, 1], toGround: ([x, y, z]) => [z, x, y], wide: 0.66, high: 0.41, lift: 0 };
  const list = wanted(view);
  assert.ok(list.length > 0 && list.length <= 12, `${list.length} pieces`);
  assert.ok([3 * ACROSS + 7, 3 * ACROSS + 8, 4 * ACROSS + 7, 4 * ACROSS + 8].includes(list[0]));
  assert.deepEqual(wanted({ ...view, sun: [0, 0, -1] }), []);
  // City lights are the other way round
  assert.deepEqual(wanted({ ...view, set: SETS.lights }), []);
  assert.deepEqual(wanted({ ...view, set: SETS.lights, sun: [0, 0, -1] }), list);
  assert.ok(wanted({ ...view, set: SETS.clouds }).every(k => k < 32));
  assert.deepEqual(wanted({ ...view, centre: [0, 0, 1.5] }), []);
});

test('clouds drift east: what is above a spot now came from further west', () => {
  assert.ok(drifted(60) > 0);
  const a = 0.5, [x, y] = underClouds([Math.cos(a), Math.sin(a), 0], 0.05);
  // The same as the shader: longitude on the map, less the turn
  assert.ok(Math.abs(Math.atan2(y, x) / (2 * Math.PI) - (a / (2 * Math.PI) - 0.05)) < 1e-12);
  assert.ok(drifted(1e6) < 1);
});

test('the shelf never holds more than it has room for, and drops the one unused longest', async () => {
  const put = [], s = shelf(3, async k => k, (slot, image) => put.push([slot, image]));
  const go = async (list, now) => { s.want(list, now); await settle(); for (let i = 0; i < 5; i++) s.step(1, now); };
  await go([1, 2, 3], 1);
  assert.deepEqual([...s.held.keys()].sort(), [1, 2, 3]);
  await go([2, 3], 2);
  await go([2, 3, 4], 3);
  assert.deepEqual([...s.held.keys()].sort(), [2, 3, 4]);
  assert.equal(new Set([...s.held.values()].map(p => p.slot)).size, 3);
  assert.equal(put.length, 4);
});

test('a piece that arrives after we have moved on does not push out one in view', async () => {
  const come = {}, s = shelf(2, key => new Promise(yes => { come[key] = yes; }), () => {});
  s.want([1, 2], 1); come[1]({}); come[2]({}); await settle(); s.step(1, 1); s.step(1, 1);
  s.want([1, 9], 2); s.want([1, 2], 3);
  come[9]({}); await settle(); s.step(1, 3);
  assert.deepEqual([...s.held.keys()].sort(), [1, 2]);
});

test('a piece that fails waits from then on, longer each time, and the others get their turn', async () => {
  const asked = [], fail = {};
  const s = shelf(3, key => { asked.push(key); return new Promise((_, no) => { fail[key] = no; }); }, () => {}, 1);
  s.want([1, 2], 0);
  s.step(0, 60);                       // it took a minute to give up
  fail[1](new Error('slow')); await settle();
  s.want([1, 2], 61);
  assert.deepEqual(asked, [1, 2]);
  fail[2](new Error('slow')); await settle();
  s.want([1], 79); assert.equal(asked.length, 2);
  s.want([1], 81); assert.equal(asked.length, 3);
  fail[1](new Error('slow')); await settle();
  s.want([1], 110); assert.equal(asked.length, 3);
  s.want([1], 122); assert.equal(asked.length, 4);
});
