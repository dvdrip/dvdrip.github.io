import { Rings, Teeth, Knocks, Tiles } from './puzzles.js';
import { Renderer } from './renderer.js';
import { Scene, FACE, TOP, chase } from './scene.js';
import { scratchTable } from './scratches.js';
import { perspective, lookAt, mul, sub, dot, cross, norm, apply, clamp, mix, ease } from './geometry.js';
import * as sound from './sound.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), caption = $('caption'), parts = $('parts');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const QUARTER = Math.PI / 2;
const FOV = 0.6;
const LID_PITCH = 1.12;
const HOLD_SECONDS = 3.5;

const memory = {
  get() { try { return localStorage.getItem('opened') === 'yes'; } catch { return false; } },
  set() { try { localStorage.setItem('opened', 'yes'); } catch { /* private browsing */ } },
};

const locks = [new Rings(), new Teeth(), new Knocks(), new Tiles()];
const HINTS = [
  'Four rings, one crack. Turning a ring drags the ring inside it back.',
  'Pull every tooth. The ones beside it move too.',
  'Press the middle and it knocks. Knock back in the same order.',
  'Give it back its eye. Tiles slide into the gap.',
];
const BOLTS = [
  'A bolt slides back in the lid.',
  'Another bolt. Something inside shifts its weight.',
  'The third bolt. The breathing isn’t yours.',
  'The last bolt. The lid is loose.',
];
const PLATE_NAMES = ['top left', 'top right', 'bottom left', 'bottom right'];

let renderer, scene;
let state = 'intro'; // intro, play, opening, end
let time = 0, last = 0, openedAt = 0, solvedCount = 0;
let playback = null, holding = false, noteUntil = 0;
let frames = 0, frameTime = 0, raises = 0;
const cam = { yaw: 0.2, pitch: 0.62, toYaw: 0.2, toPitch: 0.62, far: 1.3, low: -1.4 };
const pointer = { x: 0.25, y: -0.35, sx: 0.25, sy: -0.35 };
const view = { eye: [0, 0, 6], light: [1, 2, 4], forward: [0, 0, -1], power: 0, rim: 1, vp: null, time: 0, watch: 0, watchAngle: 0 };

try {
  renderer = new Renderer(canvas);
  renderer.scratches(scratchTable(memory.get() ? ['YOU CAME', 'BACK'] : ['DO NOT', 'OPEN IT']));
  scene = new Scene(renderer, locks);
  requestAnimationFrame(frame);
} catch (error) {
  console.error(error);
  broken();
}

function broken() {
  sound.silence();
  $('broken').hidden = false;
  $('intro').hidden = $('hud').hidden = $('sound').hidden = true;
  parts.replaceChildren();
  state = 'broken';
}

function currentFace() {
  if (cam.toPitch > 0.95) return TOP;
  return ((Math.round(cam.toYaw / QUARTER) % 4) + 4) % 4;
}

function say(text, seconds = 0) {
  if (caption.textContent !== text) caption.textContent = text;
  noteUntil = seconds ? time + seconds : 0;
}
function hint(face = currentFace()) {
  if (face !== TOP) return say(locks[face].solved ? 'This side is finished with you.' : HINTS[face]);
  const n = locks.filter(l => l.solved).length;
  if (n === 4) return say('Press the seal and don’t let go.');
  say(`Four bolts hold the lid. ${['None are', 'One is', 'Two are', 'Three are'][n]} drawn.`);
}

