import { M } from './shaders.js';
import { mul, move, scale, rotX, rotY, rotZ, identity, box, prism, ring, disc, sphere, tooth, mix, clamp, ease, apply } from './geometry.js';


export const FACE = [0, 1, 2, 3].map(k => rotY(k * Math.PI / 2)).concat([rotX(-Math.PI / 2)]);
export const TOP = 4;
export const RINGS = [[0.575, 0.735], [0.415, 0.56], [0.265, 0.4], [0.12, 0.25]];
export const PLATES = [[-0.385, 0.385], [0.385, 0.385], [-0.385, -0.385], [0.385, -0.385]];
export const BOSS = 0.2;
export const SEAL = 0.24;
export const toothX = i => (i - 2.5) * 0.245;
export const tileXY = p => [(p % 3 - 1) * 0.515, (1 - Math.floor(p / 3)) * 0.515];

// Moves a value toward a target at the same speed whatever the frame rate.
export const chase = (v, to, speed, dt) => mix(v, to, 1 - Math.exp(-speed * dt));

export class Scene {
  constructor(renderer, locks) {
    this.r = renderer;
    this.locks = locks;
    this.objects = [];
    this.pressed = [0, 0, 0, 0];
    this.plateGlow = [0, 0, 0, 0];
    this.hover = null;
    this.hold = 0;
    this.open = 0;
    this.sealDrop = 0;
    this.gaze = [0, 0];
    this.eye = { rise: 0, lid: 0, pupil: 0.3, lunge: 0, yaw: 0, pitch: 0 };
    this.tileLid = 0.8;
    this.done = [0, 0, 0, 0]; // how far each lock has finished, 0 to 1
    this.build();
  }

  add(data, mat, m, extra = {}) {
    const o = {
      mesh: data.vao ? data : this.r.mesh(data), mat, m: m ?? identity(), p: [0, 0, 0, 0],
      seed: this.objects.length * 0.37 % 7, hot: 0, glow: 0, gaze: [0, 0], lid: 0, pupil: 0.3, hidden: false, ...extra,
    };
    this.objects.push(o);
    return o;
  }

  build() {
    const r = this.r;
    this.add(new Float32Array([
      -9, -1, -9, 0, 1, 0, -9, -1, 9, 0, 1, 0, 9, -1, 9, 0, 1, 0,
      -9, -1, -9, 0, 1, 0, 9, -1, 9, 0, 1, 0, 9, -1, -9, 0, 1, 0,
    ]), M.TABLE);

    // Frame: four posts, then beams between them at the top and bottom.
    const post = r.mesh(box(0.22, 1.56, 0.22)), beam = r.mesh(box(1.56, 0.22, 0.22)), cap = r.mesh(box(0.27, 0.27, 0.27, 0.03));
    for (const x of [-0.89, 0.89]) for (const z of [-0.89, 0.89]) {
      this.add(post, M.WOOD, move(x, 0, z), { p: [1, 1, 0, 0] });
      for (const y of [-0.89, 0.89]) this.add(cap, M.BRASS, move(x, y * 0.985, z));
    }
    for (let k = 0; k < 4; k++) for (const y of [-0.89, 0.89]) this.add(beam, M.WOOD, mul(FACE[k], move(0, y, 0.89)), { p: [0, 1, 0, 0] });

    const panel = r.mesh(box(1.56, 1.56, 0.08));
    for (let k = 0; k < 4; k++) {
      const extra = k === 0 ? { p: [0, 3, 0, 0] } : {};
      const o = this.add(panel, k === 1 ? M.FLESH : M.WOOD, mul(FACE[k], move(0, 0, 0.72)), k === 1 ? { p: [0.35, 0, 0, 0] } : extra);
      if (k === 0) this.crackPanel = o;
    }
    this.add(box(1.5, 0.05, 1.5), M.VOID, move(0, -0.75, 0));

    // Front: rings.
    this.rings = RINGS.map(([a, b], i) => this.add(ring(a, b, 0.1 + i * 0.035), M.RING, null, { p: [a, b, [26, 20, 14, 8][i], 0], seed: i + 1, turn: this.locks[0].turns[i] }));
    this.hub = this.add(disc(0.105, 0.24), M.BRASS, mul(FACE[0], move(0, 0, 0.76)), { p: [0.1, 0, 0, 0] });

    // Right: a mouth.
    const gum = r.mesh(box(1.52, 0.3, 0.2, 0.07)), bone = r.mesh(tooth());
    this.gums = [0.6, -0.62].map(y => this.add(gum, M.FLESH, mul(FACE[1], move(0, y, 0.84)), { p: [1, 0, 0, 0] }));
    this.teeth = this.locks[1].out.map((out, i) => this.add(bone, M.BONE, null, { seed: i * 1.3, v: +out }));
    this.lower = [0, 1, 2, 3, 4, 5, 6].map(i => this.add(bone, M.BONE,
      mul(FACE[1], move((i - 3) * 0.212, -0.52, 0.86), rotZ(Math.sin(i * 4.1) * 0.14), rotX(-Math.PI / 2 + 0.05), scale(0.8, 0.8, 0.55 + 0.2 * Math.abs(Math.sin(i * 2.3)))), { seed: i + 8 }));

    // Back: four plates and the boss you press to hear them.
    const plate = r.mesh(box(0.74, 0.74, 0.12, 0.022));
    this.plates = PLATES.map((_, i) => this.add(plate, M.PLATE, null, { seed: i + 1 }));
    this.boss = this.add(disc(BOSS, 0.2, 0.05), M.BRASS, null, { p: [BOSS, 0, 0, 0], seed: 3 });

    // Left: sliding tiles.
    const tile = r.mesh(box(0.505, 0.505, 0.1, 0.012));
    this.tiles = Array.from({ length: 9 }, (_, t) => {
      const [x, y] = tileXY(t), [px, py] = tileXY(this.locks[3].cells.indexOf(t));
      return this.add(tile, M.TILE, null, { p: [x, y, 0, 0], seed: 2, x: px, y: py, hidden: t === 8 });
    });

    // Top: a lid in four leaves, held by four bolts under a seal.
    const leaf = r.mesh(prism([[-0.765, -0.77], [0.765, -0.77], [0, -0.006]], 0.86, 0.955, 0.012));
    const stud = r.mesh(disc(0.075, 0.09, 0.03));
    this.leaves = [0, 1, 2, 3].map(i => this.add(leaf, M.WOOD, null, { p: [0, 2, 0, 0], seed: i + 2 }));
    this.studs = [0, 1, 2, 3].map(i => this.add(stud, M.BRASS, null, { seed: i, p: [0.07, 0, 0, 0] }));
    this.seal = this.add(disc(SEAL, 0.12, 0.03), M.BRASS, null, { p: [SEAL, 0, 0, 0], seed: 6 });

    const ball = r.mesh(sphere());
    this.eyeball = this.add(ball, M.EYE, null, { hidden: true });
    this.eyelid = this.add(ball, M.LID, null, { hidden: true });
    this.watchers = [-1, 1].map(s => this.add(ball, M.WATCHER, null, { hidden: true, side: s }));
  }

