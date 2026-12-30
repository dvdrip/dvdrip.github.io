// Horizons sometimes has a hole between two predictions, where a craft stands still or sits at zero.
// Bridge it with a smooth curve from the good points either side. `spans` says between which points.
export function mend(rows) {
  const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const odd = rows.map((p, i) => !p.every(Number.isFinite) || far(p, [0, 0, 0]) < 7000 || (i > 0 && far(p, rows[i - 1]) < 50));
  const bad = odd.map((_, i) => odd[i - 1] || odd[i] || odd[i + 1]);   // the ones next to a hole can be half wrong
  const out = rows.map(p => [...p]);
  let holes = 0;
  const spans = [];
  for (let i = 0; i < rows.length; i++) {
    if (!bad[i]) continue;
    let j = i; while (bad[j]) j++;
    const a = i - 1, n = j - a;
    if (i < 2 || j > rows.length - 2 || bad[j + 1] || bad[a - 1]) throw new Error('A hole too close to an end or to another');
    for (let k = i; k < j; k++) {
      const t = (k - a) / n, u = 1 - t;
      out[k] = rows[a].map((v, c) => (1 + 2 * t) * u * u * v + t * u * u * n * (v - rows[a - 1][c]) + t * t * (3 - 2 * t) * rows[j][c] - t * t * u * n * (rows[j + 1][c] - rows[j][c]));
    }
    holes += j - i;
    spans.push([a, j]);
    i = j;
  }
  return { out, holes, spans };
}
