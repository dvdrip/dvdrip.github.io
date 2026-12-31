import test from 'node:test';
import assert from 'node:assert/strict';
import { puffs, PUFFS } from '../js/puffs.js';

const { size } = PUFFS, block = puffs(), at = (x, y, z) => block[(z * size + y) * size + x];

test('the billows fill the block and are the same every time', () => {
  assert.equal(size % PUFFS.cells, 0);
  assert.equal(block.length, size ** 3);
  assert.deepEqual(puffs(), block);
});

test('the billows have both tops and creases', () => {
  assert.ok(block.some(v => v > 245));
  assert.ok(block.some(v => v < 60));
});

test('the block repeats without a seam in any direction', () => {
  const step = pair => { let most = 0; for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) most = Math.max(most, Math.abs(pair(a, b))); return most; };
  for (const get of [(i, a, b) => at(i, a, b), (i, a, b) => at(a, i, b), (i, a, b) => at(a, b, i)]) {
    let inside = 0;
    for (let i = 0; i < size - 1; i++) inside = Math.max(inside, step((a, b) => get(i + 1, a, b) - get(i, a, b)));
    assert.ok(step((a, b) => get(size - 1, a, b) - get(0, a, b)) <= inside);
  }
});
