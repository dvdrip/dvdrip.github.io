// How sharply to draw, from how long frames take. Two slow spells in a row draw fewer pixels.
// After a smooth stretch it tries sharper again, waiting longer each time that turns out too much.
export function pace() {
  let quality = 1, time = 0, frames = 0, slow = 0, smooth = 0, wait = 4, tried = false;
  return seconds => {
    if (seconds >= 0.2) return quality;   // a pause, such as another tab, not a slow frame
    time += seconds;
    if (++frames < 45) return quality;
    const late = time / 45 > 0.0215;
    time = frames = 0;
    slow = late ? slow + 1 : 0;
    smooth = late ? 0 : smooth + 1;
    if (tried && smooth === 4) { tried = false; wait = 4; }   // it kept up, so a later slow spell starts afresh
    if (slow === 2) {
      if (tried) wait = Math.min(256, wait * 2);
      tried = false;
      quality = Math.max(0.5, quality * 0.82);
      slow = 0;
    } else if (smooth >= wait && quality < 1) {
      quality = Math.min(1, quality / 0.82);
      tried = true;
      smooth = 0;
    }
    return quality;
  };
}
