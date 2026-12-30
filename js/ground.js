// The ground in sharp pieces, 16 round and 8 from pole to pole. Only the few in front of you are fetched, and only close up.
export const ACROSS = 16, DOWN = 8;
export const SIDE = 1024;

// Which pieces are in view, nearest the middle of the screen first. centre is the Earth from the camera and sun
// the way to the Sun, both along the screen's axes. toGround turns those axes into ones fixed to the Earth.
export function wanted({ centre, radius, sun, toGround, wide, high, lift }) {
  const found = new Map(), N = 14, M = 10;
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const x = i / N * 2 - 1, y = j / M * 2 - 1;
    let d = [x * wide, (y - lift) * high, -1];
    const long = Math.hypot(...d); d = d.map(v => v / long);
    const along = d[0] * centre[0] + d[1] * centre[1] + d[2] * centre[2];
    const under = radius ** 2 - (centre[0] ** 2 + centre[1] ** 2 + centre[2] ** 2 - along ** 2);
    if (along < 0 || under < 0) continue;
    const t = along - Math.sqrt(under), n = d.map((v, k) => (v * t - centre[k]) / radius);
    if (-(n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) < 0.12) continue;            // too slanted for the detail to show
    if (n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2] < -0.1) continue;         // night
    const key = pieceAt(toGround(n)), far = x * x + (y - lift) ** 2;
    if (!(found.get(key) <= far)) found.set(key, far);
  }
  return [...found].sort((a, b) => a[1] - b[1]).map(([key]) => key);
}
export function pieceAt([x, y, z]) {
  const col = Math.min(ACROSS - 1, Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 0.5) * ACROSS));
  const row = Math.min(DOWN - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, z))) / Math.PI) * DOWN));
  return row * ACROSS + col;
}

// Keeps a fixed number of pieces, and swaps out the one unused for longest. get fetches a piece, put stores it in a slot.
export function shelf(slots, get, put, atOnce = 4) {
  const held = new Map(), waiting = new Set(), failed = new Map(), ready = [];   // held: piece -> { slot, used, shown }
  let time = 0, asked = [];
  // Wait after a failure, longer each time, so a slow connection isn't kept busy with the same few pieces.
  const later = key => { const times = (failed.get(key)?.times ?? 0) + 1; failed.set(key, { times, until: time + 20 * 2 ** Math.min(times - 1, 5) }); waiting.delete(key); };
  const free = Array.from({ length: slots }, (_, i) => i);
  return {
    held,
    want(list, now) {
      time = now;
      asked = list = list.slice(0, slots);
      for (const key of list) if (held.has(key)) held.get(key).used = now;
      for (const key of list) {
        if (waiting.size >= atOnce) break;
        if (held.has(key) || waiting.has(key) || now < (failed.get(key)?.until ?? 0)) continue;
        waiting.add(key);
        get(key).then(image => { failed.delete(key); ready.push([key, image]); }, () => later(key));
      }
    },
    // One new piece a frame at most, so nothing stutters. Returns whether anything changed.
    step(dt, now) {
      time = now;
      let changed = false;
      if (ready.length) {
        const [key, image] = ready.shift();
        waiting.delete(key);
        if (!free.length && !asked.includes(key)) { image.close?.(); return false; }   // too late: we have moved on
        let slot = free.pop();
        if (slot === undefined) {
          const [old, was] = [...held].reduce((a, b) => b[1].used < a[1].used ? b : a);
          held.delete(old); slot = was.slot;
        }
        put(slot, image);
        held.set(key, { slot, used: now, shown: 0 });
        changed = true;
      }
      for (const p of held.values()) if (p.shown < 1) { p.shown = Math.min(1, p.shown + dt / 0.6); changed = true; }
      return changed;
    },
  };
}