  // Where a part sits, for keyboard buttons drawn over it.
  anchor(face, part) {
    let p;
    if (face === 0) p = [0, -(RINGS[part][0] + RINGS[part][1]) / 2, 0.95];
    else if (face === 1) p = [toothX(part), 0.2, 0.95];
    else if (face === 2) p = part === 4 ? [0, 0, 0.98] : [...PLATES[part], 0.9];
    else if (face === 3) p = [...tileXY(part), 0.86];
    else p = [0, 0, 1];
    return apply(FACE[face], p).slice(0, 3);
  }

  // Finds the part at a point on a face, in that face's own coordinates.
  hit(face, x, y) {
    if (Math.abs(x) > 0.8 || Math.abs(y) > 0.8) return null;
    const r = Math.hypot(x, y);
    if (face === 0) { const i = RINGS.findIndex(([a, b]) => r >= a - 0.012 && r <= b + 0.012); return i < 0 ? null : i; }
    if (face === 1) { const i = Math.round(x / 0.245 + 2.5); return y > -0.4 && i >= 0 && i < 6 ? i : null; }
    if (face === 2) return r < BOSS + 0.02 ? 4 : (y > 0 ? 0 : 2) + (x > 0 ? 1 : 0);
    if (face === 3) return clamp(Math.floor((x + 0.7725) / 0.515), 0, 2) + 3 * clamp(Math.floor((0.7725 - y) / 0.515), 0, 2);
    return r < SEAL + 0.06 ? 0 : null;
  }

