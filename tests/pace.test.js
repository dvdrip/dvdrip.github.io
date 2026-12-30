import test from 'node:test';
import assert from 'node:assert/strict';
import { pace } from '../js/pace.js';

const run = (step, frames, seconds) => { let q; for (let i = 0; i < frames; i++) q = step(seconds); return q; };

test('one slow moment changes nothing, and neither does a pause', () => {
  const step = pace();
  assert.equal(run(step, 45, 0.04), 1);
  assert.equal(run(step, 45, 0.0167), 1);
  assert.equal(run(step, 200, 1), 1);
  assert.equal(run(pace(), 900, 0.020), 1, '50 Hz screens are not slow');
});
test('it goes soft when frames stay late, and sharp again once they are not', () => {
  const step = pace();
  assert.equal(run(step, 900, 0.04), 0.5);
  assert.equal(run(step, 60 * 15, 0.0167), 1, 'within 15 seconds');
});
test('slow spells far apart do not add up', () => {
  const step = pace();
  for (let i = 0; i < 10; i++) { run(step, 90, 0.033); assert.equal(run(step, 60 * 10, 0.0167), 1, `after spell ${i + 1}`); }
});
test('it tries again less and less often on a computer that cannot keep up', () => {
  const step = pace();
  let raised = 0, last = 1;
  for (let i = 0; i < 60 * 600; i++) { const q = step(last > 0.8 ? 0.03 : 0.0167); if (q > last) raised++; last = q; }
  assert.ok(raised >= 3 && raised < 15, `raised ${raised} times in ten minutes`);
});
