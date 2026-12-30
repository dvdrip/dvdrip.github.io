// Downloads the catalogues and writes the small files in data/. Only needed to rebuild them:
//   node tools/build-data.js
import { writeFile, mkdir } from 'node:fs/promises';
import { fromEquatorial, comoving } from '../js/sky.js';

const TAP = 'https://heasarc.gsfc.nasa.gov/xamin/vo/tap/sync';
const EARTH = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/';
const out = new URL('../data/', import.meta.url);

// HEASARC answers with a VOTable whose rows are packed as base64.
async function query(sql) {
  const url = `${TAP}?${new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', MAXREC: '400000', QUERY: sql })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  const xml = await res.text();
  const stream = xml.match(/<STREAM[^>]*>([\s\S]*?)<\/STREAM>/);
  if (!res.ok || !stream || /value="ERROR"/.test(xml)) throw new Error(`Query failed: ${sql}\n${xml.slice(0, 600)}`);
  if (/value="OVERFLOW"/.test(xml)) throw new Error(`Too many rows: ${sql}`);
  const fields = [...xml.matchAll(/<FIELD[^>]*>/g)].map(([f]) => ({
    name: f.match(/name="([^"]*)"/)[1], type: f.match(/datatype="([^"]*)"/)[1], size: f.match(/arraysize="([^"]*)"/)?.[1],
  }));
  const b = Buffer.from(stream[1], 'base64'), rows = [];
  const read = { double: [8, 'readDoubleBE'], float: [4, 'readFloatBE'], int: [4, 'readInt32BE'], short: [2, 'readInt16BE'], long: [8, 'readBigInt64BE'] };
  if (!fields.length) throw new Error(`No columns in the answer: ${sql}`);
  for (let at = 0; at < b.length;) {
    const row = {}, start = at;
    for (const f of fields) {
      if (f.type === 'char') {
        let n = parseInt(f.size ?? '1', 10);
        if (f.size?.includes('*')) { n = b.readInt32BE(at); at += 4; }
        if (!(n >= 0 && at + n <= b.length)) throw new Error(`Bad text length at byte ${at}: ${sql}`);
        row[f.name] = b.toString('latin1', at, at + n).replace(/\0.*$/, '').trim();
        at += n;
      } else {
        const [n, fn] = read[f.type];
        row[f.name] = Number(b[fn](at));
        at += n;
      }
    }
    if (at <= start) throw new Error(`Empty row at byte ${at}: ${sql}`);
    rows.push(row);
  }
  console.log(rows.length, sql);
  return rows;
}

// Eight bytes a point: x, y, z as 16-bit steps out to `reach`, then two spare bytes.
function pack(points, reach) {
  const b = Buffer.alloc(points.length * 8);
  points.forEach((p, i) => {
    p.at.forEach((v, k) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v / reach * 32767))), i * 8 + k * 2));
    b.writeUInt8(Math.max(0, Math.min(255, Math.round(p.a))), i * 8 + 6);
    b.writeUInt8(Math.max(0, Math.min(255, Math.round(p.b))), i * 8 + 7);
  });
  return b;
}
const save = async (name, data) => { await writeFile(new URL(name, out), data); console.log(name, data.length, 'bytes'); };
const good = Number.isFinite;

await mkdir(out, { recursive: true });
const jobs = [];

// Stars you can see without a telescope, plus everything well measured within 100 light-years.
// Sixteen bytes each: x, y, z in light-years as floats, absolute magnitude x100, colour x1000.
jobs.push((async () => {
  const rows = await query('SELECT hip_number, ra, dec, vmag, parallax, parallax_error, bv_color FROM hipparcos WHERE vmag <= 6.5 OR parallax >= 32.6');
  const stars = [], index = {};
  for (const s of rows) {
    if (!good(s.vmag) || !good(s.ra)) continue;
    const measured = good(s.parallax) && s.parallax > 0 && s.parallax_error < s.parallax * 0.3;
    if (!measured && s.vmag > 6.5) continue;
    const plx = Math.max(1, good(s.parallax) ? s.parallax : 1), d = 3261.56 / plx;
    index[s.hip_number] = stars.length;
    stars.push({ at: fromEquatorial(s.ra, s.dec, d), M: s.vmag + 5 - 5 * Math.log10(1000 / plx), bv: good(s.bv_color) ? s.bv_color : 0.6 });
  }
  const b = Buffer.alloc(stars.length * 16);
  stars.forEach((s, i) => {
    s.at.forEach((v, k) => b.writeFloatLE(v, i * 16 + k * 4));
    b.writeInt16LE(Math.round(s.M * 100), i * 16 + 12);
    b.writeInt16LE(Math.round(s.bv * 1000), i * 16 + 14);
  });
  await save('stars.bin', b);
  const named = { sirius: 32349, vega: 91262, betelgeuse: 27989, polaris: 11767, alphacen: 71683, proxima: 70890, barnard: 87937, arcturus: 69673, procyon: 37279, altair: 97649, fomalhaut: 113368, taucet: 8102, epseri: 16537, pollux: 37826 };
  await save('named.json', JSON.stringify(Object.fromEntries(Object.entries(named).map(([k, hip]) => {
    if (!(hip in index)) throw new Error(`HIP ${hip} is missing`);
    return [k, stars[index[hip]].at.map(v => +v.toFixed(4))];
  })), null, 1));
})());

// Galaxies with a measured distance, within about 36 million light-years.
jobs.push((async () => {
  const rows = await query('SELECT name, ra, dec, distance, linear_diameter, abs_bmag, morph_type FROM neargalcat');
  const list = rows.filter(g => good(g.distance) && g.distance > 0 && !/^(milky|mw)/i.test(g.name)).map(g => [
    g.name, ...fromEquatorial(g.ra, g.dec, g.distance * 3.26156e6).map(Math.round),
    good(g.linear_diameter) ? Math.round(g.linear_diameter * 3261.56) : 3000, good(g.abs_bmag) ? +g.abs_bmag.toFixed(1) : -9, good(g.morph_type) ? g.morph_type : 10,
  ]);
  await save('nearby.json', '[\n' + list.map(g => JSON.stringify(g)).join(',\n') + '\n]\n');
})());

// 2MASS Redshift Survey. Redshift gives distance, but galaxies inside a cluster also move about,
// which smears each cluster into a streak pointing at us. Members found by linking close
// neighbours are pulled back to the cluster's average distance.
jobs.push((async () => {
  const rows = await query('SELECT ra, dec, lii, bii, ks_mag_0, radial_velocity, morph_type FROM twomassrsc WHERE radial_velocity > 0');
  const rad = Math.PI / 180, gal = [];
  for (const g of rows) {
    const cl = Math.cos(g.bii * rad), u = [cl * Math.cos(g.lii * rad), cl * Math.sin(g.lii * rad), Math.sin(g.bii * rad)];
    const v = g.radial_velocity + 300 * u[1];                 // velocity relative to the Local Group
    if (v < 800 || v > 21000) continue;                       // nearer ones come from the list above
    gal.push({ u, v, k: g.ks_mag_0, type: parseInt(g.morph_type, 10), parent: gal.length });
  }
  const root = i => { while (gal[i].parent !== i) i = gal[i].parent = gal[gal[i].parent].parent; return i; };
  const cells = new Map(), size = 0.06, key = u => u.map(c => Math.floor(c / size)).join();
  gal.forEach((g, i) => { const k = key(g.u); cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); });
  gal.forEach((g, i) => {
    const c = g.u.map(x => Math.floor(x / size));
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) {
      for (const j of cells.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) {
        if (j >= i) continue;
        const h = gal[j], v = (g.v + h.v) / 2, dv = Math.abs(g.v - h.v);
        const apart = Math.hypot(g.u[0] - h.u[0], g.u[1] - h.u[1], g.u[2] - h.u[2]) * v / 67.7;
        if (dv < 450 && apart < 0.45 * Math.max(1, (v / 5000) ** 0.7)) gal[root(i)].parent = root(j);
      }
    }
  });
  const groups = new Map();
  gal.forEach((g, i) => { const r = root(i); groups.has(r) ? groups.get(r).push(g) : groups.set(r, [g]); });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const m of groups.values()) {
    if (m.length < 3) continue;
    const mean = m.reduce((s, g) => s + g.v, 0) / m.length, c = [0, 1, 2].map(k => m.reduce((s, g) => s + g.u[k], 0) / m.length);
    const wide = Math.sqrt(m.reduce((s, g) => s + g.u.reduce((t, x, k) => t + (x - c[k]) ** 2, 0), 0) / m.length / 2);
    for (const g of m) g.v = mean * (1 + wide * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()));
  }
  const points = gal.map(g => {
    const d = comoving(g.v / 299792.458), M = g.k - 5 * Math.log10(d / 3.26156) + 5;
    return { at: g.u.map(x => x * d), a: (-M - 18) / 9 * 255, b: g.type >= 0 && g.type <= 9 ? 160 : 40 };   // b: spiral or not
  });
  console.log('largest groups', [...groups.values()].map(m => m.length).sort((a, b) => b - a).slice(0, 6).join(' '));
  await save('galaxies.bin', pack(points, 1.05e9));
})());

// Quasars, from the Million Quasars catalogue. A steady one-in-n sample.
jobs.push((async () => {
  // In slices, because the archive limits the size of each answer.
  const edges = [0.2, 0.7, 1.1, 1.5, 1.9, 2.3, 9];
  const rows = (await Promise.all(edges.slice(1).map((to, k) => query(
    `SELECT ra, dec, redshift, rmag FROM milliquas WHERE redshift > ${edges[k]} AND redshift <= ${to} AND rmag > 10 AND rmag < 19.4 AND broad_type LIKE 'Q%'`)))).flat();
  const n = Math.max(1, rows.length / 45000);
  let due = 0;
  const points = rows.sort((a, b) => a.ra - b.ra || a.dec - b.dec).filter(() => (due += 1) >= n && ((due -= n), true))
    .map(q => ({ at: fromEquatorial(q.ra, q.dec, comoving(q.redshift)), a: (20 - q.rmag) / 6 * 255, b: q.redshift / 7 * 255 }));
  await save('quasars.bin', pack(points, 4.7e10));
})());

// Coastlines and towns.
jobs.push((async () => {
  const get = async f => { const r = await fetch(EARTH + f, { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error(`${r.status} ${f}`); return r.json(); };
  const [land, ice, towns] = await Promise.all([get('ne_50m_land.geojson'), get('ne_50m_glaciated_areas.geojson'), get('ne_50m_populated_places_simple.geojson')]);
  const rings = (geo, small) => geo.features.flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat())
    .map(r => {
      const pts = [];
      for (const [x, y] of r) { const p = [Math.round(x * 10), Math.round(y * 10)], q = pts.at(-1); if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p); }
      return pts;
    }).filter(r => r.length > small).map(r => r.flat());
  await save('earth.json', JSON.stringify({
    land: rings(land, 4), ice: rings(ice, 6),
    towns: towns.features.map(f => [Math.round(f.geometry.coordinates[0] * 10), Math.round(f.geometry.coordinates[1] * 10), Math.round(Math.log10(Math.max(1000, f.properties.pop_max)) * 10)]),
  }));
})());

await Promise.all(jobs);
