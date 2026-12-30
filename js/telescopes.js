// Space telescopes: what they are, and where each one is at a given moment.
// Those close to Earth follow orbit elements, refreshed daily by CelesTrak. The rest come from JPL position tables.
import { times, product, transpose, siderealAngle, centuries, precession, EQ_TO_GAL, ECL_TO_GAL } from './sky.js';

export const KM = 1.0570008e-13;   // light-years
const RAD = Math.PI / 180, MU = 398600.4418, EARTH = 6378.137, J2 = 1.08262668e-3, DAY = 86400;

export const TELESCOPES = [
  { id: 'hubble', name: 'Hubble', number: 20580, low: true,
    text: 'Circling us since 1990, about 15 times a day. Astronauts visited five times to repair and upgrade it.' },
  { id: 'webb', name: 'Webb', text: 'The biggest mirror in space, 6.5 metres wide. It hides behind a sunshield the size of a tennis court to stay cold enough to see heat from the first galaxies.' },
  { id: 'roman', name: 'Roman', text: 'Launched in August 2026. Its mirror is as wide as Hubble’s, but each picture covers at least 100 times more sky.' },
  { id: 'euclid', name: 'Euclid', text: 'It is mapping galaxies across a third of the sky to find out what dark matter and dark energy are doing.' },
  { id: 'chandra', name: 'Chandra', number: 25867,
    text: 'It sees X-rays from exploded stars and the surroundings of black holes. Its long orbit takes it a third of the way to the Moon.' },
  { id: 'xmm', name: 'XMM-Newton', number: 25989, text: 'Europe’s X-ray telescope, up there since 1999. It takes two days to go round, most of it far from Earth.' },
  { id: 'fermi', name: 'Fermi', number: 33053, low: true, text: 'It watches the whole sky for gamma rays, the most energetic light there is, every three hours.' },
  { id: 'tess', name: 'TESS', text: 'It looks for planets around nearby stars by catching the tiny dip in light when one passes in front. It goes round Earth twice for every trip of the Moon.' },
];

// Position in km from the Earth's centre, along the equator and north of that day.
// Good to a few tens of km for a few days either side of the elements' date.
export function alongOrbit(e, date) {
  const t = (date - Date.parse(`${e.EPOCH}Z`)) / 1000, n = e.MEAN_MOTION * 2 * Math.PI / DAY, ecc = e.ECCENTRICITY, tilt = e.INCLINATION * RAD;
  const a = Math.cbrt(MU / (n * n)), pull = 1.5 * J2 * (EARTH / (a * (1 - ecc * ecc))) ** 2 * n;   // the Earth's bulge slowly turns the orbit
  const node = e.RA_OF_ASC_NODE * RAD - pull * Math.cos(tilt) * t;
  const low = e.ARG_OF_PERICENTER * RAD + pull * (2 - 2.5 * Math.sin(tilt) ** 2) * t;
  const M = (e.MEAN_ANOMALY * RAD + n * t + e.MEAN_MOTION_DOT * 2 * Math.PI * (t / DAY) ** 2) % (2 * Math.PI);
  let E = M + ecc * Math.sin(M);
  for (let i = 0; i < 12; i++) E -= (E - ecc * Math.sin(E) - M) / (1 - ecc * Math.cos(E));
  const x = a * (Math.cos(E) - ecc), y = a * Math.sqrt(1 - ecc * ecc) * Math.sin(E);
  const cl = Math.cos(low), sl = Math.sin(low), cn = Math.cos(node), sn = Math.sin(node), ct = Math.cos(tilt), st = Math.sin(tilt);
  const u = x * cl - y * sl, v = x * sl + y * cl;
  return [u * cn - v * ct * sn, u * sn + v * ct * cn, v * st];
}
export const orbitSeconds = e => DAY / e.MEAN_MOTION;

// Position in km from a table of evenly spaced points, or null outside it.
export function fromTable({ start, step, km, au }, date) {
  km ??= au;
  const at = (date - Date.parse(start)) / 86400000 / step, i = Math.floor(at), last = km.length / 3 - 1;
  if (!(at >= 0) || at > last) return null;
  const f = at - i, p = k => { const c = Math.min(last, Math.max(0, k)) * 3; return [km[c], km[c + 1], km[c + 2]]; };
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return b.map((v, j) => v + 0.5 * f * (c[j] - a[j] + f * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + f * (3 * (v - c[j]) + d[j] - a[j]))));
}

