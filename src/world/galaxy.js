// Motor de la galaxia: puntos WebGL con cámara en perspectiva. Sin librerías. No conoce React ni los datos: recibe posiciones y colores.
const VERT = `attribute vec3 aA,aB,aC;attribute vec4 aK;uniform mat4 uVP;uniform float uMix,uPx,uT,uMax,uSel,uDim;varying vec3 vC;varying vec2 vS;varying float vO;
void main(){float k=clamp(uMix*1.7-aK.y*.7,0.,1.);k=k*k*(3.-2.*k);vec3 p=mix(aA,aB,k);p.y+=sin(k*3.14159)*(aK.y-.5)*60.;vec4 c=uVP*vec4(p,1.);gl_Position=c;
 float px=uPx*aK.x/max(c.w,.05);float lit=aK.z;float near=smoothstep(.05,.9,c.w);px*=mix(.8,1.35,lit);px=mix(px,max(px,2.6),lit*(1.-uDim));
 float tw=.88+.12*sin(uT*1.3+aK.y*90.);vO=clamp(px*.8,.34,1.)*tw*mix(uDim,1.,lit)*near*aK.w;gl_PointSize=clamp(px*2.6,2.1,uMax);vS=vec2(gl_PointSize,lit);vC=aC;}`;
const FRAG = `precision mediump float;varying vec3 vC;varying vec2 vS;varying float vO;
void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q);if(d>1.)discard;float R=.385,b=smoothstep(7.,20.,vS.x);
 float core=smoothstep(R+.09,R-.02,d),halo=exp(-d*d*6.5)*.55+exp(-d*2.8)*.16;halo*=smoothstep(1.,.55,d);
 vec2 s=q/R;float z=sqrt(max(0.,1.-dot(s,s)));vec3 n=vec3(s.x,-s.y,z);float l=clamp(dot(n,normalize(vec3(-.55,.6,.62))),0.,1.);
 vec3 ball=vC*(.16+1.05*l)+pow(l,14.)*.25+vC*pow(1.-z,2.5)*.5;vec3 flat_=mix(vC,vec3(1.),.22);
 vec3 c=mix(flat_,ball,b)*core+vC*halo;float a=core*mix(.75,1.,b);gl_FragColor=vec4(c*vO,a*vO);}`;
const NEB_V = `attribute vec3 aA,aC;attribute float aR;uniform mat4 uVP;uniform float uPx,uMax,uO;varying vec3 vC;varying float vO;void main(){vec4 c=uVP*vec4(aA,1.);gl_Position=c;float px=uPx*aR/max(c.w,1.);gl_PointSize=min(px*2.7,uMax);vC=aC;vO=uO*smoothstep(uMax*1.4,uMax*.4,px)*smoothstep(4.,30.,c.w);}`;
const NEB_F = `precision mediump float;varying vec3 vC;varying float vO;void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q*vec2(1.,1.35));gl_FragColor=vec4(vC*exp(-d*d*4.5)*smoothstep(1.,.5,length(q))*vO,0.);}`;

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const program = (gl, vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return p; };
const turnTo = (from, to) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return from + d; };

