// Motor del Big Bang: una nube de puntos que estalla, toma formas y termina en el cielo de la portada. WebGL sin librerías.
// No conoce React ni los datos: recibe dónde termina cada punto y su color.
import { scatter } from "./field.js";
const VERT = `attribute vec3 aA,aB,aC;attribute vec4 aK;uniform float uMix,uT,uPx,uAsp,uYaw,uTilt,uZoom,uBurst,uO,uMax;uniform vec2 uAt,uPtr,uPush;varying vec3 vC;varying float vO;
void main(){float k=clamp(uMix*1.6-aK.x*.6,0.,1.);k=mix(k*k*(3.-2.*k),1.-pow(1.-k,4.),uBurst);vec3 p=mix(aA,aB,k);float mid=sin(k*3.14159)*(1.-uBurst);
 p+=mid*vec3(sin(aK.x*40.+k*3.),cos(aK.y*40.+k*2.),sin(aK.z*30.))*.16;float a=aK.w;p+=a*.012*vec3(sin(uT*.9+aK.y*60.),cos(uT*.8+aK.z*60.),sin(uT+aK.x*60.));
 float cy=cos(uYaw),sy=sin(uYaw),ct=cos(uTilt),st=sin(uTilt);p=vec3(p.x*cy+p.z*sy,p.y,p.z*cy-p.x*sy);p=vec3(p.x,p.y*ct-p.z*st,p.z*ct+p.y*st);
 float w=1./max(.25,1.-p.z*.28);vec2 q=p.xy*uZoom*w+uAt;vec2 d=q-uPtr;float f=exp(-dot(d,d)*22.);q+=normalize(d+1e-4)*f*uPush.x+vec2(-d.y,d.x)*f*uPush.y;
 gl_Position=vec4(q.x/uAsp,q.y,0.,1.);float tw=.82+.18*sin(uT*1.7+aK.y*80.);gl_PointSize=clamp(uPx*(1.9+aK.z*4.6)*w*(1.+f*.9),1.6,uMax);vC=mix(aC,vec3(1.),.06+aK.z*.3+f*.4);vO=uO*tw*clamp(.35+.75*w*.7,.2,1.);}`;
const FRAG = `precision mediump float;varying vec3 vC;varying float vO;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float a=exp(-d*4.)*.6+smoothstep(.3,.04,d);gl_FragColor=vec4(vC*a*vO*1.12,a*vO*.5);}`;
const BACK_V = `attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.,1.);}`;
// núcleo, destello, onda expansiva y gas: solo este fondo, sin texturas
const BACK_F = `precision highp float;varying vec2 vP;uniform float uAsp,uT,uCore,uRing,uGas,uO;uniform vec2 uAt;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.35);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){vec2 p=vec2(vP.x*uAsp,vP.y)-uAt;float d=length(p),g=n(p*1.3+uT*.04)*.5+n(mat2(.8,.6,-.6,.8)*p*3.1-uT*.05)*.32+n(mat2(.6,-.8,.8,.6)*p*7.3+uT*.06)*.18;
 float ray=.65+.35*n(vec2(atan(p.y,p.x)*5.,uT*.6));vec3 c=vec3(1.,.93,.8)*uCore*(exp(-d*d*(60./(.15+uCore)))+.35*ray*exp(-d*(7./(.2+uCore))));
 float r=(d-uRing)*(15./(.35+uRing))*(.8+.4*ray);c+=mix(vec3(1.,.72,.42),vec3(.35,.85,.95),clamp(uRing*.6,0.,1.))*(exp(-r*r)*1.2+.3*exp(-abs(r)*.35)*step(r,0.))*exp(-uRing*.95)*step(.001,uRing);
 c+=uGas*(vec3(.1,.34,.42)*smoothstep(.45,.95,g)*.9+vec3(.42,.2,.13)*smoothstep(.55,1.,1.-g)*.55)*exp(-d*.85);gl_FragColor=vec4(vec3(.027,.063,.11)+c,1.)*uO;}`;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => t * t * (3 - 2 * t);
const program = (gl, vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return p; };