// Everything the map needs, from the saved data and fresher orbits when they arrive.
export function tracker({ orbits, tables, probes = {} }) {
  const orbit = Object.fromEntries(orbits.map(o => [o.NORAD_CAT_ID, o]));
  const toGal = date => product(EQ_TO_GAL, transpose(precession(date)));
  const at = (scope, date) => {
    if (!scope.number) { const p = tables[scope.id] ? fromTable(tables[scope.id], date) : null; return p && times(ECL_TO_GAL, p); }
    return orbit[scope.number] ? times(toGal(date), alongOrbit(orbit[scope.number], date)) : null;
  };
  return {
    at,
    refresh(list, now = Date.now()) {
      for (const o of list) if (usable(o, now) && orbit[o.NORAD_CAT_ID] && Date.parse(`${o.EPOCH}Z`) > Date.parse(`${orbit[o.NORAD_CAT_ID].EPOCH}Z`)) orbit[o.NORAD_CAT_ID] = o;
    },
    // How old the orbit is, in days
    age: (scope, date) => orbit[scope.number] ? Math.max(0, (date - Date.parse(`${orbit[scope.number].EPOCH}Z`)) / 86400000) : 0,
    // A probe's place, in Earth-Sun distances from the Sun, and the way it went
    probe: (id, date) => { const p = probes[id] && fromTable(probes[id], date); return p ? times(ECL_TO_GAL, p) : null; },
    trail(id, date) {
      const { start, step, au } = probes[id], n = Math.min(au.length / 3, Math.ceil((date - Date.parse(start)) / DAY / 1000 / step));
      const way = Array.from({ length: Math.max(0, n) }, (_, i) => times(ECL_TO_GAL, au.slice(i * 3, i * 3 + 3))), now = this.probe(id, date);
      return now ? [...way, now] : way;
    },
    // Whether the date falls where the table was bridged by hand
    rough: (scope, date) => !!tables[scope.id]?.rough?.some(([a, b]) => date > Date.parse(a) && date < Date.parse(b)),
    // One trip round, as points in km from Earth. The far ones are shown as they move against the Sun and Earth, or it would only be a circle round the Sun.
    path(scope, date, sunward, steps = 240) {
      if (scope.number && !orbit[scope.number]) return [];
      if (scope.number || scope.id === 'tess') {
        const long = scope.number ? orbitSeconds(orbit[scope.number]) * 1000 : 13.7 * 86400000;
        return Array.from({ length: steps + 1 }, (_, i) => at(scope, new Date(+date - long * (1 - i / steps)))).filter(Boolean);
      }
      const back = transpose(ECL_TO_GAL), angle = d => { const v = times(back, sunward(d)); return Math.atan2(v[1], v[0]); }, now = angle(date);
      return Array.from({ length: steps + 1 }, (_, i) => new Date(+date - 178 * 86400000 * (1 - i / steps))).map(d => {
        const p = at(scope, d);
        if (!p) return null;
        const [x, y, z] = times(back, p), t = now - angle(d);
        return times(ECL_TO_GAL, [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z]);
      }).filter(Boolean);
    },
  };
}
// Only numbers in a sensible range get in, whatever the other site sends.
export function usable(o, now = Date.now()) {
  const inside = (k, a, b) => Number.isFinite(o?.[k]) && o[k] >= a && o[k] <= b;
  return !!o && Date.parse(`${o.EPOCH}Z`) < now + 3 * 86400000 && inside('MEAN_MOTION', 0.01, 17) && inside('ECCENTRICITY', 0, 0.95) && inside('INCLINATION', 0, 180)
    && inside('RA_OF_ASC_NODE', 0, 360) && inside('ARG_OF_PERICENTER', 0, 360) && inside('MEAN_ANOMALY', 0, 360) && inside('MEAN_MOTION_DOT', -1, 1);
}

// Latitude and longitude of the ground straight below, in degrees, and the height in km
export function below(gal, date) {
  const v = times(product(precession(date), transpose(EQ_TO_GAL)), gal), r = Math.hypot(...v);
  const east = (Math.atan2(v[1], v[0]) / RAD - siderealAngle(date) + 540 + 360) % 360 - 180;
  return { lat: Math.asin(v[2] / r) / RAD, lon: (east + 540) % 360 - 180, up: r - EARTH + 21.4 * (v[2] / r) ** 2 };
}
// How far a probe is from Earth, both in Earth-Sun distances from the Sun
export function farOff(probe, earth) {
  if (!probe) return 'No position right now';
  const au = Math.hypot(...probe.map((v, i) => v - earth[i])), minutes = Math.round(au * 499.004784 / 60);
  return `${(au * 0.1495978707).toFixed(2)} billion kilometres away. Light takes ${Math.floor(minutes / 60)} hours ${minutes % 60} minutes`;
}
const round = n => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} million` : n >= 10000 ? (Math.round(n / 1000) * 1000).toLocaleString('en-US') : Math.round(n).toLocaleString('en-US'));
export function whereabouts(scope, gal, date) {
  if (!gal) return 'No position right now';
  const { lat, lon, up } = below(gal, date);
  if (!scope.low) return `${round(up)} kilometres away`;
  return `${round(up)} kilometres above ${Math.abs(lat).toFixed(0)}° ${lat < 0 ? 'south' : 'north'}, ${Math.abs(lon).toFixed(0)}° ${lon < 0 ? 'west' : 'east'}`;
}
