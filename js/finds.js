// The far-travelled probes, and a few of the biggest black holes and stars we know of.
import { fromEquatorial, comoving } from './sky.js';

// Where they are comes from NASA's tables, so their distance is filled in later.
export const PROBES = [
  { id: 'voyager1', name: 'Voyager 1', show: [4.5, 4.95], text: 'The farthest thing people have ever made. It left in 1977, passed Jupiter and Saturn, and has been in the space between the stars since 2012. The line is the way it went.' },
  { id: 'voyager2', name: 'Voyager 2', show: [4.5, 4.95], text: 'The only craft to have visited all four giant planets. The bends in its path are where each one swung it on to the next.' },
  { id: 'newhorizons', name: 'New Horizons', show: [4.6, 5.0], text: 'It flew past Pluto in 2015, nine years after launch, and is still heading out.' },
];

// How heavy they are is worked out from how things move or shine around them. Expect these numbers to change.
export const HOLES = [
  { id: 'phoenix', name: 'Phoenix A', show: [0.1, 0.55], at: fromEquatorial(356.183, -42.720, comoving(0.596)), size: 'Perhaps 100 billion times as heavy as the Sun', brief: 'Perhaps 100 billion Suns heavy',
    text: 'It could be the heaviest known, but nobody has weighed it. The number comes from a model of how its galaxy cluster grew. About 7 billion light-years away today.' },
  { id: 'ton618', name: 'TON 618', show: [0, 0.5], at: fromEquatorial(187.104, 31.477, comoving(2.219)), size: 'About 40 billion times as heavy as the Sun', brief: 'About 40 billion Suns heavy',
    text: 'A quasar, blazing with the light of gas falling in. An older estimate said 66 billion. About 18 billion light-years away today.' },
  { id: 'horseshoe', name: 'Cosmic Horseshoe', show: [0.15, 0.6], at: fromEquatorial(177.138, 19.501, comoving(0.44)), size: 'About 36 billion times as heavy as the Sun', brief: 'About 36 billion Suns heavy',
    text: 'Found in 2025. Its galaxy bends the light of another one behind it into a horseshoe, and that helped to weigh it. Nearly 6 billion light-years away today.' },
  { id: 'holm15a', name: 'Holmberg 15A', show: [0.62, 1.1], at: fromEquatorial(10.460, -9.303, comoving(0.0557)), size: 'About 22 billion times as heavy as the Sun', brief: 'About 22 billion Suns heavy',
    text: 'Weighed by how fast the stars around it move. An earlier try said 40 billion. About 800 million light-years away.' },
  { id: 'm87', name: 'M87*', quiet: true, show: [1.2, 1.3], at: fromEquatorial(187.706, 12.391, 54e6), size: 'About 6.5 billion times as heavy as the Sun', brief: 'About 6.5 billion Suns heavy',
    text: 'The first black hole ever photographed, in 2019. It sits in the Virgo Cluster, 54 million light-years away.' },
];

// Such stars have no sharp edge, and their distances are hard to measure, so every width here is rough.
export const STARS = [
  { id: 'dfk1', name: 'Stephenson 2 DFK 1', show: [2.9, 3.4], at: fromEquatorial(279.760, -6.086, 19000), size: 'About 2,150 times as wide as the Sun', brief: 'About 2,150 Suns wide',
    text: 'Often called the biggest star, but its distance could be off by half, and its size with it. In the Sun’s place it would reach about as far as Saturn. Roughly 19,000 light-years away.' },
  { id: 'woh', name: 'WOH G64', quiet: true, show: [2.6, 2.7], at: fromEquatorial(73.794, -68.342, 160000), size: 'About 1,540 times as wide as the Sun, or less by now', brief: 'About 1,540 Suns wide, or less',
    text: 'A giant in the Large Magellanic Cloud, 160,000 light-years away. It changed around 2014 and may have shrunk to half that size. Astronomers don’t agree on what happened.' },
  { id: 'vycma', name: 'VY Canis Majoris', show: [3.2, 3.6], at: fromEquatorial(110.743, -25.768, 3800), size: 'About 1,420 times as wide as the Sun', brief: 'About 1,420 Suns wide',
    text: 'It is throwing off so much gas and dust that it hides itself. In the Sun’s place it would reach past Jupiter. About 3,800 light-years away.' },
  { id: 'mucep', name: 'Mu Cephei', show: [3.25, 3.65], at: fromEquatorial(325.877, 58.780, 3262), size: 'Roughly 1,000 times as wide as the Sun', brief: 'Roughly 1,000 Suns wide',
    text: 'Also called the Garnet Star, for its deep red colour. You can see it without a telescope on a dark night. Its distance is anywhere from 1,400 to 6,000 light-years.' },
  { id: 'betelgeuse', name: 'Betelgeuse', show: [3.45, 3.9], star: 'betelgeuse', size: 'Roughly 750 times as wide as the Sun', brief: 'Roughly 750 Suns wide',
    text: 'The red shoulder of Orion, and by far the easiest of these to spot. It will explode one day, though probably not for many thousands of years. Between 400 and 700 light-years away.' },
];
