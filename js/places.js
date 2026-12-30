// The stops on the way home, and the things you can ask about along the way.
import { polar, fromEquatorial, comoving, TO_CENTRE } from './sky.js';
import { TELESCOPES } from './telescopes.js';
import { PROBES, HOLES, STARS } from './finds.js';
import { ARMS, onArm, inGalaxy, fromSun } from './shapes.js';

export const STOPS = [
  { name: 'Observable universe', size: '93 billion light-years across',
    text: 'Everything whose light has had time to reach us. The gold points are real quasars, the bright hearts of far galaxies. They make a bow tie because that is where telescopes have looked. We are in the middle only because we see equally far every way.' },
  { name: 'Laniakea', size: 'About 520 million light-years across',
    text: 'Our supercluster, tinted amber: roughly 100,000 galaxies, us among them near one edge. Every point is a real galaxy or quasar. The two empty wedges are where our own Milky Way blocks the view.' },
  { name: 'Local Group', size: 'About 10 million light-years across',
    text: 'The small family of galaxies held together by gravity. Andromeda and the Milky Way are the big two, and nearly everything else is a dwarf.' },
  { name: 'Milky Way', size: 'About 100,000 light-years across',
    text: 'Our galaxy, with a few hundred billion stars. The Sun is a bit more than halfway out from the centre and takes around 230 million years to go round once.' },
  { name: 'Nearby stars', size: 'About 30 light-years in view',
    text: 'The closest stars, in their measured places. Many of the nearest ones are too faint to see from Earth without a telescope.' },
  { name: 'Solar System', size: 'Neptune’s orbit is 9 billion kilometres across',
    text: 'The Sun and its eight planets, where they are right now. The planets are drawn far larger than they really are, or you would not see them at all.' },
  { name: 'Earth', size: '12,742 kilometres across',
    text: 'Home. Day and night are where they are at this moment, and the lights are real cities. You can come closer still.' },
];

// Not on the list of stops. You have to keep going.
export const TURTLE_STOP = { name: 'Turtle', size: 'About 480 billion light-years, nose to tail',
  text: 'It has been carrying the universe this whole time and never once complained. We made this one up, as far as anyone knows.' };

const MLY = 1e6, gal = (l, b, d) => polar(l, b, d);
const arm = (a, r) => fromSun(inGalaxy(r, onArm(a, r)));