export class Galaxy {
  // field: salida de constellation() · clouds: [{x,y,z,r,rgb}] · onFrame(galaxy) dibuja etiquetas encima
  constructor(canvas, field, clouds, { still = false, onFrame } = {}) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" }); if (!gl) throw new Error("webgl");
    Object.assign(this, { canvas, gl, field, clouds, still, onFrame, t: 0, raf: 0, last: 0, mix: 0, mixTo: 0, dim: 1, dimTo: 1, drift: !still, fov: 0.86, shift: [0, 0], shiftTo: [0, 0], fly: null, dead: false });
    this.home = { x: 0, y: 0, z: 0, dist: field.r * 1.72, yaw: 0.6, pitch: 0.92 }; this.cam = { ...this.home, dist: field.r * 3.4 };
    this.glow = new Uint8Array(field.n).fill(255); this.k = new Float32Array(4 * field.n);
    for (let i = 0; i < field.n; i++) this.k.set([field.size[i], field.seed[i], 1, 1], 4 * i);
    this.colors = new Float32Array(3 * field.n).fill(0.8); this.build();
    this.onLost = (e) => { e.preventDefault(); this.lost = true; }; this.onBack = () => { this.lost = false; this.build(); this.wake(); };
    canvas.addEventListener("webglcontextlost", this.onLost); canvas.addEventListener("webglcontextrestored", this.onBack);
    this.tick = this.tick.bind(this); this.onShow = () => document.hidden || this.wake(); document.addEventListener("visibilitychange", this.onShow);
  }
  build() {
    const { gl, field: f, clouds: q } = this, buf = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
    this.p = program(gl, VERT, FRAG); this.q = program(gl, NEB_V, NEB_F); this.max = Math.min(900, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]);
    this.b = { a: buf(f.a), b: buf(f.b), c: buf(this.colors, gl.DYNAMIC_DRAW), k: buf(this.k, gl.DYNAMIC_DRAW), na: buf(new Float32Array(q.flatMap((c) => [c.x, c.y, c.z]))), nc: buf(new Float32Array(q.flatMap((c) => c.rgb))), nr: buf(new Float32Array(q.map((c) => c.r))) };
    const names = (p, list) => Object.fromEntries(list.map((n) => [n, n[0] === "u" ? gl.getUniformLocation(p, n) : gl.getAttribLocation(p, n)]));
    this.l = names(this.p, ["aA", "aB", "aC", "aK", "uVP", "uMix", "uPx", "uT", "uMax", "uDim"]); this.m = names(this.q, ["aA", "aC", "aR", "uVP", "uPx", "uMax", "uO"]);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0.02, 0.035, 0.065, 1);
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); this.wake(); }
  paint(rgb) { this.colors = rgb; const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.b.c); gl.bufferData(gl.ARRAY_BUFFER, rgb, gl.DYNAMIC_DRAW); this.wake(); }
  // enciende solo un grupo; null = todas
  light(ids) { const n = this.field.n; this.lit = ids ? new Uint8Array(n) : null; if (ids) for (const i of ids) this.lit[i] = 1; for (let i = 0; i < n; i++) this.k[4 * i + 2] = !ids || this.lit[i] ? 1 : 0; this.send(); this.dimTo = ids ? 0.2 : 1; this.wake(); }
  hide(i) { if (this.hidden != null) this.k[4 * this.hidden + 3] = 1; this.hidden = i; if (i != null) this.k[4 * i + 3] = 0; this.send(); this.wake(); }
  send() { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.b.k); gl.bufferData(gl.ARRAY_BUFFER, this.k, gl.DYNAMIC_DRAW); }
  at(i) { const f = this.field, k0 = clamp(this.mix * 1.7 - f.seed[i] * 0.7, 0, 1), k = k0 * k0 * (3 - 2 * k0), j = 3 * i, o = (n) => f.a[j + n] + (f.b[j + n] - f.a[j + n]) * k; return [o(0), o(1) + Math.sin(k * Math.PI) * (f.seed[i] - 0.5) * 60, o(2)]; }
  // vuela hasta un punto; devuelve una promesa que se cumple al llegar (false si otra orden la interrumpe)
  go(to, ms = 1150) {
    this.fly?.done(false); const from = { ...this.cam }, end = { ...this.cam, ...to }; end.yaw = turnTo(from.yaw, end.yaw); this.drift = false;
    if (this.still || ms <= 0) { this.cam = end; this.shift = [...this.shiftTo]; this.wake(); return Promise.resolve(true); }
    return new Promise((done) => { this.fly = { from, to: end, ms, t0: 0, at: 0, done, far: Math.min(this.field.r * 1.2, Math.hypot(end.x - from.x, end.y - from.y, end.z - from.z)) }; this.wake(); });
  }
  move(dx, dy, pan) {
    const c = this.cam; if (this.fly) return; this.drift = false;
    if (pan) { const k = (2 * c.dist * Math.tan(this.fov / 2)) / this.h, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch); c.x -= k * (dx * cy + dy * sp * sy); c.z -= k * (-dx * sy + dy * sp * cy); c.y += k * dy * cp; }
    else { c.yaw -= dx * 0.0052; c.pitch = clamp(c.pitch + dy * 0.0045, this.mixTo ? -0.7 : -0.25, this.mixTo ? 0.7 : 1.45); }
    this.wake();
  }
  // acerca hacia el puntero: el punto bajo el cursor se queda donde está
  zoom(f, x = this.w / 2, y = this.h / 2) {
    if (this.fly) return; this.drift = false; const c = this.cam, d = clamp(c.dist * f, 2.2, this.field.r * 4), k = (2 * Math.tan(this.fov / 2)) / this.h, g = c.dist - d; c.dist = d; const px = (x - this.w / 2) * k * g, py = (y - this.h / 2) * k * g;
    const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch); c.x += px * cy + py * sp * sy; c.z += -px * sy + py * sp * cy; c.y -= py * cp; this.wake();
  }
  matrix() {
    const c = this.cam, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), ex = c.x + c.dist * cp * sy, ey = c.y + c.dist * sp, ez = c.z + c.dist * cp * cy;
    const X = [cy, 0, -sy], Z = [cp * sy, sp, cp * cy], Y = [-sp * sy, cp, -sp * cy], f = 1 / Math.tan(this.fov / 2), near = 0.05, far = this.field.r * 14, e = [ex, ey, ez], dot = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    const V = [X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, dot(X), dot(Y), dot(Z), 1], P = [(f * this.h) / this.w, 0, 0, 0, 0, f, 0, 0, -this.shift[0], -this.shift[1], (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
    return mul(P, V);
  }
  // posición en pantalla [x, y, profundidad, radio en píxeles]; profundidad ≤ 0 = detrás
  screen(p, size = 0) { const m = this.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w; return [((x + 1) * this.w) / 2, ((1 - y) * this.h) / 2, w, (size * this.h) / (2 * Math.tan(this.fov / 2) * Math.max(w, 0.05))]; }
  pick(x, y, reach = 14) {
    let best = -1, score = 1e9; if (!this.vp) return -1; const m = this.vp, f = this.field, s = this.h / (2 * Math.tan(this.fov / 2)), moved = this.mix > 0;
    for (let i = 0; i < f.n; i++) {
      if (this.lit && !this.lit[i]) continue; let px, py, pz; if (moved) [px, py, pz] = this.at(i); else { px = f.a[3 * i]; py = f.a[3 * i + 1]; pz = f.a[3 * i + 2]; }
      const w = m[3] * px + m[7] * py + m[11] * pz + m[15]; if (w < 0.6) continue;
      const dx = (((m[0] * px + m[4] * py + m[8] * pz + m[12]) / w + 1) * this.w) / 2 - x; if (dx > 90 || dx < -90) continue; const dy = ((1 - (m[1] * px + m[5] * py + m[9] * pz + m[13]) / w) * this.h) / 2 - y; if (dy > 90 || dy < -90) continue;
      const r = (f.size[i] * s) / w, d = Math.hypot(dx, dy); if (d > Math.max(reach, r * 1.05)) continue;
      const q = d - Math.min(r, 26) * 1.4 + w * 0.002; if (q < score) { score = q; best = i; }
    }
    return best;
  }
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.tick); }
  tick(now) {
    this.raf = 0; if (this.dead || this.lost || !this.w) return; const dt = Math.min(60, now - (this.last || now - 16)); this.last = now; this.t += dt / 1000; let busy = false;
    const near = (a, b, k) => { const v = a + (b - a) * (this.still ? 1 : 1 - Math.exp(-dt / k)); if (Math.abs(v - b) < 0.0015) return b; busy = true; return v; };
    if (this.fly) {
      const f = this.fly; f.t0 ||= now - 16; f.at = Math.min(1, (now - f.t0) / f.ms); const k = ease(f.at), o = f.from, e = f.to, c = this.cam, arc = Math.sin(Math.PI * k) * f.far * 0.42;
      for (const a of ["x", "y", "z", "yaw", "pitch"]) c[a] = o[a] + (e[a] - o[a]) * k; c.dist = Math.exp(Math.log(o.dist) + (Math.log(e.dist) - Math.log(o.dist)) * k) + arc; this.fov = 0.86 + 0.3 * Math.sin(Math.PI * f.at); busy = true;
      if (f.at >= 1) { this.fly = null; this.fov = 0.86; f.done(true); }
    } else if (this.drift && !this.still) { this.cam.yaw += dt * 0.00003; busy = true; }
    this.mix = this.still ? this.mixTo : this.mix + clamp(this.mixTo - this.mix, -dt / 1700, dt / 1700); if (this.mix !== this.mixTo) busy = true;
    this.dim = near(this.dim, this.dimTo, 160); this.shift = [near(this.shift[0], this.shiftTo[0], 230), near(this.shift[1], this.shiftTo[1], 230)];
    this.vp = this.matrix(); this.draw(); this.onFrame?.(this);
    if (busy && !document.hidden) this.wake(); else this.last = 0;
  }
  draw() {
    const { gl, l, m, b } = this, px = this.canvas.height / (2 * Math.tan(this.fov / 2)), at = (loc, buf, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); }, off = (...x) => x.forEach((v) => gl.disableVertexAttribArray(v));
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.clouds.length && this.mix < 1) { gl.useProgram(this.q); at(m.aA, b.na, 3); at(m.aC, b.nc, 3); at(m.aR, b.nr, 1); gl.uniformMatrix4fv(m.uVP, false, this.vp); gl.uniform1f(m.uPx, px); gl.uniform1f(m.uMax, this.max); gl.uniform1f(m.uO, 0.34 * (1 - this.mix) * (0.35 + 0.65 * this.dim)); gl.drawArrays(gl.POINTS, 0, this.clouds.length); off(m.aA, m.aC, m.aR); }
    gl.useProgram(this.p); at(l.aA, b.a, 3); at(l.aB, b.b, 3); at(l.aC, b.c, 3); at(l.aK, b.k, 4); gl.uniformMatrix4fv(l.uVP, false, this.vp); gl.uniform1f(l.uMix, this.mix); gl.uniform1f(l.uPx, px); gl.uniform1f(l.uT, this.still ? 0 : this.t); gl.uniform1f(l.uMax, this.max); gl.uniform1f(l.uDim, this.dim);
    gl.drawArrays(gl.POINTS, 0, this.field.n); off(l.aA, l.aB, l.aC, l.aK);
  }
  free() { this.dead = true; this.fly?.done(false); cancelAnimationFrame(this.raf); document.removeEventListener("visibilitychange", this.onShow); this.canvas.removeEventListener("webglcontextlost", this.onLost); this.canvas.removeEventListener("webglcontextrestored", this.onBack); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