// Buttons for the parts on the side facing the camera.
let shownFace = -1, wantFocus = false;
function layParts(face) {
  shownFace = face;
  const refocus = wantFocus || parts.contains(document.activeElement);
  wantFocus = false;
  parts.replaceChildren();
  $('lid').textContent = face === TOP ? 'Look at the locks' : 'Look at the lid';
  const count = [4, 6, 5, 9, 1][face];
  for (let i = 0; i < count; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.part = i;
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) scene.hover = [face, i]; });
    b.addEventListener('blur', () => { scene.hover = null; });
    if (face === TOP) sealKeys(b);
    else b.addEventListener('click', () => press(face, i));
    parts.append(b);
  }
  if (face === 2) parts.prepend(parts.lastChild); // hear it before answering it
  label();
  if (refocus) parts.firstElementChild.focus();
}
// Hold Enter or Space, like the mouse. Screen readers can only click, so a click starts it and another stops it.
function sealKeys(b) {
  const isHoldKey = e => e.key === 'Enter' || e.key === ' ';
  b.addEventListener('keydown', e => {
    if (!isHoldKey(e)) return;
    e.preventDefault();
    if (!e.repeat) startHold();
  });
  b.addEventListener('keyup', e => {
    if (!isHoldKey(e)) return;
    e.preventDefault();
    stopHold();
  });
  b.addEventListener('blur', () => { if (!drag) stopHold(); }); // a mouse press on the seal also blurs this
  b.addEventListener('click', () => holding ? stopHold() : startHold());
}
function label() {
  const face = shownFace, lock = locks[face];
  for (const b of parts.children) {
    const i = +b.dataset.part;
    let text;
    if (face === 0) {
      const n = lock.notch(i);
      text = `Ring ${i + 1} from the outside, ${n ? `${8 - n} notch${n === 7 ? '' : 'es'} from the crack` : 'in line'}`;
    } else if (face === 1) text = `Tooth ${i + 1}, ${lock.out[i] ? 'pulled' : 'in the gum'}`;
    else if (face === 2) text = i === 4 ? 'Hear it knock' : `Knock ${PLATE_NAMES[i]}`;
    else if (face === 3) {
      const t = lock.cells[i], where = p => `row ${Math.floor(p / 3) + 1}, column ${p % 3 + 1}`;
      text = t === Tiles.GAP && !lock.solved ? `Gap at ${where(i)}` : `Tile at ${where(i)}, belongs at ${where(t)}`;
    } else text = locks.every(l => l.solved) ? 'Press the seal and hold' : 'The seal, bolted down';
    b.setAttribute('aria-label', text);
  }
}

function press(face, i) {
  if (state !== 'play') return;
  if (face === TOP) return;
  const lock = locks[face];
  if (lock.solved) return;
  if (face === 0) { lock.press(i); sound.ratchet(); }
  if (face === 1) { lock.press(i); sound.squelch(); }
  if (face === 2) { if (i === 4) return playKnocks(); if (!answer(i)) return; }
  if (face === 3) {
    if (lock.press(i)) sound.slide();
    else {
      sound.stuck();
      say('Only the tiles beside the gap can move.', 3);
    }
  }
  label();
  if (lock.solved) solved(face);
}

function playKnocks(delay = 0) {
  const lock = locks[2];
  lock.restart();
  $('heard').textContent = '';
  playback = { seq: lock.sequence, next: 0, at: time + delay };
  say(`Listen. ${['Three', 'Four', 'Five'][lock.round]} knocks.`);
}
function answer(i) {
  if (playback) {
    say('Let it finish knocking.', 2);
    return false;
  }
  strike(i);
  const result = locks[2].press(i);
  if (result === 'wrong') {
    sound.wrong();
    say('Wrong. It will knock again.');
    playKnocks(1.4);
    say('Wrong. It will knock again.');
  } else if (result === 'round') {
    playKnocks(1.4);
    say('Yes. And again.');
  }
  return true;
}
function strike(i) {
  scene.pressed[i] = 1;
  scene.plateGlow[i] = 1;
  sound.knock(i);
}

function solved(face) {
  solvedCount = locks.filter(l => l.solved).length;
  sound.bolt();
  if (face === 1) sound.fall();
  say(BOLTS[solvedCount - 1], 5);
  document.title = ['Do not open it', 'Do not open it', 'It heard that', 'It is awake', 'Let it out'][solvedCount];
}

function startHold() {
  if (state !== 'play') return;
  if (!locks.every(l => l.solved)) { sound.stuck(); return hint(TOP); }
  holding = true;
  say('Don’t let go.');
}
function stopHold() {
  if (!holding) return;
  holding = false;
  if (state === 'play') hint(TOP);
}

function turn(by) {
  if (state !== 'play') return;
  stopHold();
  if (cam.toPitch > 0.95) cam.toPitch = 0.34;
  cam.toYaw = (Math.round(cam.toYaw / QUARTER) + by) * QUARTER;
}
function toggleLid() {
  if (state !== 'play') return;
  stopHold();
  cam.toPitch = cam.toPitch > 0.95 ? 0.34 : LID_PITCH;
}

