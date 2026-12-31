// A small block of rounded lumps that repeats in every direction, for giving clouds their billows.
// Each spot holds how near it is to the closest of some scattered middles: 255 at a middle, dark in the creases between.
export const PUFFS = { size: 48, cells: 6 };
export function puffs({ size, cells } = PUFFS) {
  let seed = 1;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const middles = Array.from({ length: cells ** 3 * 3 }, random), out = new Uint8Array(size ** 3), wrap = i => (i + cells) % cells;
  // The 27 cells around each one, worked out once for all the spots in it.
  const wide = size / cells, near = new Float64Array(81);
  for (let cz = 0; cz < cells; cz++) for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) {
    let n = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const at = ((wrap(cz + k) * cells + wrap(cy + j)) * cells + wrap(cx + i)) * 3;
      near[n++] = i + middles[at]; near[n++] = j + middles[at + 1]; near[n++] = k + middles[at + 2];
    }
    for (let z = 0; z < wide; z++) for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) {
      const px = (x + 0.5) / wide, py = (y + 0.5) / wide, pz = (z + 0.5) / wide;
      let best = 9;
      for (let i = 0; i < 81; i += 3) best = Math.min(best, (near[i] - px) ** 2 + (near[i + 1] - py) ** 2 + (near[i + 2] - pz) ** 2);
      out[((cz * wide + z) * size + cy * wide + y) * size + cx * wide + x] = Math.round(255 * Math.max(0, 1 - best));
    }
  }
  return out;
}