// ---------- formas. Cada una reparte los puntos con u, v, w en [0, 1); caben en un círculo de radio 1
const TAU = Math.PI * 2, ball = (u, v, r) => { const y = 2 * u - 1, s = Math.sqrt(1 - y * y), a = v * TAU; return [r * s * Math.cos(a), r * y, r * s * Math.sin(a)]; };
const LINE = [0.1, 0.16, 0.11, 0.24, 0.33, 0.27, 0.42, 0.55, 0.5, 0.66, 0.82]; // recorrido de ejemplo: sube con caídas
export const SHAPES = {
  point: (u, v, w) => ball(u, v, 0.012 * w),
  disk: (u, v, w) => { const r = 0.12 + 1.5 * u ** 1.6, a = v * TAU + 5 * r; return [r * Math.cos(a), (w - 0.5) * 0.07, r * Math.sin(a)]; },
  cloud: (u, v, w) => ball(u, v, 0.35 + 1.75 * Math.cbrt(w)),
  lens: (u, v, w, k) => {
    const c = [-0.16, 0.18];
    if (k % 10 < 5) { const a = v * TAU, q = u * TAU, r = 0.6 + 0.05 * Math.cos(q); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), 0.05 * Math.sin(q)]; }
    if (k % 10 < 7) { const t = 0.68 + 0.55 * u, q = v * TAU, m = 0.075 * Math.sqrt(w); return [c[0] + (t + m * Math.cos(q)) * 0.7071, c[1] - (t - m * Math.cos(q)) * 0.7071, m * Math.sin(q)]; }
    const r = 0.52 * Math.sqrt(u), a = v * TAU, group = k % 10 === 9 ? 0.3 : 1; return [c[0] + 0.04 + r * group * Math.cos(a), c[1] + r * group * Math.sin(a), (w - 0.5) * 0.35];
  },
  galaxy: (u, v, w, k) => { if (k % 9 === 0) return ball(u, v, 0.2 * Math.cbrt(w)); const r = 0.1 + 0.98 * u ** 0.7, a = (k % 4) * (TAU / 4) + 4.4 * r + (v - 0.5) * (1.5 - r) * 0.95; return [r * Math.cos(a), (w - 0.5) * 0.16 * (1.2 - r), r * Math.sin(a)]; },
  funnel: (u, v, w, k) => {
    const a = v * TAU; if (k % 8 === 0) { const y = -0.5 - 0.62 * u; return [0.035 * Math.cos(a) * w, y, 0.035 * Math.sin(a) * w]; } // las que pasan
    if (k % 8 < 3) { const r = 0.95 * Math.sqrt(u); return [r * Math.cos(a), 0.68 + 0.42 * w * (1 - r * 0.5), r * Math.sin(a)]; }
    const y = 0.68 - 1.18 * u, r = 0.06 + 0.86 * ((y + 0.5) / 1.18) ** 1.35; return [r * Math.cos(a), y, r * Math.sin(a)];
  },
  // una empresa y, alrededor, sus cuatro estados: cada hoja con sus barras
  split: (u, v, w, k) => {
    if (k % 5 === 0) return ball(u, v, 0.24 * (k % 3 ? 1 : Math.cbrt(w))).map((x, j) => x + [0, 0, 0.45][j]);
    const q = k % 4, X = q % 2 ? 0.56 : -0.56, Y = q < 2 ? 0.47 : -0.47, a = 0.46, b = 0.36, z = -0.12 + (w - 0.5) * 0.03; let x, y;
    if (k % 7 < 2) { const e = u * 4, t = 2 * (e % 1) - 1; [x, y] = e < 1 ? [t * a, b] : e < 2 ? [t * a, -b] : e < 3 ? [a, t * b] : [-a, t * b]; }
    else { const j = Math.floor(u * 6), hgt = [[0.3, 0.42, 0.5, 0.62, 0.8, 1], [0.9, 0.7, 0.85, 0.6, 0.75, 0.95], [0.35, 0.6, 0.45, 0.8, 0.65, 0.9], [0.2, 0.3, 0.45, 0.6, 0.78, 0.95]][q][j]; x = -a * 0.78 + (j / 5) * a * 1.56 + ((u * 6) % 1 - 0.5) * 0.085; y = -b * 0.8 + v * hgt * b * 1.55; }
    return [X + x, Y + y, z];
  },
  path: (u, v, w, k) => {
    const t = u * (LINE.length - 1), i = Math.min(LINE.length - 2, Math.floor(t)), y = LINE[i] + (LINE[i + 1] - LINE[i]) * (t - i), x = -1 + 2 * u;
    if (k % 6 === 0) return [x, -0.72, (v - 0.5) * 0.5]; // suelo
    if (k % 6 < 3) { const fan = Math.max(0, u - 0.55) * 1.5; return [x, -0.62 + 1.4 * y + (v - 0.5) * (0.05 + fan) * 1.1, (w - 0.5) * 0.12]; }
    const a = v * TAU, m = 0.032 * Math.sqrt(w); return [x, -0.62 + 1.4 * y + m * Math.cos(a), m * Math.sin(a)];
  },
};
export function shape(name, n) { const out = new Float32Array(3 * n), f = SHAPES[name]; for (let k = 0; k < n; k++) out.set(f(scatter(k, 81), scatter(k, 82), scatter(k, 83), k), 3 * k); return out; }

