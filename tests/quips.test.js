import test from 'node:test';
import assert from 'node:assert/strict';
import { AT_STOPS, AT_TURTLE, REPLIES, reply } from '../js/quips.js';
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

test('answers take turns and start over', () => {
  const said = REPLIES.poke.map(() => reply('poke'));
  assert.deepEqual(said, REPLIES.poke);
  assert.equal(reply('poke'), REPLIES.poke[0]);
});
