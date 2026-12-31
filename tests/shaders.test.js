import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// What is between the brackets of each smoothstep, split at its own commas
function* fades(code) {
  for (const { index } of code.matchAll(/smoothstep\(/g)) {
    const parts = [''];
    for (let i = index + 11, deep = 0; deep || code[i] !== ')'; i++) {
      if (code[i] === '(') deep++; else if (code[i] === ')') deep--;
      if (code[i] === ',' && !deep) parts.push(''); else parts[parts.length - 1] += code[i];
    }
    yield { line: code.slice(0, index).split('\n').length, parts: parts.map(p => p.trim()) };
  }
}

test('every fade names its low edge first, since graphics chips may differ on the other order', async () => {
  let seen = 0;
  for (const name of ['shaders', 'turtle']) {
    const code = await readFile(new URL(`../js/${name}.js`, import.meta.url), 'utf8');
    for (const { line, parts: [low, high] } of fades(code)) {
      seen++;
      if (high === '0.0') assert.ok(+low < 0, `js/${name}.js:${line}`);
      else if (!isNaN(low) && !isNaN(high)) assert.ok(+low < +high, `js/${name}.js:${line}`);
    }
  }
  assert.ok(seen > 40);
});