// show: the part of the journey where the label appears. Earlier in the list wins when labels collide.
// A place is either fixed (at) or looked up while drawing (star, near, body).
export const LANDMARKS = [
  { id: 'edge', name: 'Edge of what we can see', show: [-0.3, 0.45], at: gal(100, 52, 4.62e10), size: '46 billion light-years away',
    text: 'The oldest light there is, let loose about 380,000 years after the Big Bang. There is almost certainly more universe beyond, but no light from it has reached us.' },
  { id: 'jades', name: 'JADES-GS-z14-0', show: [-0.3, 0.5], at: fromEquatorial(53.083, -27.856, comoving(14.18)), size: 'About 34 billion light-years away today',
    text: 'One of the most distant galaxies ever seen, found by the James Webb telescope. Its light set out when the universe was under 300 million years old.' },
  { id: '3c273', name: '3C 273', show: [0.45, 0.85], at: gal(289.95, 64.36, comoving(0.158)), size: 'About 2 billion light-years away',
    text: 'The first quasar ever identified, and the brightest in our sky. A good amateur telescope can pick it out.' },

  { id: 'shapley', name: 'Shapley Supercluster', show: [0.62, 1.35], at: gal(312, 30.7, 650 * MLY), size: 'About 650 million light-years away',
    text: 'The biggest crowd of galaxies in our part of the universe.' },
  { id: 'attractor', name: 'Great Attractor', show: [0.75, 1.5], at: gal(325.3, -7.2, 215 * MLY), size: 'Roughly 200 million light-years away',
    text: 'The region our whole supercluster is drifting towards. It is hard to study, because it lies behind the dust of the Milky Way.' },
  { id: 'coma', name: 'Coma Cluster', show: [0.75, 1.45], at: gal(58.1, 88, 325 * MLY), size: 'About 320 million light-years away',
    text: 'More than a thousand galaxies in one cluster. In the 1930s its galaxies were found to move too fast for the matter we can see, an early hint of dark matter.' },
  { id: 'perseus', name: 'Perseus Cluster', show: [0.75, 1.45], at: gal(150.6, -13.3, 240 * MLY), size: 'About 240 million light-years away',
    text: 'One of the heaviest things nearby. Sound waves ripple through its hot gas, far too deep for anyone to hear.' },
  { id: 'virgo', name: 'Virgo Cluster', show: [0.85, 1.75], at: gal(283.8, 74.4, 54 * MLY), size: 'About 54 million light-years away',
    text: 'The nearest big cluster, with well over a thousand galaxies. One of them, M87, holds the first black hole ever photographed.' },

  { id: 'andromeda', name: 'Andromeda', show: [1.55, 2.6], near: 'MESSIER031', size: '2.5 million light-years away',
    text: 'The nearest large galaxy, and the farthest thing most people can see with their own eyes. It is slowly heading our way.' },
  { id: 'milkyway', name: 'Milky Way', show: [1.62, 2.62], at: [TO_CENTRE, 0, 0], size: 'You are in this one',
    text: 'Our own galaxy, seen from outside. Nobody has ever been far enough out to take this picture.' },
  { id: 'triangulum', name: 'Triangulum', show: [1.7, 2.5], near: 'MESSIER033', size: '2.7 million light-years away',
    text: 'The third largest galaxy in the group, and possibly a companion of Andromeda.' },
  { id: 'lmc', name: 'Large Magellanic Cloud', show: [2.42, 3.3], near: 'LMC', size: '160,000 light-years away',
    text: 'A small galaxy that keeps us company. From the southern half of Earth it looks like a torn-off piece of the Milky Way.' },
  { id: 'smc', name: 'Small Magellanic Cloud', show: [2.5, 3.2], near: 'SMC', size: '200,000 light-years away',
    text: 'The smaller of the two clouds. Its pulsing stars taught astronomers how to measure the distance to other galaxies.' },
  { id: 'ngc6822', name: 'Barnard’s Galaxy', show: [1.85, 2.4], near: 'NGC6822', size: '1.6 million light-years away',
    text: 'A dwarf galaxy full of newborn stars, and one of the first shown to lie outside our own.' },
  { id: 'ic1613', name: 'IC 1613', show: [1.85, 2.4], near: 'IC1613', size: '2.4 million light-years away',
    text: 'A thin, quiet dwarf galaxy with almost no dust, which makes its stars easy to study.' },
  { id: 'wlm', name: 'WLM', show: [1.85, 2.35], near: 'WLM', size: '3.2 million light-years away',
    text: 'A lonely dwarf galaxy at the edge of the group.' },

  { id: 'centre', name: 'Sagittarius A*', kind: 'hole', show: [2.68, 3.6], at: [TO_CENTRE, 0, 0], size: 'About 4 million times as heavy as the Sun', brief: 'About 4 million Suns heavy',
    text: 'The black hole at the centre of our own galaxy, about 27,000 light-years away. A small one, next to the record holders.' },
  { id: 'spur', name: 'Orion Spur', show: [3.12, 3.65], at: fromSun(inGalaxy(24200, 0.33)), size: 'Our neighbourhood',
    text: 'The short piece of spiral arm the Sun is in, between two of the big ones.' },
  { id: 'perseusarm', name: 'Perseus Arm', show: [2.72, 3.5], at: arm(ARMS.perseus, 38500), size: 'A major arm',
    text: 'One of the two brightest arms, winding round outside us.' },
  { id: 'scutum', name: 'Scutum–Centaurus Arm', show: [2.72, 3.5], at: arm(ARMS.scutum, 33000), size: 'A major arm',
    text: 'The other bright arm. It starts at the near end of the central bar and wraps round the far side.' },
  { id: 'sagittarius', name: 'Sagittarius Arm', show: [2.8, 3.5], at: arm(ARMS.sagittarius, 25500), size: 'A lesser arm',
    text: 'The next arm in towards the centre. Many of the bright nebulas in the summer sky are in it.' },

  { id: 'alphacen', name: 'Alpha Centauri', show: [3.72, 4.6], star: 'alphacen', size: '4.4 light-years away',
    text: 'The nearest star system. Its smallest star, Proxima, is the closest of all to the Sun, at 4.2 light-years.' },
  { id: 'sirius', name: 'Sirius', show: [3.72, 4.5], star: 'sirius', size: '8.6 light-years away',
    text: 'The brightest star in the night sky, mostly because it is so close.' },
  { id: 'barnard', name: 'Barnard’s Star', show: [3.85, 4.5], star: 'barnard', size: '6 light-years away',
    text: 'A small red star that crosses our sky faster than any other. You still could not see it without a telescope.' },
  { id: 'procyon', name: 'Procyon', show: [3.8, 4.4], star: 'procyon', size: '11.5 light-years away', text: 'A bright neighbour with a dead star, a white dwarf, going round it.' },
  { id: 'epseri', name: 'Epsilon Eridani', show: [3.85, 4.4], star: 'epseri', size: '10.5 light-years away', text: 'Like a young Sun, still ringed with leftover dust from making planets.' },
  { id: 'taucet', name: 'Tau Ceti', show: [3.85, 4.4], star: 'taucet', size: '11.9 light-years away', text: 'One of the nearest stars like the Sun. It was among the first places people listened for signals.' },
  { id: 'altair', name: 'Altair', show: [3.75, 4.35], star: 'altair', size: '16.7 light-years away', text: 'It spins so fast, about once every nine hours, that it bulges at the middle.' },
  { id: 'vega', name: 'Vega', show: [3.6, 4.2], star: 'vega', size: '25 light-years away', text: 'Because Earth’s axis slowly wobbles, Vega will be the pole star in about 12,000 years.' },
  { id: 'fomalhaut', name: 'Fomalhaut', show: [3.65, 4.2], star: 'fomalhaut', size: '25 light-years away', text: 'A young star inside a huge, sharp ring of dust.' },
  { id: 'arcturus', name: 'Arcturus', show: [3.6, 4.1], star: 'arcturus', size: '37 light-years away', text: 'An old orange giant, about 25 times as wide as the Sun.' },
  { id: 'pollux', name: 'Pollux', show: [3.6, 4.1], star: 'pollux', size: '34 light-years away', text: 'The nearest giant star, with a planet bigger than Jupiter.' },

  { id: 'sun', name: 'Sun', show: [4.62, 5.45], body: 'Sun', size: '1.4 million kilometres across', text: 'It holds more than 99 percent of everything in the Solar System by weight.' },
  { id: 'jupiter', name: 'Jupiter', show: [4.7, 5.22], body: 'Jupiter', size: '11 Earths wide', text: 'The biggest planet, heavier than all the others put together.' },
  { id: 'saturn', name: 'Saturn', show: [4.65, 5.2], body: 'Saturn', size: '9 Earths wide', text: 'Its rings are mostly water ice, and in most places only about ten metres thick.' },
  { id: 'neptune', name: 'Neptune', show: [4.62, 5.12], body: 'Neptune', size: '4 Earths wide', text: 'The farthest planet. It has gone round the Sun only once since it was found in 1846.' },
  { id: 'uranus', name: 'Uranus', show: [4.62, 5.14], body: 'Uranus', size: '4 Earths wide', text: 'It lies on its side, so each pole gets decades of sunlight and then decades of night.' },
  { id: 'mars', name: 'Mars', show: [5.0, 5.42], body: 'Mars', size: 'Half as wide as Earth', text: 'A cold desert, and the only planet known to be lived on entirely by robots.' },
  { id: 'venus', name: 'Venus', show: [5.03, 5.45], body: 'Venus', size: 'Almost as wide as Earth', text: 'The hottest planet, under a thick blanket of cloud.' },
  { id: 'mercury', name: 'Mercury', show: [5.05, 5.4], body: 'Mercury', size: 'A little wider than our Moon', text: 'The smallest planet, and the fastest. Its year lasts 88 days.' },
  { id: 'moon', name: 'Moon', show: [5.5, 6.1], body: 'Moon', size: 'About 384,000 kilometres away',
    text: 'The only other place people have stood. Every other planet would fit side by side in the gap between here and there, just about.' },
  // Their positions change by the minute, so where they are is filled in later.
  ...TELESCOPES.map(t => ({ ...t, kind: 'scope', scope: t, body: t.id, keep: [5.2, 9], show: t.low ? [5.9, 7] : t.number || t.id === 'tess' ? [5.68, 6.1] : [5.5, 5.8], size: 'Space telescope' })),
  ...PROBES.map(p => ({ ...p, kind: 'probe', body: p.id, size: 'Space probe' })),
  ...HOLES.map(h => ({ ...h, kind: 'hole' })),
  ...STARS.map(t => ({ ...t, kind: 'star' })),
];

const nice = n => n >= 1e9 ? `${n / 1e9} billion` : n >= 1e6 ? `${n / 1e6} million` : n.toLocaleString('en-US');
// The longest round distance that fits in a width, given in light-years.
export function scaleBar(width) {
  const [unit, one] = width >= 0.2 ? ['light-year', 1] : width >= 0.15 * 1.58125e-5 ? ['Earth–Sun distance', 1.58125e-5] : ['kilometre', 1.05700e-13];
  const n = width / one, p = 10 ** Math.floor(Math.log10(n)), k = [5, 2, 1].find(m => m * p <= n * 1.0000001), value = +(k * p).toPrecision(1);
  return { text: `${nice(value)} ${unit}${value === 1 ? '' : 's'}`, length: value * one };
}
