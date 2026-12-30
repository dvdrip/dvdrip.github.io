// Writes data/telescopes.json: today's orbits from CelesTrak and position tables from JPL Horizons, for telescopes and probes. Run it now and then:
//   node tools/build-telescopes.js
import { writeFile } from 'node:fs/promises';
import { TELESCOPES, usable } from '../js/telescopes.js';
import { mend } from './mend.js';

const get = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
const numbers = TELESCOPES.map(t => t.number).filter(Boolean);
const all = await (await get('https://celestrak.org/NORAD/elements/gp.php?GROUP=science&FORMAT=json')).json();
const keep = ['NORAD_CAT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'MEAN_MOTION_DOT'];
const orbits = all.filter(o => numbers.includes(o.NORAD_CAT_ID)).map(o => Object.fromEntries(keep.map(k => [k, o[k]])));
if (orbits.length !== numbers.length || !orbits.every(o => usable(o))) throw new Error('An orbit is missing or odd');

// Horizons code, days between points, days of history for the trail
const FAR = { webb: [-170, 4, 192], roman: [-211, 4, 92], euclid: [-680, 4, 192], tess: [-95, 1 / 3, 20] };
const tables = {}, day = d => new Date(d).toISOString().slice(0, 10), DAY = 86400000;

for (const [id, [code, step, back]] of Object.entries(FAR)) {   // one at a time, as JPL asks
  const start = day(Date.now() - back * DAY);
  const ask = async stop => { const q = new URLSearchParams({ format: 'text', COMMAND: `'${code}'`, OBJ_DATA: "'NO'", EPHEM_TYPE: "'VECTORS'", CENTER: "'500@399'", START_TIME: `'${start}'`, STOP_TIME: `'${stop}'`,
    STEP_SIZE: `'${Math.min(24, Math.round(step * 24))}h'`, VEC_TABLE: "'1'", REF_PLANE: "'ECLIPTIC'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'" });
    return (await get(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)).text(); };
  // Two years ahead, or up to a day before the forecast ends
  let text = await ask(day(Date.now() + 730 * DAY));
  const end = text.match(/No ephemeris for target .* after A\.D\. (\d{4}-\w{3}-\d\d)/)?.[1];
  if (end) text = await ask(day(Date.parse(`${end} UTC`) - DAY));
  const rows = text.split('$$SOE')[1]?.split('$$EOE')[0].trim().split('\n');
  if (!rows) throw new Error(`${id}: ${text.slice(0, 400)}`);
  const { out, holes, spans } = mend(rows.map(r => r.split(',').slice(2, 5).map(Number))), every = Math.max(1, step);
  if (holes > 40) throw new Error(`${id}: ${holes} days missing`);
  tables[id] = { start: `${start}T00:00Z`, step, rough: spans.map(s => s.map(i => day(Date.parse(start) + i * Math.min(1, step) * DAY))), km: out.filter((_, i) => i % every === 0).flatMap(p => p.map(v => Math.round(v / 10) * 10)) };
  console.log(id, 'until', day(Date.parse(start) + (rows.length - 1) * Math.min(1, step) * DAY), holes, 'bridged');
}
// The probes, from the Sun this time: the whole way since launch, and four years ahead
const probes = {};
for (const [id, [code, start]] of Object.entries({ voyager1: [-31, '1977-09-06'], voyager2: [-32, '1977-08-21'], newhorizons: [-98, '2006-01-20'] })) {
  const q = new URLSearchParams({ format: 'text', COMMAND: `'${code}'`, OBJ_DATA: "'NO'", EPHEM_TYPE: "'VECTORS'", CENTER: "'500@10'", START_TIME: `'${start}'`, STOP_TIME: `'${day(Date.now() + 1460 * DAY)}'`,
    STEP_SIZE: "'20d'", VEC_TABLE: "'1'", REF_PLANE: "'ECLIPTIC'", OUT_UNITS: "'AU-D'", CSV_FORMAT: "'YES'" });
  const text = await (await get(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)).text(), rows = text.split('$$SOE')[1]?.split('$$EOE')[0].trim().split('\n');
  if (!rows) throw new Error(`${id}: ${text.slice(0, 400)}`);
  const { out, holes } = mend(rows.map(r => r.split(',').slice(2, 5).map(v => v * 149597870.7)));
  if (holes) throw new Error(`${id} has a hole`);
  probes[id] = { start: `${start}T00:00Z`, step: 20, au: out.flatMap(p => p.map(v => +(v / 149597870.7).toFixed(3))) };
  console.log(id, rows.length, 'points');
}
await writeFile(new URL('../data/telescopes.json', import.meta.url), JSON.stringify({ orbits, tables, probes }));
