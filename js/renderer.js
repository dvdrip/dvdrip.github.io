import { turtleFrag, seaFrag, dust } from './turtle.js';
import { pointVert, pointFrag, flatVert, bodyFrag, lineVert, lineFrag, addFrag, postFrag } from './shaders.js';

const STAR = 0, DOT = 1, CLOUD = 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    // Light adds up over many faint points, so it needs more than 8 bits where the browser allows it.
    this.format = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8;
    this.quality = 1;
    this.points = this.program(pointVert, pointFrag);
    this.body = this.program(flatVert, bodyFrag);
    this.lines = this.program(lineVert, lineFrag);
    this.post = this.program(flatVert, postFrag);
    this.add = this.program(flatVert, addFrag);
    this.blank = gl.createVertexArray();
    this.image = gl.createTexture();
    this.buffer = gl.createFramebuffer();
    this.softImage = gl.createTexture();
    this.softBuffer = gl.createFramebuffer();
    this.maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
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
  mesh(data, stride, attributes) {
    const { gl } = this, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    attributes.forEach(([size, type, normalised, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, normalised, stride, offset);
    });
    gl.bindVertexArray(null);
    return { vao, count: data.byteLength / stride };
  }
  starMesh(data) { const { gl } = this; return this.mesh(data, 16, [[3, gl.FLOAT, false, 0], [2, gl.SHORT, false, 12]]); }
  dotMesh(data) { const { gl } = this; return this.mesh(data, 8, [[3, gl.SHORT, true, 0], [2, gl.UNSIGNED_BYTE, true, 6]]); }
  cloudMesh(data) { const { gl } = this; return this.mesh(data, 32, [[3, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 12], [3, gl.FLOAT, false, 20]]); }
  lineMesh(data) { const { gl } = this; return this.mesh(data, 16, [[3, gl.FLOAT, false, 0], [1, gl.FLOAT, false, 12]]); }

  earthMap(canvas) {
    const { gl } = this;
    this.map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  begin(view) {
    const { gl, canvas } = this;
    this.view = view;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    const w = Math.max(1, Math.round(canvas.clientWidth * this.dpr)), h = Math.max(1, Math.round(canvas.clientHeight * this.dpr));
    if (canvas.width !== w || canvas.height !== h || !this.sized) {
      canvas.width = w; canvas.height = h; this.sized = true;
      for (const [image, buffer, tw, th] of [[this.image, this.buffer, w, h], [this.softImage, this.softBuffer, Math.ceil(w / 3), Math.ceil(h / 3)]]) {
        gl.bindTexture(gl.TEXTURE_2D, image);
        gl.texImage2D(gl.TEXTURE_2D, 0, this.format, tw, th, 0, gl.RGBA, this.format === gl.RGBA8 ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
      }
    }
    this.proj = [view.f / (w / h), view.f];
    this.px = view.f * h / 2;
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
  }

  // Wide, blurry things are drawn a third of the size and stretched, which costs a ninth as much.
  soft(paint) {
    const { gl, canvas } = this, { px, dpr } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.softBuffer);
    gl.viewport(0, 0, Math.ceil(canvas.width / 3), Math.ceil(canvas.height / 3));
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.px = px / 3; this.dpr = dpr / 3;
    paint();
    this.px = px; this.dpr = dpr;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(this.add.p);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.softImage);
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
  dots(mesh, place, { size, min, max, a, b, region, regionCol, hole, slab }) {
    const { gl } = this, u = this.setPoints(DOT, place);
    gl.uniform4f(u.uSize, size, min, Math.min(max, this.maxPoint), 0);
    gl.uniform3fv(u.uColA, a);
    gl.uniform3fv(u.uColB, b);
    gl.uniform4fv(u.uRegion, region ?? [0, 0, 0, 0]);
    gl.uniform3fv(u.uRegionCol, regionCol ?? [0, 0, 0]);
    gl.uniform2fv(u.uHole, hole ?? [0, 0]);
    gl.uniform1f(u.uSlab, slab ?? 0);
    this.run(mesh);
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

  sphere(kind, { centre, radius, sun, ground, gain, time }) {
    const { gl, canvas } = this, { p, u } = this.body;
    // Only touch the part of the screen the sphere can cover.
    const dist = Math.hypot(...centre), reach = radius * (kind === 0 ? 1.16 : 1.02);
    if (dist > reach && kind !== 3) {
      if (centre[2] > reach) return;
      const r = reach / Math.sqrt(dist * dist - reach * reach) * this.px * dist / Math.max(1e-6, -centre[2]) * 1.15 + 3;
      const x = canvas.width / 2 + centre[0] / -centre[2] * this.px, y = canvas.height / 2 * (1 + this.view.lift) + centre[1] / -centre[2] * this.px;
      const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
      const w = Math.min(canvas.width, Math.ceil(x + r)) - x0, h = Math.min(canvas.height, Math.ceil(y + r)) - y0;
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
    gl.uniform1f(u.uTime, time ?? 0);
    gl.uniform1i(u.uMap, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    this.run({ vao: this.blank }, gl.TRIANGLES, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  // Everything past the edge takes a moment to prepare, so ask for it early and it gets ready in the background.
  hatch() {
    if (this.eggs) return;
    const { gl } = this;
    this.eggs = [turtleFrag, seaFrag].map(fs => {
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
    [this.beast, this.sea] = eggs.map(p => this.uniforms(p));
    this.dust = this.cloudMesh(dust());
    return 'yes';
  }
  turtle(place) {
    const specks = { rot: this.view.rot, off: place.centre, scale: place.radius, gain: place.gain };
    this.soft(() => this.past(this.sea, place));
    this.clouds(this.dust, specks, 1.3, 90);
    this.past(this.beast, place);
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
  line(mesh, { rot, off, scale }, colour) {
    const { gl } = this, { p, u } = this.lines;
    gl.useProgram(p);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix3fv(u.uRot, false, rot);
    gl.uniform3fv(u.uOff, off);
    gl.uniform1f(u.uScale, scale);
    gl.uniform2fv(u.uProj, this.proj);
    gl.uniform1f(u.uLift, this.view.lift);
    gl.uniform4fv(u.uCol, colour);
    this.run(mesh, gl.LINE_STRIP);
  }
}