  update(dt, time, view) {
    const [rings, teeth, , tiles] = this.locks;
    const hot = (f, p) => (this.hover && this.hover[0] === f && this.hover[1] === p ? 1 : 0);
    this.done.forEach((v, i) => { this.done[i] = this.locks[i].solved ? Math.min(1, v + dt / 1.6) : 0; });
    const d = this.done.map(ease);

    this.rings.forEach((o, i) => {
      o.turn = chase(o.turn, rings.turns[i], 9, dt);
      o.hot = chase(o.hot, rings.solved ? 0 : hot(0, i), 14, dt);
      o.glow = d[0] * (0.75 + 0.25 * Math.sin(time * 1.7));
      o.m = mul(FACE[0], move(0, 0, 0.76 - d[0] * 0.05), rotZ(-o.turn * Math.PI / 4));
    });
    this.crackPanel.glow = this.rings[0].glow;

    this.teeth.forEach((o, i) => {
      o.v = chase(o.v, +teeth.out[i], 10, dt);
      o.hot = chase(o.hot, teeth.solved ? 0 : hot(1, i), 14, dt);
      const drop = clamp(this.done[1] * 1.7 - 0.25 - Math.abs(i - 2.5) * 0.12);
      o.hidden = drop >= 1;
      o.m = mul(FACE[1], move(toothX(i), mix(0.47, 0.4, o.v) - drop * drop * 1.1, mix(0.83, 1.0, o.v) + drop * 0.1),
        rotZ(Math.sin(i * 5.7) * 0.1), rotX(Math.PI / 2 - o.v * 0.42 - drop * 1.3), scale(1.02 - drop * 0.4));
    });

    this.plates.forEach((o, i) => {
      this.pressed[i] = chase(this.pressed[i], 0, 7, dt);
      this.plateGlow[i] = chase(this.plateGlow[i], 0, 4, dt);
      o.glow = Math.max(this.plateGlow[i], d[2] * 0.35);
      o.hot = chase(o.hot, this.locks[2].solved ? 0 : hot(2, i), 14, dt);
      o.m = mul(FACE[2], move(PLATES[i][0], PLATES[i][1], 0.84 - this.pressed[i] * 0.07 - d[2] * 0.06));
    });
    this.boss.hot = chase(this.boss.hot, this.locks[2].solved ? 0 : hot(2, 4), 14, dt);
    this.boss.m = mul(FACE[2], move(0, 0, 0.8 - d[2] * 0.12));

    const awake = this.done[3];
    const blink = Math.sin(time * 0.9) > 0.985 || Math.sin(time * 0.53 + 2) > 0.992 ? 0.05 : 1;
    this.tileLid = chase(this.tileLid, awake > 0 ? (awake < 0.45 ? 0.03 : blink) : 0.8, 14, dt);
    this.tiles.forEach((o, t) => {
      const [x, y] = tileXY(tiles.cells.indexOf(t));
      o.x = chase(o.x, x, 14, dt);
      o.y = chase(o.y, y, 14, dt);
      if (t === 8) o.hidden = !tiles.solved;
      const place = tiles.cells.indexOf(t);
      o.hot = chase(o.hot, tiles.solved ? 0 : hot(3, place) * +tiles.movable().includes(place), 14, dt);
      o.gaze = awake > 0.45 ? this.gaze : [0, 0];
      o.lid = this.tileLid;
      o.pupil = awake > 0.45 ? 0.15 + 0.03 * Math.sin(time * 2.1) : 0.19;
      o.m = mul(FACE[3], move(o.x, o.y, 0.81 - (t === 8 ? (1 - ease(awake * 2.5)) * 0.06 : 0)));
    });

    const shake = this.hold > 0 && !this.calm ? Math.sin(time * 61) * 0.004 * this.hold : 0;
    this.leaves.forEach((o, i) => {
      const a = ease(this.open * 1.25 - i * 0.08) * 2.55;
      const m = mul(FACE[TOP], rotZ(i * Math.PI / 2), move(0, -0.77, 0.955 + shake), rotX(a), move(0, 0.77, -0.955));
      o.m = m;
      this.studs[i].m = mul(m, move(0, -0.47, 0.955 - d[i] * 0.085));
    });
    this.seal.hot = chase(this.seal.hot, this.locks.every(l => l.solved) && !this.open ? 0.4 * hot(4, 0) + 0.25 + 0.2 * Math.sin(time * 3) : 0, 8, dt);
    this.seal.hidden = this.sealDrop >= 1;
    this.seal.m = mul(FACE[TOP], move(0, 0, 0.93 - this.hold * 0.07 - this.sealDrop * this.sealDrop * 1.6), rotZ(this.hold * 1.2 + this.sealDrop * 2), rotX(this.sealDrop * 1.4));

    const e = this.eye;
    this.eyeball.hidden = this.eyelid.hidden = e.rise <= 0;
    if (e.rise > 0) {
      const home = [0, mix(-0.9, 0.66, ease(e.rise)), 0];
      const at = home.map((v, i) => mix(v, mix(view.eye[i], home[i], 0.27), e.lunge));
      const to = view.eye.map((v, i) => v - at[i]);
      const face = mul(move(...at), rotY(Math.atan2(to[0], to[2])), rotX(-Math.atan2(to[1], Math.hypot(to[0], to[2]))));
      this.eyeball.m = mul(face, scale(0.6), rotY(e.yaw), rotX(e.pitch));
      this.eyelid.m = mul(face, scale(0.635));
      this.eyelid.lid = e.lid;
      this.eyeball.pupil = e.pupil;
    }

    this.watchers.forEach(o => {
      o.hidden = !(view.watch > 0.01);
      const a = view.watchAngle, side = o.side * 0.075;
      const open = Math.sin(time * 0.8 + 1) > 0.97 ? 0.1 : 1;
      o.glow = view.watch * 0.6;
      o.m = mul(move(Math.sin(a) * 5.2 + Math.cos(a) * side, 0.35 + 0.05 * Math.sin(time * 0.4), Math.cos(a) * 5.2 - Math.sin(a) * side), scale(0.026, 0.021 * open, 0.026));
    });
  }
}


