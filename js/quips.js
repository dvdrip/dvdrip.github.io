// Things the "You are here" marker says. Each stop's lines are said once per visit to the page.
export const HERE = 'You are here';

export const AT_STOPS = [
  ['Feeling lost?', 'The edge is 46 billion light-years away. No rush'],
  ['Still you. Still here', '520 million light-years and nowhere to park'],
  ['Andromeda is on its way over. Look busy', 'Small group. Mostly dwarfs'],
  ['One lap takes 230 million years. Are we there yet?', 'You are one of these dots. No pressure'],
  ['The neighbours are 4 light-years away. They never call', 'Lovely area. Very quiet'],
  ['Doing 107,000 km/h. Hold on to something', 'Pluto isn’t on here. It knows why'],
  ['Did you leave the oven on?', 'Everyone you know is in this picture'],
];

export const AT_TURTLE = ['It’s turtles all the way down', 'Please don’t call it a tortoise'];

// Pushing against either end of the map. The first full push outwards gets an answer.
// Only a second one, after letting go for a moment, goes through.
export function pusher(pause = 1) {
  let sum = 0, way = 0, last = -Infinity, spent = false, told = false;
  return (by, stuck, now) => {
    if (Math.sign(by) !== way) { sum = 0; spent = false; }
    if (now - last > pause) spent = false;
    way = Math.sign(by);
    last = now;
    if (!stuck || spent) { sum = 0; return null; }
    sum += Math.abs(by);
    if (sum <= 0.5) return null;
    sum = 0;
    spent = true;
    if (by > 0) return 'close';
    if (told) return 'through';
    told = true;
    return 'out';
  };
}

// Answers to things people do. They take turns.
export const REPLIES = {
  lost: ['Feeling lost? Try “Take me home”', 'In, out, in, out. Make up your mind'],
  out: ['That’s all we can see. Stop pushing'],
  beyond: ['There’s another turtle under this one. Probably'],
  turtle: ['It noticed', 'Good turtle', 'Easy. It’s carrying something'],
  close: ['Any closer and you’d need shoes', 'That’s as close as it gets. Try a window'],
  dizzy: ['Dizzy yet?', 'The universe can do this all day'],
  poke: ['Careful, people live here', 'That tickles', 'You just poked everyone', 'Fine. Which one of us are you looking for?'],
  marker: ['Yes, you', 'Still you', 'Who else would it be?'],
  hold: ['Holding still. Earth isn’t'],
  home: ['Home. Wipe your feet'],
};

export const AWAY = 'Still expanding without you';

let turns = {};
export function reply(kind) {
  const list = REPLIES[kind], n = turns[kind] ?? 0;
  turns[kind] = n + 1;
  return list[n % list.length];
}
