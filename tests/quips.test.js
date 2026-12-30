import test from 'node:test';
import assert from 'node:assert/strict';
import { AT_STOPS, AT_TURTLE, REPLIES, reply, pusher } from '../js/quips.js';
import { STOPS } from '../js/places.js';

const all = [...AT_STOPS.flat(), ...AT_TURTLE, ...Object.values(REPLIES).flat()];

test('every stop has something to say', () => {
  assert.equal(AT_STOPS.length, STOPS.length);
  assert.ok(AT_STOPS.every(lines => lines.length > 0));
});

test('the lines fit beside the marker', () => {
  for (const t of all) assert.ok(t.length <= 56, t);
});

test('no line is used twice', () => assert.equal(new Set(all).size, all.length));

test('one long scroll never goes through, letting go and pushing again does', () => {
  const push = pusher(), said = [];
  let t = 0;
  const scroll = (by, n, stuck = true) => { for (let i = 0; i < n; i++) said.push(push(by, stuck, t += 0.1)); };
  scroll(-0.15, 10, false);
  scroll(-0.15, 60);
  assert.deepEqual(said.filter(Boolean), ['out']);
  t += 1.5;
  scroll(-0.15, 5);
  assert.deepEqual(said.filter(Boolean), ['out', 'through']);
});

test('slow key presses add up, and the near end only ever answers', () => {
  const out = pusher(), near = pusher(), a = [], b = [];
  for (let i = 0; i < 12; i++) { a.push(out(-0.12, true, i * 2)); b.push(near(0.12, true, i * 2)); }
  assert.deepEqual(a.filter(Boolean), ['out', 'through']);
  assert.ok(b.filter(Boolean).every(x => x === 'close'));
});

test('answers take turns and start over', () => {
  const said = REPLIES.poke.map(() => reply('poke'));
  assert.deepEqual(said, REPLIES.poke);
  assert.equal(reply('poke'), REPLIES.poke[0]);
});
