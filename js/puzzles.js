// Rules for the four locks. No drawing or sound in here, so it can be tested in Node.

const int = (rng, n) => Math.floor(rng() * n);

// Turning a ring one notch drags the next ring in one notch the other way.
export class Rings {
  static STEPS = 8;
  constructor(rng = Math.random) {
    this.turns = Array.from({ length: 4 }, () => 1 + int(rng, Rings.STEPS - 1));
  }
  notch(i) { return ((this.turns[i] % Rings.STEPS) + Rings.STEPS) % Rings.STEPS; }
  press(i) {
    this.turns[i] += 1;
    if (i + 1 < this.turns.length) this.turns[i + 1] -= 1;
  }
  get solved() { return this.turns.every((_, i) => this.notch(i) === 0); }
}

// Pulling a tooth also moves the teeth beside it. Six in a row can always be solved.
export class Teeth {
  constructor(rng = Math.random) {
    this.out = Array(6).fill(true);
    const order = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) {
      const j = int(rng, i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.slice(0, 3 + int(rng, 2)).forEach(i => this.press(i));
  }
  press(i) {
    for (const j of [i - 1, i, i + 1]) if (j in this.out) this.out[j] = !this.out[j];
  }
  get solved() { return this.out.every(Boolean); }
}

// The box knocks on its four plates and the player repeats it, three rounds in a row.
export class Knocks {
  static LENGTHS = [3, 4, 5];
  constructor(rng = Math.random) {
    this.rounds = Knocks.LENGTHS.map(n => {
      const seq = [];
      while (seq.length < n) {
        const p = int(rng, 4);
        if (p !== seq.at(-1)) seq.push(p);
      }
      return seq;
    });
    this.round = 0;
    this.at = 0;
  }
  get sequence() { return this.rounds[this.round] ?? []; }
  get solved() { return this.round >= this.rounds.length; }
  restart() { this.at = 0; }
  press(i) {
    if (this.solved) return 'solved';
    if (this.sequence[this.at] !== i) { this.at = 0; return 'wrong'; }
    if (++this.at < this.sequence.length) return 'right';
    this.at = 0;
    this.round += 1;
    return this.solved ? 'solved' : 'round';
  }
}

// A 3 by 3 sliding picture. cells[place] is the tile there, and tile 8 is the gap.
export class Tiles {
  static GAP = 8;
  constructor(rng = Math.random, moves = 24) {
    this.cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    let last = -1;
    for (let n = 0; n < moves || this.solved; n++) {
      const gap = this.gap;
      const options = this.movable().filter(p => p !== last);
      this.press(options[int(rng, options.length)]);
      last = gap;
    }
  }
  get gap() { return this.cells.indexOf(Tiles.GAP); }
  movable() {
    const g = this.gap;
    return this.cells.map((_, p) => p).filter(p =>
      Math.abs(p % 3 - g % 3) + Math.abs(Math.floor(p / 3) - Math.floor(g / 3)) === 1);
  }
  press(place) {
    if (!this.movable().includes(place)) return false;
    const g = this.gap;
    this.cells[g] = this.cells[place];
    this.cells[place] = Tiles.GAP;
    return true;
  }
  get solved() { return this.cells.every((t, p) => t === p); }
}
