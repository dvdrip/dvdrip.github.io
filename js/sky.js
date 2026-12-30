// Where things are. Positions are in light-years, in galactic coordinates:
// x points at the centre of the Milky Way, y the way the Sun orbits, z to galactic north.

export const AU = 1.58125e-5;            // light-years
export const EARTH_RADIUS = 6.7343e-10;  // light-years (6,371 km)
export const MOON_RADIUS = 1.8365e-10;   // light-years (1,737 km)
export const SUN_RADIUS = 7.3535e-8;     // light-years (695,700 km)
export const TO_CENTRE = 26700;          // light-years from the Sun to the centre of the galaxy

const RAD = Math.PI / 180, sin = d => Math.sin(d * RAD), cos = d => Math.cos(d * RAD);

// Equatorial (J2000) to galactic, from the Hipparcos catalogue definition. Rows of the matrix.
export const EQ_TO_GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.4448296300, 0.7469822445],
  [-0.8676661490, -0.1980763734, 0.4559837762],
];
const TILT = 23.43928;
export const ECL_TO_EQ = [[1, 0, 0], [0, cos(TILT), -sin(TILT)], [0, sin(TILT), cos(TILT)]];

export const times = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
export const product = (a, b) => a.map(r => [0, 1, 2].map(c => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c]));
export const transpose = m => [0, 1, 2].map(c => [m[0][c], m[1][c], m[2][c]]);
export const ECL_TO_GAL = product(EQ_TO_GAL, ECL_TO_EQ);
export const GAL_TO_EQ = transpose(EQ_TO_GAL);

export const polar = (lon, lat, r = 1) => [r * cos(lat) * cos(lon), r * cos(lat) * sin(lon), r * sin(lat)];
export const fromEquatorial = (ra, dec, r) => times(EQ_TO_GAL, polar(ra, dec, r));

export const centuries = date => (date / 86400000 + 2440587.5 - 2451545) / 36525;

// Keplerian elements and their change per century, 1800 to 2050, from
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// a (AU), e, inclination, mean longitude, longitude of perihelion, longitude of the node
const ELEMENTS = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
  Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars: [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  Uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  Neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};
export const PLANETS = Object.keys(ELEMENTS);

function onOrbit([a, e, i, , peri, node], eccentric) {
  const x = a * (Math.cos(eccentric) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(eccentric), w = peri - node;
  return [
    (cos(w) * cos(node) - sin(w) * sin(node) * cos(i)) * x + (-sin(w) * cos(node) - cos(w) * sin(node) * cos(i)) * y,
    (cos(w) * sin(node) + sin(w) * cos(node) * cos(i)) * x + (-sin(w) * sin(node) + cos(w) * cos(node) * cos(i)) * y,
    sin(w) * sin(i) * x + cos(w) * sin(i) * y,
  ];
}
const elementsAt = (name, T) => ELEMENTS[name][0].map((v, k) => v + ELEMENTS[name][1][k] * T);

// Position from the Sun in AU, in the plane of Earth's orbit (ecliptic J2000).
export function planet(name, date) {
  const el = elementsAt(name, centuries(date)), M = (((el[3] - el[4]) % 360) + 360) % 360 * RAD;
  let E = M;
  for (let n = 0; n < 12; n++) E -= (E - el[1] * Math.sin(E) - M) / (1 - el[1] * Math.cos(E));
  return onOrbit(el, E);
}
export function orbit(name, date, steps = 256) {
  const el = elementsAt(name, centuries(date));
  return Array.from({ length: steps }, (_, k) => onOrbit(el, k / steps * 2 * Math.PI));
}

// The Moon from the centre of the Earth, in AU, ecliptic. Low precision series from the
// Astronomical Almanac, good to about a third of a degree.
export function moon(date) {
  const T = centuries(date);
  const lon = 218.32 + 481267.881 * T + 6.29 * sin(135.0 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T)
    + 0.66 * sin(235.7 + 890534.22 * T) + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
  const lat = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
  const parallax = 0.9508 + 0.0518 * cos(135.0 + 477198.87 * T) + 0.0095 * cos(259.3 - 413335.36 * T) + 0.0078 * cos(235.7 + 890534.22 * T) + 0.0028 * cos(269.9 + 954397.74 * T);
  return polar(lon - 1.397 * T, lat, 6378.14 / sin(parallax) / 149597870.7);
}

// How far the Earth has turned: the sky longitude above Greenwich, in degrees.
export const siderealAngle = date => ((280.46061837 + 360.98564736629 * centuries(date) * 36525) % 360 + 360) % 360;

// The Earth's axis wobbles slowly. Turns J2000 directions into ones along that day's equator.
export function precession(date) {
  const T = centuries(date), turn = 2306.2 * T / 3600, tip = 2004.3 * T / 3600;
  const about = a => [[cos(a), sin(a), 0], [-sin(a), cos(a), 0], [0, 0, 1]];
  return product(about(-turn), product([[cos(tip), 0, -sin(tip)], [0, 1, 0], [sin(tip), 0, cos(tip)]], about(-turn)));
}

// Turns a galactic direction into one fixed to the ground: x at 0N 0E, z at the north pole.
export function galToGround(date) {
  const a = siderealAngle(date), spin = [[cos(a), sin(a), 0], [-sin(a), cos(a), 0], [0, 0, 1]];
  return product(spin, product(precession(date), GAL_TO_EQ));
}

// Turns a galactic direction into one on the Moon's ground, given where the Moon is from Earth.
// It keeps the same face towards us, its north close to the north of our orbit.
export function galToMoon(away) {
  const unit = v => v.map(x => x / Math.hypot(...v)), front = unit(away.map(v => -v)), north = ECL_TO_GAL.map(r => r[2]);
  const lean = north.reduce((t, v, i) => t + v * front[i], 0), top = unit(north.map((v, i) => v - front[i] * lean));
  return [front, [0, 1, 2].map(i => top[(i + 1) % 3] * front[(i + 2) % 3] - top[(i + 2) % 3] * front[(i + 1) % 3]), top];
}

// Distance today, in light-years, to something seen at a redshift. Flat universe, Planck 2018 values.
export function comoving(z, H0 = 67.7, matter = 0.31) {
  const n = 200, h = z / n;
  let sum = 0;
  for (let k = 0; k <= n; k++) sum += (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) / Math.sqrt(matter * (1 + k * h) ** 3 + 1 - matter);
  return 299792.458 / H0 * sum * h / 3 * 3.26156e6;
}

// A spiral seen at the angle we see it from here: axes built from the line of sight and north on the
// sky. The side to the right of the long axis (north-west, for Andromeda) is the near one.
export function facing({ tilt, turn }, at) {
  const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const out = unit(at), pole = EQ_TO_GAL.map(r => r[2]), east = unit(cross(pole, out)), north = cross(out, east);
  const long = north.map((v, i) => v * Math.cos(turn) + east[i] * Math.sin(turn)), short = cross(out, long);
  const flat = short.map((v, i) => v * Math.cos(tilt) - out[i] * Math.sin(tilt));
  return [long, flat, cross(long, flat)];
}