export class Bang {
  constructor(canvas, n, { still = false } = {}) {
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" }); if (!gl) throw new Error("webgl");
    Object.assign(this, { canvas, gl, n, still, t: 0, last: 0, raf: 0, mix: 1, ms: 1, burst: 0, yaw: 0, spin: 0.25, tilt: 0.42, tiltTo: 0.42, at: [0, 0], atTo: [0, 0], zoom: 1, zoomTo: 1, o: 1, oTo: 1, core: 0, coreTo: 0.35, ring: 0, gas: 0, gasTo: 0, flat: false, ptr: [9, 9], push: [0, 0], pushTo: [0, 0], turn: [0, 0] });
    this.a = shape("disk", n); this.b = this.a; this.k = new Float32Array(4 * n); for (let k = 0; k < n; k++) this.k.set([scatter(k, 84), scatter(k, 85), scatter(k, 86) ** 3, 1], 4 * k);
    this.c = new Float32Array(3 * n); for (let k = 0; k < n; k++) { const t = scatter(k, 87); this.c.set([0.95 - 0.35 * t, 0.8, 0.62 + 0.36 * t], 3 * k); }
    this.build(); this.onLost = (e) => { e.preventDefault(); this.lost = true; }; this.onBack = () => { this.lost = false; this.build(); this.wake(); }; canvas.addEventListener("webglcontextlost", this.onLost); canvas.addEventListener("webglcontextrestored", this.onBack); this.tick = this.tick.bind(this);
  }
  build() {
    const { gl } = this, buf = (x) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, x, gl.DYNAMIC_DRAW); return b; }, names = (p, list) => Object.fromEntries(list.map((x) => [x, x[0] === "u" ? gl.getUniformLocation(p, x) : gl.getAttribLocation(p, x)]));
    this.p = program(gl, VERT, FRAG); this.q = program(gl, BACK_V, BACK_F); this.max = Math.min(64, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]);
    this.buf = { a: buf(this.a), b: buf(this.b), c: buf(this.c), k: buf(this.k), quad: buf(new Float32Array([-1, -1, 3, -1, -1, 3])) };
    this.l = names(this.p, ["aA", "aB", "aC", "aK", "uMix", "uT", "uPx", "uAsp", "uYaw", "uTilt", "uZoom", "uBurst", "uO", "uMax", "uAt", "uPtr", "uPush"]); this.m = names(this.q, ["aP", "uAsp", "uT", "uCore", "uRing", "uGas", "uO", "uAt"]); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
  }
  send(id, x) { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[id]); gl.bufferData(gl.ARRAY_BUFFER, x, gl.DYNAMIC_DRAW); }
  paint(c) { this.c = c; this.send("c", c); this.wake(); }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); this.wake(); }
  // dónde está cada punto ahora mismo: así una forma puede empezar a mitad de otra sin saltos
  now() {
    if (this.mix >= 1) return this.b; const out = new Float32Array(3 * this.n), { a, b, k, mix, burst } = this;
    for (let i = 0; i < this.n; i++) { const q = clamp(mix * 1.6 - k[4 * i] * 0.6, 0, 1), e = burst ? 1 - (1 - q) ** 4 : smooth(q); for (let j = 0; j < 3; j++) out[3 * i + j] = a[3 * i + j] + (b[3 * i + j] - a[3 * i + j]) * e; } return out;
  }
  // va hacia unas posiciones. burst: sale disparada; flat: sin perspectiva ni giro (el cielo de la portada)
  to(points, { ms = 1500, burst = 0, at = this.atTo, zoom = this.zoomTo, tilt = 0.42, spin = 0.25, flat = false } = {}) {
    this.a = this.now(); this.b = points; this.send("a", this.a); this.send("b", this.b); this.mix = this.still ? 1 : 0; this.ms = ms; this.burst = burst; this.atTo = at; this.zoomTo = zoom; this.tiltTo = tilt; this.spin = spin; this.flat = flat;
    if (flat) { this.yaw0 = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)); this.yaw = this.yaw0; } if (this.still) { this.at = [...at]; this.zoom = zoom; this.tilt = tilt; this.yaw = flat ? 0 : 0.5; } this.wake();
  }
  boom() { this.ring = 0.001; this.core = 3.2; this.coreTo = 0; this.gas = 0; this.gasTo = 1; this.wake(); }
  point(x, y, down) { this.ptr = [((2 * x) / this.w - 1) * (this.w / this.h), 1 - (2 * y) / this.h]; this.pushTo = this.still ? [0, 0] : down ? [0.2, 1.5] : [0.1, 0.5]; this.turn = [this.ptr[0] * 0.16, this.ptr[1] * 0.1]; this.wake(); }
  leave() { this.pushTo = [0, 0]; this.turn = [0, 0]; this.wake(); }
  drag(dx) { if (!this.flat) this.yaw += dx * 0.006; this.wake(); }
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.tick); }
  tick(now) {
    this.raf = 0; if (this.dead || this.lost || !this.w) return; const dt = Math.min(0.05, (now - (this.last || now - 16)) / 1000); this.last = now; const e = (r) => 1 - Math.exp(-dt * r);
    this.t += dt; if (this.mix < 1) this.mix = Math.min(1, this.mix + (dt * 1000) / this.ms); const near = this.flat ? 5 : 2.6;
    for (const j of [0, 1]) { this.at[j] += (this.atTo[j] - this.at[j]) * e(near); this.push[j] += (this.pushTo[j] - this.push[j]) * e(6); } this.zoom += (this.zoomTo - this.zoom) * e(near); this.tilt += (this.tiltTo - this.turn[1] * (this.flat ? 0 : 1) - this.tilt) * e(near);
    if (this.flat) this.yaw = this.yaw0 * (1 - smooth(clamp(this.mix * 1.25, 0, 1))); else if (this.settle) this.yaw += (this.turn[0] * 2.2 + 0.14 * Math.sin(this.t * 0.6) - this.yaw) * e(2.4); else this.yaw += this.spin * dt + this.turn[0] * dt * 2; // las figuras planas miran de frente y solo se mecen
    this.core += (this.coreTo - this.core) * e(this.core > this.coreTo ? 2.6 : 5); if (this.ring > 0) this.ring = this.ring > 4 ? 0 : this.ring + dt * 1.9; this.gas += (this.gasTo - this.gas) * e(1.4); this.draw(); if (!this.still) this.wake();
  }
  draw() {
    const { gl, l, m } = this, asp = this.w / this.h; gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const bind = (loc, b, s) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, s, gl.FLOAT, false, 0, 0); };
    gl.blendFunc(gl.ONE, gl.ZERO); gl.useProgram(this.q); bind(m.aP, this.buf.quad, 2); gl.uniform1f(m.uAsp, asp); gl.uniform1f(m.uT, this.t); gl.uniform1f(m.uCore, this.core * (this.coreTo > 0 ? 1 + 0.12 * Math.sin(this.t * 5) : 1)); gl.uniform1f(m.uRing, this.ring); gl.uniform1f(m.uGas, this.gas); gl.uniform1f(m.uO, 1); gl.uniform2fv(m.uAt, this.at); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(m.aP);
    gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(this.p); bind(l.aA, this.buf.a, 3); bind(l.aB, this.buf.b, 3); bind(l.aC, this.buf.c, 3); bind(l.aK, this.buf.k, 4);
    for (const [u, x] of [["uMix", this.mix], ["uT", this.t], ["uPx", this.dpr * clamp(this.h / 800, 0.8, 1.35)], ["uAsp", asp], ["uYaw", this.yaw], ["uTilt", this.tilt], ["uZoom", this.zoom], ["uBurst", this.burst], ["uO", 0.9], ["uMax", this.max]]) gl.uniform1f(l[u], x);
    gl.uniform2fv(l.uAt, this.at); gl.uniform2fv(l.uPtr, this.ptr); gl.uniform2fv(l.uPush, this.push); gl.drawArrays(gl.POINTS, 0, this.n);
  }
  end() { this.dead = true; cancelAnimationFrame(this.raf); this.canvas.removeEventListener("webglcontextlost", this.onLost); this.canvas.removeEventListener("webglcontextrestored", this.onBack); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