// Pointer: drag to turn the box, click a part to use it.
let drag = null;
function rayAt(clientX, clientY) {
  const w = canvas.clientWidth, h = canvas.clientHeight, t = Math.tan(FOV / 2);
  const x = (clientX / w * 2 - 1) * t * w / h, y = (1 - clientY / h * 2) * t;
  const f = view.forward, r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  return norm(f.map((v, i) => v + r[i] * x + u[i] * y));
}
function pick(e) {
  const ray = rayAt(e.clientX, e.clientY);
  let best = null;
  FACE.forEach((m, face) => {
    const n = apply(m, [0, 0, 1], 0).slice(0, 3), facing = -dot(n, ray);
    if (facing < 0.12) return;
    const depth = face === TOP ? 0.98 : 0.9;
    const t = (dot(n, view.eye) - depth) / facing;
    const p = view.eye.map((v, i) => v + ray[i] * t);
    const x = dot(p, apply(m, [1, 0, 0], 0)), y = dot(p, apply(m, [0, 1, 0], 0));
    const part = scene.hit(face, x, y);
    if (part !== null && (!best || t < best.t)) best = { face, part, t };
  });
  return best;
}

canvas.addEventListener('pointerdown', e => {
  if (state !== 'play' || drag || e.button) return;
  canvas.setPointerCapture(e.pointerId);
  const hit = pick(e);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: cam.toYaw, pitch: cam.toPitch, hit, moved: false };
  if (hit?.face === TOP) startHold();
});
canvas.addEventListener('pointermove', e => {
  pointer.x = e.clientX / canvas.clientWidth * 2 - 1;
  pointer.y = e.clientY / canvas.clientHeight * 2 - 1;
  if (state !== 'play') return;
  if (!drag) {
    const hit = pick(e);
    scene.hover = hit && [hit.face, hit.part];
    canvas.classList.toggle('over', Boolean(hit) && !(hit.face < TOP && locks[hit.face].solved));
    return;
  }
  if (e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > (holding ? 40 : 7)) {
    drag.moved = true;
    stopHold();
    scene.hover = null;
    canvas.classList.add('dragging');
  }
  if (drag.moved) {
    cam.toYaw = drag.yaw - dx * 0.0075;
    cam.toPitch = clamp(drag.pitch + dy * 0.006, 0.1, 1.3);
  }
});
function release(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { hit, moved } = drag;
  drag = null;
  stopHold();
  canvas.classList.remove('dragging');
  if (!moved && hit && e.type === 'pointerup') press(hit.face, hit.part);
  if (e.pointerType === 'touch') scene.hover = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);
canvas.addEventListener('pointerleave', () => { if (!drag && scene) { scene.hover = null; canvas.classList.remove('over'); } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  if (state === 'end') return;
  broken();
  $('broken').firstElementChild.textContent = 'The candle went out. Reload the page to light it again.';
  $('broken').lastElementChild.hidden = true;
});

$('left').addEventListener('click', () => turn(-1));
$('right').addEventListener('click', () => turn(1));
$('lid').addEventListener('click', toggleLid);
$('sound').addEventListener('click', () => { sound.setMuted(!sound.isMuted()); showSound(); });
$('begin').addEventListener('click', () => begin(false));
$('begin-quiet').addEventListener('click', () => begin(true));
$('again').addEventListener('click', () => location.reload());
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft') turn(-1);
  else if (e.key === 'ArrowRight') turn(1);
  else if (e.key === 'ArrowUp' && cam.toPitch < 0.95 || e.key === 'ArrowDown' && cam.toPitch > 0.95) toggleLid();
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

function showSound() { $('sound').textContent = sound.isMuted() ? 'Unmute' : 'Mute'; }

function begin(quiet) {
  if (state !== 'intro') return;
  sound.start(quiet);
  showSound();
  state = 'play';
  document.body.classList.remove('waiting');
  $('intro').hidden = true;
  $('hud').hidden = $('sound').hidden = false;
  wantFocus = true;
  cam.toYaw = 0;
  cam.toPitch = 0.34;
}

