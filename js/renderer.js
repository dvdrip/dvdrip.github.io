import { turtleFrag, scoutFrag, seaFrag, dust } from './turtle.js';
import { pointVert, pointFrag, flatVert, bodyFrag, cloudFrag, auroraFrag, lineVert, lineFrag, addFrag, postFrag } from './shaders.js';

import { FLOAT, DEEP } from './ground.js';
import { puffs, PUFFS } from './puffs.js';

const STAR = 0, DOT = 1, CLOUD = 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    // Light adds up over many faint points, so it needs more than 8 bits where the browser allows it.
    this.format = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
    this.quality = 1;
    this.shelves = {};
    this.points = this.program(pointVert, pointFrag);
    this.body = this.program(flatVert, bodyFrag);
    this.puffy = this.program(flatVert, cloudFrag);
    this.lights = this.program(flatVert, auroraFrag);
    this.lines = this.program(lineVert, lineFrag);
    this.post = this.program(flatVert, postFrag);
    this.add = this.program(flatVert, addFrag);
    this.blank = gl.createVertexArray();
    this.none = this.picture(new ImageData(1, 1));
    this.puffs = this.block(puffs(), PUFFS.size);
    this.steps = 12;   // how closely to look through the clouds
    this.image = gl.createTexture();
    this.buffer = gl.createFramebuffer();
    this.softImage = gl.createTexture();
    this.softBuffer = gl.createFramebuffer();
    this.puffImage = gl.createTexture();
    this.puffBuffer = gl.createFramebuffer();
    this.maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  }

  // A small solid block of brightness that repeats
  block(data, side) {
    const { gl } = this, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, side, side, side, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.generateMipmap(gl.TEXTURE_3D);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }
  program(vs, fs) {
    const { gl } = this, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    return this.uniforms(p);
  }
  uniforms(p) {
    const { gl } = this, u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  // attributes: [size, type, normalised, offset] for each shader input
  drop({ vao, store }) { this.gl.deleteVertexArray(vao); this.gl.deleteBuffer(store); }
  mesh(data, stride, attributes) {
    const { gl } = this, vao = gl.createVertexArray(), store = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, store);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    attributes.forEach(([size, type, normalised, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, normalised, stride, offset);
    });
    gl.bindVertexArray(null);
    return { vao, store, count: data.byteLength / stride };
  }
  starMesh(data) { const { gl } = this; return this.mesh(data, 16, [[3, gl.FLOAT, false, 0], [2, gl.SHORT, false, 12]]); }
  dotMesh(data) { const { gl } = this; return this.mesh(data, 8, [[3, gl.SHORT, true, 0], [2, gl.UNSIGNED_BYTE, true, 6]]); }
  cloudMesh(data) { const { gl } = this; return this.mesh(data, 32, [[3, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 12], [3, gl.FLOAT, false, 20]]); }
  lineMesh(data) { const { gl } = this; return this.mesh(data, 16, [[3, gl.FLOAT, false, 0], [1, gl.FLOAT, false, 12]]); }

  // A picture that wraps round a globe. Colours are kept as light; grey ones just as numbers.
  picture(image, grey) {
    const { gl } = this, map = gl.createTexture(), fine = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, grey ? gl.R8 : gl.SRGB8_ALPHA8, grey ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    image.close?.();
    return map;
  }

  begin(view) {
    const { gl, canvas } = this;
    this.view = view;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    const w = Math.max(1, Math.round(canvas.clientWidth * this.dpr)), h = Math.max(1, Math.round(canvas.clientHeight * this.dpr));
    if (canvas.width !== w || canvas.height !== h || !this.sized) {
      canvas.width = w; canvas.height = h; this.sized = true;
      // Thick clouds take the most work, so however big the screen is, they get half a million pixels at most.
      const less = this.less = Math.min(0.5, Math.sqrt(520000 / (w * h)));
      for (const [image, buffer, tw, th] of [[this.image, this.buffer, w, h], [this.softImage, this.softBuffer, Math.ceil(w / 3), Math.ceil(h / 3)], [this.puffImage, this.puffBuffer, Math.ceil(w * less), Math.ceil(h * less)]]) {
        gl.bindTexture(gl.TEXTURE_2D, image);
        gl.texImage2D(gl.TEXTURE_2D, 0, this.format, tw, th, 0, gl.RGBA, this.format === gl.RGBA8 ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
      }
    }
    this.w = w; this.h = h;
    this.proj = [view.f / (w / h), view.f];
    this.px = view.f * h / 2;
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
  }

  third(paint) { this.smaller(1 / 3, this.softBuffer, paint); }
  smaller(size, buffer, paint) {
    const { gl, px, dpr, w, h } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    this.w = Math.ceil(w * size); this.h = Math.ceil(h * size); this.px = px * size; this.dpr = dpr * size;
    gl.viewport(0, 0, this.w, this.h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    paint();
    Object.assign(this, { px, dpr, w, h });
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.viewport(0, 0, w, h);
  }
  // Wide, blurry things are drawn a third of the size and stretched, which costs a ninth as much.
  soft(paint) {
    this.third(paint);
    this.addUp(this.softImage);
  }
  addUp(image) {
    const { gl } = this;
    gl.useProgram(this.add.p);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.uniform1i(this.add.u.uImage, 0);
    this.run({ vao: this.blank }, gl.TRIANGLES, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  setPoints(kind, { rot, off, scale, gain, dust }) {
    const { gl } = this, { p, u } = this.points;
    gl.useProgram(p);
    gl.blendFunc(dust ? gl.ZERO : gl.ONE, dust ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    gl.uniform1i(u.uKind, kind);
    gl.uniform1i(u.uDust, dust ? 1 : 0);
    gl.uniformMatrix3fv(u.uRot, false, rot);
    gl.uniform3fv(u.uOff, off);
    gl.uniform1f(u.uScale, scale);
    gl.uniform2fv(u.uProj, this.proj);
    gl.uniform1f(u.uLift, this.view.lift);
    gl.uniform1f(u.uPx, this.px);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniform1f(u.uGain, gain);
    return u;
  }
  run(mesh, mode = this.gl.POINTS, count = mesh.count) {
    const { gl } = this;
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(mode, 0, count);
  }
  stars(mesh, place, lightYears, faintest) {
    const { gl } = this, u = this.setPoints(STAR, place);
    gl.uniform1f(u.uD, lightYears);
    gl.uniform4f(u.uSize, faintest, 0, 0, 0);
    this.run(mesh);
  }
  dots(mesh, place, { size, min, max, a, b, region, regionCol, hole, slab, share = 1 }) {
    const { gl } = this, u = this.setPoints(DOT, place);
    gl.uniform4f(u.uSize, size, min, Math.min(max, this.maxPoint), 0);
    gl.uniform3fv(u.uColA, a);
    gl.uniform3fv(u.uColB, b);
    gl.uniform4fv(u.uRegion, region ?? [0, 0, 0, 0]);
    gl.uniform3fv(u.uRegionCol, regionCol ?? [0, 0, 0]);
    gl.uniform2fv(u.uHole, hole ?? [0, 0]);
    gl.uniform1f(u.uSlab, slab ?? 0);
    this.run(mesh, gl.POINTS, Math.round(mesh.count * share));
  }
  clouds(mesh, place, min, max, share = 1) {
    const { gl } = this, u = this.setPoints(CLOUD, place);
    gl.uniform4f(u.uSize, min, Math.min(max, this.maxPoint), 0, 0);
    this.run(mesh, gl.POINTS, Math.round(mesh.count * share));
  }
  // One soft round light, for the Sun and planets.
  light(at, pixels, colour, gain, core = false) {
    const { gl } = this, u = this.setPoints(CLOUD, { rot: [1, 0, 0, 0, 1, 0, 0, 0, 1], off: at, scale: 1, gain });
    gl.uniform4f(u.uSize, pixels, pixels, 0, 0);
    gl.bindVertexArray(this.blank);
    gl.vertexAttrib3f(0, 0, 0, 0);
    gl.vertexAttrib2f(1, pixels * this.dpr * Math.hypot(...at) / this.px, 1);
    gl.vertexAttrib3fv(2, colour);
    gl.drawArrays(gl.POINTS, 0, 1);
    if (core) this.light(at, pixels * 0.3, [1, 1, 1], gain * 2);
  }

  // Room for sharp pieces of the ground, clouds or lights
  shelve(name, slots, side, { across, down }) {
    const { gl } = this, grey = name !== 'ground', pieces = gl.createTexture(), which = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, pieces);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, grey ? gl.R8 : gl.SRGB8_ALPHA8, side, side, slots);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    gl.bindTexture(gl.TEXTURE_2D, which);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, across, down);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.shelves[name] = { grey, pieces, which, table: new Uint8Array(across * down * 2), across, down };
  }
  putPiece(name, slot, image) {
    const { gl } = this, { grey, pieces } = this.shelves[name];
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, pieces);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, slot, image.width, image.height, 1, grey ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    image.close?.();
  }
  listPieces(name, held) {
    const { gl } = this, { which, table, across, down } = this.shelves[name];
    table.fill(0);
    for (const [key, { slot, shown }] of held) { table[key * 2] = slot; table[key * 2 + 1] = shown * 255; }
    gl.bindTexture(gl.TEXTURE_2D, which);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, across, down, gl.RG, gl.UNSIGNED_BYTE, table);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  sphere(kind, place) {
    const { gl } = this, { centre, radius } = place, puffy = kind === 0 && radius * DEEP * this.px / Math.hypot(...centre) > 1.4;
    if (puffy) {
      gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, null);   // not while it is being drawn
      this.smaller(this.less, this.puffBuffer, () => this.ball(this.puffy, kind, place, DEEP));
      gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, this.puffImage);
    }
    this.ball(this.body, kind, place, puffy ? DEEP : 0);
    if (puffy) { gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); }
  }
  aurora({ centre, radius, sun, ground, gain }, seconds) {
    const { gl } = this, { p, u } = this.lights, big = (radius * this.px / this.dpr / Math.hypot(...centre) - 40) / 80;
    if (big <= 0) return;   // too far off to see it
    this.smaller(this.less, this.puffBuffer, () => {
      gl.useProgram(p);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform2fv(u.uProj, this.proj);
      gl.uniform1f(u.uLift, this.view.lift);
      gl.uniform3fv(u.uCentre, centre);
      gl.uniform1f(u.uRadius, radius);
      gl.uniform3fv(u.uSun, sun);
      gl.uniformMatrix3fv(u.uGround, false, ground);
      gl.uniform1f(u.uPx, this.px);
      gl.uniform1f(u.uGain, gain * Math.min(1, big));
      gl.uniform1f(u.uTime, seconds % 3600);
      this.run({ vao: this.blank }, gl.TRIANGLES, 3);
    });
    this.addUp(this.puffImage);
  }
  ball({ p, u }, kind, { centre, radius, sun, ground, gain, turn, maps = [], close }, deep) {
    const { gl, w: wide, h: high } = this;
    // Only touch the part of the screen the sphere can cover.
    const dist = Math.hypot(...centre), reach = radius * (kind === 0 ? 1.16 : 1.02);
    if (dist > reach && kind !== 3) {
      if (centre[2] > reach) return;
      const r = reach / Math.sqrt(dist * dist - reach * reach) * this.px * dist / Math.max(1e-6, -centre[2]) * 1.15 + 3;
      const x = wide / 2 + centre[0] / -centre[2] * this.px, y = high / 2 * (1 + this.view.lift) + centre[1] / -centre[2] * this.px;
      const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
      const w = Math.min(wide, Math.ceil(x + r)) - x0, h = Math.min(high, Math.ceil(y + r)) - y0;
      if (!(w > 0 && h > 0)) return;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, y0, w, h);
    }
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(u.uBody, kind);
    gl.uniform2fv(u.uProj, this.proj);
    gl.uniform1f(u.uLift, this.view.lift);
    gl.uniform1f(u.uPx, this.px);
    gl.uniform3fv(u.uCentre, centre);
    gl.uniform1f(u.uRadius, radius);
    gl.uniform3fv(u.uSun, sun ?? [0, 0, 1]);
    gl.uniformMatrix3fv(u.uGround, false, ground);
    gl.uniform1f(u.uGain, gain);
    gl.uniform1f(u.uTurn, turn ?? 0);
    [u.uMap, u.uClouds, u.uLights].forEach((at, i) => {
      gl.uniform1i(at, i);
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, maps[i] ?? this.none);
    });
    // Kept apart from the others even when unused: two kinds of picture may not share a place.
    gl.uniform1i(u.uClose, close ? 1 : 0);
    gl.uniform1f(u.uFloat, FLOAT);
    gl.uniform1f(u.uDeep, deep);
    gl.uniform1i(u.uSteps, Math.round(this.steps * this.quality));
    gl.uniform1i(u.uPuffs, 9); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_3D, this.puffs);
    gl.uniform1i(u.uPuffy, 10);
    [['ground', u.uGroundIn, u.uGroundAt], ['clouds', u.uCloudsIn, u.uCloudsAt], ['lights', u.uLightsIn, u.uLightsAt]].forEach(([name, pieces, which], i) => {
      gl.uniform1i(pieces, 3 + i * 2); gl.uniform1i(which, 4 + i * 2);
      if (!close) return;
      gl.activeTexture(gl.TEXTURE3 + i * 2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shelves[name]?.pieces ?? null);
      gl.activeTexture(gl.TEXTURE4 + i * 2); gl.bindTexture(gl.TEXTURE_2D, this.shelves[name]?.which ?? this.none);
    });
    gl.activeTexture(gl.TEXTURE0);
    this.run({ vao: this.blank }, gl.TRIANGLES, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  // Everything past the edge takes a moment to prepare, so ask for it early and it gets ready in the background.
  hatch() {
    if (this.eggs) return;
    const { gl } = this;
    this.eggs = [turtleFrag, seaFrag, scoutFrag].map(fs => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, flatVert], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      return p;
    });
  }
  // 'yes', 'no' (this device can't draw it) or 'wait'
  hatched() {
    if (this.beast) return 'yes';
    if (this.barren) return 'no';
    this.hatch();
    const { gl, eggs } = this, ext = gl.getExtension('KHR_parallel_shader_compile');
    if (gl.isContextLost() || (ext && !eggs.every(p => gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)))) return 'wait';
    const bad = eggs.find(p => !gl.getProgramParameter(p, gl.LINK_STATUS));
    if (bad) { this.barren = true; console.warn('No turtle on this device', gl.getProgramInfoLog(bad)); return 'no'; }
    [this.beast, this.sea, this.scout] = eggs.map(p => this.uniforms(p));
    this.dust = this.cloudMesh(dust());
    return 'yes';
  }
  turtle(place) {
    const { gl } = this;
    const specks = { rot: this.view.rot, off: place.centre, scale: place.radius, gain: place.gain };
    this.soft(() => this.past(this.sea, place));
    this.clouds(this.dust, specks, 1.3, 90);
    // A quick look at a third of the size finds roughly how far away it is, so the full picture needs few steps.
    const scouted = this.format !== gl.RGBA8;
    if (scouted) this.third(() => { gl.disable(gl.BLEND); this.past(this.scout, place); gl.enable(gl.BLEND); });
    gl.useProgram(this.beast.p);
    gl.uniform1i(this.beast.u.uScouted, scouted ? 1 : 0);
    gl.uniform1i(this.beast.u.uNear, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scouted ? this.softImage : null);
    this.past(this.beast, place);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.clouds(this.dust, { ...specks, gain: specks.gain * 0.8 }, 1.3, 90, 0.12);   // some of it in front
  }
  past({ p, u }, { centre, radius, ground, gain, time }) {
    const { gl } = this;
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2fv(u.uProj, this.proj);
    gl.uniform1f(u.uLift, this.view.lift);
    gl.uniform1f(u.uPx, this.px);
    gl.uniform3fv(u.uCentre, centre);
    gl.uniform1f(u.uRadius, radius);
    gl.uniformMatrix3fv(u.uGround, false, ground);
    gl.uniform1f(u.uGain, gain);
    gl.uniform1f(u.uTime, time);
    this.run({ vao: this.blank }, gl.TRIANGLES, 3);
  }

  // Turns the collected light into a picture. Lines go on afterwards, where the browser smooths their edges.
  finish(fade) {
    const { gl } = this, { p, u } = this.post;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.image);
    gl.uniform1i(u.uImage, 0);
    gl.uniform1f(u.uGain, fade);
    this.run({ vao: this.blank }, gl.TRIANGLES, 3);
    gl.enable(gl.BLEND);
  }
  line(mesh, { rot, off, scale, ball = [0, 0, 0, 0] }, colour) {
    const { gl } = this, { p, u } = this.lines;
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix3fv(u.uRot, false, rot);
    gl.uniform3fv(u.uOff, off);
    gl.uniform1f(u.uScale, scale);
    gl.uniform2fv(u.uProj, this.proj);
    gl.uniform1f(u.uLift, this.view.lift);
    gl.uniform4fv(u.uCol, colour);
    gl.uniform4fv(u.uBall, ball);
    this.run(mesh, gl.LINE_STRIP);
  }
}
