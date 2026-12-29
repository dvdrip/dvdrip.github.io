// Draws the words cut into the table. The canvas becomes a texture in the renderer.

// Each letter is a set of strokes on a grid 4 wide and 6 tall, written as "xy" pairs.
const LETTERS = {
  A: '06 20 46|13 33', B: '00 06|00 31 03|03 44 06', C: '41 20 02 04 26 45', D: '00 06|00 32 34 06',
  E: '40 00 06 46|03 33', F: '40 00 06|03 33', G: '41 20 02 04 26 45 43 23', H: '00 06|40 46|03 43',
  I: '20 26', J: '40 45 26 05', K: '00 06|40 03 46', L: '00 06 46', M: '06 00 23 40 46', N: '06 00 46 40',
  O: '20 02 04 26 44 42 20', P: '06 00 31 33 03', Q: '20 02 04 26 44 42 20|34 46', R: '06 00 31 33 03|13 46',
  S: '41 20 01 43 45 26 05', T: '00 40|20 26', U: '00 05 26 45 40', V: '00 26 40', W: '00 16 23 36 40',
  X: '00 46|40 06', Y: '00 23 40|23 26', Z: '00 40 06 46',
};

export const SIZE = 2048;
export const TABLE = 9; // width of the textured square, in world units

function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

export function scratchTable(front) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d');
  const rnd = random(7919);
  const jitter = n => (rnd() - 0.5) * n;
  c.fillStyle = '#000';
  c.fillRect(0, 0, SIZE, SIZE);
  c.lineCap = 'round';
  const unit = SIZE / TABLE;

  function cut(points, weight, passes) {
    for (let p = 0; p < passes; p++) {
      c.strokeStyle = `rgba(255,255,255,${0.35 + rnd() * 0.5})`;
      c.lineWidth = weight * (0.35 + rnd() * 0.75);
      for (let i = 0; i + 1 < points.length; i++) {
        const [a, b] = [points[i], points[i + 1]], over = 0.04 + rnd() * 0.1, j = weight * 1.7;
        c.beginPath();
        c.moveTo(a[0] - (b[0] - a[0]) * over + jitter(j), a[1] - (b[1] - a[1]) * over + jitter(j));
        c.lineTo(b[0] + (b[0] - a[0]) * over + jitter(j), b[1] + (b[1] - a[1]) * over + jitter(j));
        c.stroke();
      }
    }
  }

  // Writes a line facing one side of the box. dist is measured from the middle of the table.
  function write(text, side, dist, height, passes = 4) {
    c.save();
    c.translate(SIZE / 2, SIZE / 2);
    c.rotate(-side * Math.PI / 2);
    const s = height * unit / 6, step = s * 5.7;
    let x = -(text.length * step - s * 1.7) / 2;
    for (const ch of text) {
      const y = dist * unit + jitter(s * 0.9), tilt = jitter(0.12);
      for (const stroke of (LETTERS[ch] ?? '').split('|').filter(Boolean)) {
        cut(stroke.split(' ').map(q => {
          const gx = (q[0] - 2) * s, gy = (q[1] - 3) * s;
          return [x + 2 * s + gx * Math.cos(tilt) - gy * Math.sin(tilt), y + gy + gx * Math.sin(tilt)];
        }), s * 0.42, passes);
      }
      x += step;
    }
    c.restore();
  }

  front.forEach((line, i) => write(line, 0, 1.45 + i * 0.52, 0.38, 6));
  write('MEND THE CRACK', 0, 2.42, 0.18);
  write('PULL EVERY', 1, 1.45, 0.27);
  write('TOOTH', 1, 1.85, 0.27);
  write('WHEN IT KNOCKS', 2, 1.42, 0.19);
  write('KNOCK BACK', 2, 1.78, 0.27);
  write('GIVE IT BACK', 3, 1.43, 0.22);
  write('ITS EYE', 3, 1.82, 0.3);

  // Someone has been counting.
  for (let row = 0; row < 26; row++) {
    const a = rnd() * Math.PI * 2, d = (2.75 + rnd() * 1.3) * unit;
    c.save();
    c.translate(SIZE / 2 + Math.cos(a) * d, SIZE / 2 + Math.sin(a) * d);
    c.rotate(jitter(0.5) + Math.round(rnd() * 3) * Math.PI / 2);
    const groups = 1 + Math.floor(rnd() * 4), h = 0.13 * unit;
    for (let g = 0; g < groups; g++) {
      const x = g * h * 1.7, full = g < groups - 1 || rnd() > 0.5;
      for (let i = 0; i < (full ? 4 : 1 + Math.floor(rnd() * 3)); i++) cut([[x + i * h * 0.28, 0], [x + i * h * 0.28, h]], 3, 2);
      if (full) cut([[x - h * 0.15, h * 0.8], [x + h, h * 0.2]], 3, 2);
    }
    c.restore();
  }
  return canvas;
}