function openBox() {
  state = 'opening';
  openedAt = time;
  holding = false;
  scene.hover = null;
  memory.set();
  $('story').focus();
  parts.replaceChildren();
  $('hud').hidden = true;
  cam.toPitch = 0.98;
  cam.toYaw = Math.round(cam.toYaw / QUARTER) * QUARTER;
  sound.room(0);
}
const cues = [
  [0.3, () => tell('The seal drops into the box.')],
  [0.9, () => { sound.creak(3); tell('The lid folds open.'); }],
  [3.6, () => sound.knock(3, 0.5)], // the seal reaches the bottom, much later than it should
  [3.9, () => tell('Something round is rising out of the dark.')],
  [6.1, () => { sound.squelch(); tell('It is an eye. It opens, looks left, looks right, and finds you.'); }],
  [9.7, () => { if (!calm.matches) sound.scream(); }],
];
const tell = text => { $('story').textContent = text; };
let cue = 0;
function opening(dt) {
  const t = time - openedAt, e = scene.eye;
  while (cue < cues.length && t >= cues[cue][0]) cues[cue++][1]();
  scene.hold = 1;
  scene.sealDrop = clamp((t - 0.3) / 0.8);
  scene.open = clamp((t - 0.9) / 3);
  e.rise = clamp((t - 3.9) / 1.8);
  const look = t < 6.9 ? [-0.45, 0.1] : t < 7.7 ? [0.5, 0.2] : [0, 0];
  e.yaw = chase(e.yaw, look[0], 13, dt);
  e.pitch = chase(e.pitch, look[1], 13, dt);
  const blink = t > 8.2 && t < 8.34;
  e.lid = chase(e.lid, t < 6 || blink ? 0 : t < 8.2 ? 0.55 : 0.95, blink ? 40 : 9, dt);
  e.pupil = chase(e.pupil, t < 7.7 ? 0.32 : t < 9.4 ? 0.12 : 0.46, 5, dt);
  e.lunge = calm.matches ? 0 : ease((t - 9.65) / 0.22);
  if (t > 10.15) end();
}
function end() {
  state = 'end';
  sound.silence();
  $('sound').hidden = true;
  tell('Dark.');
  document.title = 'The box is empty';
  $('end').hidden = false;
  const show = (id, ms) => setTimeout(() => {
    $(id).classList.add('shown');
    if (id === 'again') $(id).focus();
  }, ms);
  show('end-1', 2200);
  show('end-2', 5000);
  show('again', 7200);
}

