import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

test('every script is checked before the map opens', async () => {
  const start = await readFile(new URL('../js/start.js', import.meta.url), 'utf8');
  const listed = start.match(/FILES = \[(.*?)\]/)[1].match(/\w+/g).sort();
  const there = (await readdir(new URL('../js/', import.meta.url))).map(f => f.replace('.js', '')).filter(f => f !== 'start').sort();
  assert.deepEqual(listed, there);
});
