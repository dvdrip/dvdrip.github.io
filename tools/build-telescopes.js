// Writes data/telescopes.json: today's orbits from CelesTrak and position tables from JPL Horizons. Run it now and then:
//   node tools/build-telescopes.js
import { writeFile } from 'node:fs/promises';
import { TELESCOPES, usable } from '../js/telescopes.js';

const get = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
const numbers = TELESCOPES.map(t => t.number).filter(Boolean);
const all = await (await get('https://celestrak.org/NORAD/elements/gp.php?GROUP=science&FORMAT=json')).json();
const keep = ['NORAD_CAT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'MEAN_MOTION_DOT'];
const orbits = all.filter(o => numbers.includes(o.NORAD_CAT_ID)).map(o => Object.fromEntries(keep.map(k => [k, o[k]])));
if (orbits.length !== numbers.length || !orbits.every(usable)) throw new Error('An orbit is missing or odd');

// Horizons code, days between points, last day it knows about, days of history for the trail
const FAR = { webb: [-170, 4, '2028-12-18', 192], roman: [-211, 4, '2028-12-18', 92], euclid: [-680, 4, '2028-12-18', 192], tess: [-95, 1 / 3, '2028-06-20', 20] };
const tables = {};

// Horizons sometimes has a hole between two predictions, where a craft stands still or sits at zero.
// Bridge it with a smooth curve from the good points either side.
export function mend(rows) {
  const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const odd = rows.map((p, i) => !p.every(Number.isFinite) || far(p, [0, 0, 0]) < 7000 || (i > 0 && far(p, rows[i - 1]) < 50));
  const bad = odd.map((_, i) => odd[i - 1] || odd[i] || odd[i + 1]);   // the ones next to a hole can be half wrong
  const out = rows.map(p => [...p]);
  let holes = 0;
  for (let i = 0; i < rows.length; i++) {
    if (!bad[i]) continue;
    let j = i; while (bad[j]) j++;
    const a = i - 1, n = j - a;
    if (i < 2 || j > rows.length - 2 || bad[j + 1] || bad[a - 1]) throw new Error('A hole too close to an end or to another');
    for (let k = i; k < j; k++) {
      const t = (k - a) / n, u = 1 - t;
      out[k] = rows[a].map((v, c) => (1 + 2 * t) * u * u * v + t * u * u * n * (v - rows[a - 1][c]) + t * t * (3 - 2 * t) * rows[j][c] - t * t * u * n * (rows[j + 1][c] - rows[j][c]));
    }
    holes += j - i;
    i = j;
  }
  return { out, holes };
}
for (const [id, [code, step, stop, back]] of Object.entries(FAR)) {   // one at a time, as JPL asks
  const start = new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
  const q = new URLSearchParams({ format: 'text', COMMAND: `'${code}'`, OBJ_DATA: "'NO'", EPHEM_TYPE: "'VECTORS'", CENTER: "'500@399'", START_TIME: `'${start}'`, STOP_TIME: `'${stop}'`,
    STEP_SIZE: `'${Math.min(24, Math.round(step * 24))}h'`, VEC_TABLE: "'1'", REF_PLANE: "'ECLIPTIC'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'" });
  const text = await (await get(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)).text(), rows = text.split('$$SOE')[1]?.split('$$EOE')[0].trim().split('\n');
  if (!rows) throw new Error(`${id}: ${text.slice(0, 400)}`);
  const { out, holes } = mend(rows.map(r => r.split(',').slice(2, 5).map(Number))), every = Math.max(1, step);
  if (holes > 40) throw new Error(`${id}: ${holes} days missing`);
  tables[id] = { start: `${start}T00:00Z`, step, km: out.filter((_, i) => i % every === 0).flatMap(p => p.map(v => Math.round(v / 10) * 10)) };
  console.log(id, rows.length, 'points,', holes, 'bridged');
}
await writeFile(new URL('../data/telescopes.json', import.meta.url), JSON.stringify({ orbits, tables }));