function frame(now) {
  if (state === 'broken' || state === 'end') return;
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000 || 0;
  const dt = Math.min(raw, 0.3);
  last = now;
  time += dt;

  // Draw fewer pixels on slow machines, and try again if things speed up.
  if (raw < 3) {
    frames++;
    frameTime += raw;
    if (frameTime > 2) {
      const average = frameTime / frames;
      if (average > 0.042 && renderer.quality > 0.45) renderer.quality *= 0.75;
      else if (average < 0.036 && renderer.quality < 1 && raises++ < 3) renderer.quality = Math.min(1, renderer.quality / 0.75);
      frames = frameTime = 0;
    }
  }

  if (state === 'play') {
    if (playback && time >= playback.at) {
      if (playback.next < playback.seq.length) {
        const i = playback.seq[playback.next++];
        strike(i);
        playback.at = time + 0.72;
      } else {
        const order = playback.seq.map(i => PLATE_NAMES[i]).join(', ');
        playback = null;
        say('Your turn.');
        $('heard').textContent = `It knocked ${order}.`;
      }
    }
    const face = currentFace();
    if (face !== shownFace) {
      layParts(face);
      if (playback && face !== 2) playback = null;
      hint(face);
    } else if (noteUntil && time > noteUntil && !playback) hint();
    if (holding) {
      scene.hold = Math.min(1, scene.hold + dt / HOLD_SECONDS);
      if (scene.hold >= 1) openBox();
    } else scene.hold = Math.max(0, scene.hold - dt * 1.4);
  }
  if (state === 'opening') opening(dt);

  // Camera
  cam.yaw = chase(cam.yaw, cam.toYaw + (state === 'intro' && !calm.matches ? Math.sin(time * 0.15) * 0.12 : 0), 6, dt);
  cam.pitch = chase(cam.pitch, cam.toPitch, state === 'opening' ? 1.5 : 6, dt);
  const aspect = canvas.clientWidth / canvas.clientHeight || 1;
  const dist = Math.max(6.1, 1.46 / (Math.tan(FOV / 2) * aspect) + 1) * cam.far;
  cam.low = chase(cam.low, state === 'intro' ? -1.4 : -0.22, 3, dt);
  cam.far = chase(cam.far, state === 'intro' ? 1.3 : 1, 3, dt);
  const breath = calm.matches ? 0 : Math.sin(time * 0.7) * 0.012;
  const target = [0, cam.low, 0];
  view.eye = [
    Math.sin(cam.yaw) * Math.cos(cam.pitch) * dist,
    target[1] + (Math.sin(cam.pitch) + breath) * dist,
    Math.cos(cam.yaw) * Math.cos(cam.pitch) * dist,
  ];
  view.forward = norm(sub(target, view.eye));

  // The candle follows the pointer.
  pointer.sx = chase(pointer.sx, clamp(pointer.x, -1, 1), 5, dt);
  pointer.sy = chase(pointer.sy, clamp(pointer.y, -1, 1), 5, dt);
  const right = norm(cross(view.forward, [0, 1, 0]));
  const toEye = norm([view.eye[0], 0, view.eye[2]]);
  const reach = 2.5;
  view.light = [0, 1, 2].map(i => toEye[i] * reach + right[i] * pointer.sx * 2.3);
  view.light[1] = 1.75 - pointer.sy * 1.05 + (cam.pitch > 0.8 ? (cam.pitch - 0.8) * 2 : 0) + scene.open * 0.9;
  const flicker = calm.matches ? 1 : 1 + 0.05 * Math.sin(time * 9.1) * Math.sin(time * 5.3) + 0.035 * Math.sin(time * 23) * Math.sin(time * 3.7);
  let glow = 58 * (1 - solvedCount * 0.055);
  if (state === 'opening') {
    const t = time - openedAt;
    glow = mix(glow, 52, clamp(t)) * (!calm.matches && t > 9.4 && t < 9.65 ? 0.12 : 1);
  }
  view.power = chase(view.power, glow, state === 'opening' && time - openedAt > 9.4 ? 30 : 2.2, dt) * mix(1, flicker, 0.9);
  view.rim = state === 'opening' ? 0.35 : 1;

  // Something watches from the dark on the far side until the light gets near it.
  if (solvedCount >= 2 && state === 'play' && cam.pitch < 0.42 && !drag) {
    if (view.watch < 0.02) view.watchAngle = cam.yaw + Math.PI + (Math.sin(time) > 0 ? 0.42 : -0.42);
    const seen = Math.abs(pointer.sx) < 0.75 && pointer.sy < -0.35;
    view.watch = chase(view.watch, seen ? 0 : 1, seen ? 9 : 0.35, dt);
  } else view.watch = chase(view.watch, 0, 8, dt);

  view.time = time;
  view.vp = mul(perspective(FOV, aspect, 0.3, 40), lookAt(view.eye, target));
  scene.gaze = [clamp(pointer.sx * 1.3, -1, 1), clamp(-pointer.sy * 1.3, -1, 1)];
  scene.calm = calm.matches;
  scene.update(dt, time, view);
  renderer.resize();
  renderer.draw(scene.objects, view);
  placeParts();

  if (state === 'play' || state === 'opening') {
    const t = time - openedAt;
    const rate = state === 'opening' ? (t < 3.5 ? 1.9 : 0) : solvedCount ? 0.7 + solvedCount * 0.12 + scene.hold * 1.2 : 0;
    sound.ambience(state === 'opening' ? (t < 1 ? 1 : 0) : solvedCount / 4, rate, state === 'opening' ? +(t > 5 && t < 9.4) : solvedCount >= 3 ? 0.8 : 0);
  }
}

function placeParts() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (const b of parts.children) {
    const c = apply(view.vp, scene.anchor(shownFace, +b.dataset.part));
    b.style.left = `${(c[0] / c[3] * 0.5 + 0.5) * w}px`;
    b.style.top = `${(0.5 - c[1] / c[3] * 0.5) * h}px`;
  }
}
