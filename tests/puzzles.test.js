import test from 'node:test';
import assert from 'node:assert/strict';
import { Rings, Teeth, Knocks, Tiles } from '../js/puzzles.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const eachSeed = fn => { for (let s = 0; s < 500; s++) fn(seeded(s)); };

test('rings start unsolved and can be solved from the outside in', () => eachSeed(rng => {
  const r = new Rings(rng);
  assert.equal(r.solved, false);
  for (let i = 0; i < 4; i++) while (r.notch(i) !== 0) r.press(i);
  assert.equal(r.solved, true);
}));

test('teeth start unsolved and some set of pulls solves them', () => eachSeed(rng => {
  const start = new Teeth(rng);
  assert.equal(start.solved, false);
  const solvable = Array.from({ length: 64 }, (_, mask) => mask).some(mask => {
    const t = new Teeth(rng);
    t.out = [...start.out];
    for (let i = 0; i < 6; i++) if (mask & (1 << i)) t.press(i);
    return t.solved;
  });
  assert.ok(solvable);
}));

test('knocks accept the right answer', () => eachSeed(rng => {
  const k = new Knocks(rng);
  const results = [];
  while (!k.solved) results.push(k.press(k.sequence[k.at]));
  assert.equal(results.length, 12);
  assert.equal(results.filter(r => r === 'round').length, 2);
  assert.equal(results.at(-1), 'solved');
}));

test('a wrong knock restarts the round but keeps earlier rounds', () => {
  const k = new Knocks(seeded(1));
  k.rounds[0].forEach(p => k.press(p));
  k.press(k.sequence[0]);
  assert.equal(k.press((k.sequence[1] + 1) % 4), 'wrong');
  assert.equal(k.at, 0);
  assert.equal(k.round, 1);
});

test('tiles start unsolved, in a position that can be solved', () => eachSeed(rng => {
  const t = new Tiles(rng);
  assert.equal(t.solved, false);
  const order = t.cells.filter(c => c !== Tiles.GAP);
  let inversions = 0;
  order.forEach((a, i) => order.slice(i + 1).forEach(b => { if (a > b) inversions++; }));
  assert.equal(inversions % 2, 0);
}));

test('only tiles beside the gap move', () => {
  const t = new Tiles(seeded(3));
  t.cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  assert.equal(t.press(0), false);
  assert.equal(t.press(8), false);
  assert.equal(t.press(7), true);
  assert.deepEqual(t.cells, [0, 1, 2, 3, 4, 5, 6, 8, 7]);
});
