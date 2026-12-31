// Dibuja un mundo procedural en WebGL, sin librerías ni imágenes. Lo que se ve sale de `look` (ver identity.js):
//   kind superficie · a/b/c paleta · glow aire · atm espesor del aire · ring anillos · crack grietas · light luces · storm nubes
const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FRAG = `precision highp float;
uniform vec2 uC;uniform float uR,uT,uSeed,uSpin,uTilt,uAtm,uRing,uCrack,uLight,uStorm,uFade,uHeat;uniform vec3 uA,uB,uCc,uGlow,uSun;
float h(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float fb3(vec3 p){float s=0.,a=.55;for(int i=0;i<3;i++){s+=a*n(p);p=p*2.1+vec3(4.1,2.2,7.3);a*=.5;}return s;}
vec2 cell(vec3 p){p-=.5;vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int k=0;k<8;k++){float q=float(k);vec3 g=vec3(mod(q,2.),mod(floor(q*.5),2.),floor(q*.25));vec3 r=g+vec3(h(i+g),h(i+g+31.7),h(i+g+71.3))-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
// superficie: rgb = color, w = relieve; e = luz propia
vec4 land(vec3 p,out vec3 e){e=vec3(0.);vec3 q=p+uSeed;float v;

#if KIND==0
 {v=fbm(q*2.4);vec2 c=cell(q*3.1);float cr=smoothstep(.12,.36,c.x);v=v*.75+cr*.25;return vec4(mix(uA,uB,smoothstep(.25,.75,v))*(.72+.38*cr),v);}
#endif

#if KIND==1
 {v=fbm(q*1.7+fb3(q*3.)*.55);float s=smoothstep(.49,.53,v),sl=smoothstep(.47,.6,v);vec3 l=mix(uB,uCc,smoothstep(.53,.74,v));float ice=smoothstep(.8,.95,abs(p.y)+.12*fb3(q*5.));return vec4(mix(mix(uA*(.7+.6*v),l,s),vec3(.93,.96,.98),ice),sl*v);}
#endif

#if KIND==2
 {float w=fb3(q*2.+vec3(uT*.012,0.,0.));float y=p.y*5.5+w*1.5;v=.5+.5*sin(y*2.1+sin(y*.7+uSeed)*1.7);float eye=smoothstep(.34,.1,length((p-normalize(vec3(.7,-.32,.62)))*vec3(1.,1.9,1.)));return vec4(mix(mix(uA,uB,v),uCc,clamp(.35*fbm(q*vec3(2.,9.,2.))+eye*.8,0.,1.)),v*.25);}
#endif

#if KIND==3
 {vec3 g=q*5.;vec2 c=cell(g);float edge=smoothstep(.09,.015,c.y-c.x);float id=h(floor(g+.5));float pulse=.5+.5*sin(uT*1.1+id*40.);vec3 gg=abs(fract(q*13.)-.5);float wire=smoothstep(.46,.5,max(gg.x,max(gg.y,gg.z)));v=fb3(q*2.2);e=uCc*(edge*(.55+.6*pulse)+wire*.2*step(.55,v));return vec4(mix(uA*.75,uB*1.15,smoothstep(.25,.75,v))+uB*edge*.2,v*.5);}
#endif

#if KIND==4
 {v=fbm(q*2.1+fb3(q*2.6-uT*.02)*.9);float f=smoothstep(.5,.4,v)*smoothstep(.27,.42,v+.06);e=mix(uCc,vec3(1.,.86,.55),f)*f*f*1.7;return vec4(mix(uA*.55,uA*1.2,v),v);}
#endif

#if KIND==5
 {vec2 c=cell(q*2.6);v=c.y-c.x;float k=smoothstep(.0,.09,v);return vec4(mix(uCc,mix(uA,uB,fbm(q*3.)),k)+.12*smoothstep(.5,.9,fb3(q*8.)),.45*smoothstep(0.,.5,v)+.2*c.x);}
#endif

#if KIND==6
 {vec3 w=q*2.8+.35*fb3(q*3.);vec2 c=cell(w+vec3(0.,uT*.025,0.));float m=smoothstep(.02,.2,c.y-c.x);float nu=smoothstep(.27,.12,c.x);e=uCc*nu*.4;return vec4(mix(uB,uA,m)+uCc*nu*.35,smoothstep(0.,.45,c.y-c.x)*.5-c.x*.2);}
#endif

#if KIND==7
 {float s=fb3(q*1.6);float y=(q.x*.5+q.y*1.1+s*1.6)*6.5;v=abs(fract(y)-.5)*2.;return vec4(mix(mix(uA,uB,v),uCc,smoothstep(.55,.9,fbm(q*2.6))*.6),v*.32+s*.3);}
#endif

#if KIND==8
 v=fbm(q*2.);vec3 g=abs(fract(q*9.)-.5);float st=smoothstep(.43,.5,max(g.x,g.y)*step(.42,v));float b=step(.62,h(floor(q*26.)))*step(.45,v);e=uCc*(st*.35+b*.75);return vec4(mix(uA,uB,v),v*.4);
#endif
}
void main(){vec2 q=(gl_FragCoord.xy-uC)/uR;float d=length(q),px=1.5/uR;vec3 S=normalize(uSun),col=vec3(0.);float al=0.;
 float cy=cos(.42),sy=sin(.42);
 // aire: brilla más del lado iluminado
 float side=clamp(dot(normalize(vec3(q,.35)),S)*.62+.5,0.,1.);
 float halo=exp(-max(d-1.,0.)*(17.-11.*uAtm))*(.22+.95*uAtm)*side;if(d>1.-px){col=uGlow*halo;al=halo*.75;}
 vec4 ring=vec4(0.);float rz=0.;
 if(uRing>.01){vec3 N=normalize(vec3(.34,.9,.36));float z=-(N.x*q.x+N.y*q.y)/N.z;vec3 P=vec3(q,z);float r=length(P);float w=.18+uRing*.72;float k=(r-1.34)/w;if(k>0.&&k<1.){float b=fb3(vec3(k*22.,uSeed,1.))*.75+.25*sin(k*46.);float a=smoothstep(0.,.06,k)*smoothstep(1.,.9,k)*(.24+.72*clamp(b,0.,1.))*(1.-.65*smoothstep(.02,.0,abs(k-.62)));vec3 o=P;float bb=dot(o,S);float cc=dot(o,o)-1.;float sh=(bb<0.&&bb*bb>cc)?.12:1.;ring=vec4(mix(uCc,uGlow,k)*(.55+.55*b)*sh,a);rz=z;}}
 if(d<1.+px){float z=sqrt(max(0.,1.-d*d));vec3 N=vec3(q,z);vec3 p=N;p.xy=rot(uTilt)*p.xy;p.xz=rot(uSpin)*p.xz;vec3 e;vec4 s=land(p,e);
  // relieve: la pendiente sale de la diferencia entre píxeles vecinos, sin volver a calcular el terreno
  vec2 g=vec2(dFdx(s.w),dFdy(s.w))*uR;g*=clamp(z*2.2,0.,1.);g=clamp(g,-7.,7.);vec3 M=normalize(N-vec3(g,0.)*RELIEF);
  float raw=dot(N,S),li=clamp(dot(M,S),0.,1.)*smoothstep(-.12,.22,raw),night=smoothstep(.12,-.28,raw);
  vec3 c=s.rgb*(li*1.5+.06)+pow(clamp(dot(reflect(-S,M),vec3(0,0,1)),0.,1.),26.)*li*GLOSS;
  c+=e*(.35+.75*night);
  if(uStorm>.02){vec3 k=p*2.3+uSeed*1.3;k.x+=uT*.014;float cl=smoothstep(.62-uStorm*.24,.86-uStorm*.16,fbm(k+fb3(k*1.8)*1.1));c=mix(c,mix(vec3(.95,.97,1.),uGlow,.25)*(li*1.15+.04),cl*(.35+.5*uStorm));}
  if(uLight>.02){vec3 g=p*24.+uSeed;float on=step(1.-uLight*.42,h(floor(g)))*smoothstep(.46,.1,length(fract(g)-.5))*smoothstep(.36,.6,fb3(p*3.+uSeed));c+=vec3(1.,.8,.5)*on*night*1.25;}
  if(uCrack>.02){vec2 k=cell(p*3.4+uSeed*.7+fb3(p*6.)*.3);float cr=smoothstep(.02+.075*uCrack,.0,k.y-k.x)*smoothstep(.75-uCrack*.62,.95-uCrack*.45,fb3(p*2.+uSeed*2.)+.18);c=mix(c,vec3(.05,.01,.01),cr*.6);c+=vec3(1.,.3,.13)*cr*(1.1+.35*sin(uT*1.6+p.y*9.));}
  float fr=pow(1.-z,2.6);c+=uGlow*fr*(.25+1.25*uAtm)*clamp(raw*.75+.45,0.,1.);
  if(uRing>.01){vec3 R=normalize(vec3(.34,.9,.36));float t=-dot(N,R)/dot(S,R);if(t>0.){float r=length(N+S*t);float w=.18+uRing*.72;if(r>1.34&&r<1.34+w)c*=.62;}}
  c=mix(c,vec3(1.,.96,.9),uHeat);
  float m=smoothstep(1.+px,1.-px,d);col=mix(col,c,m);al=mix(al,1.,m);}
 if(ring.a>0.&&(d>1.||rz>0.)){col=mix(col,ring.rgb,ring.a);al=al+ring.a*(1.-al);}
 col=col/(1.+.18*dot(col,vec3(.33)));gl_FragColor=vec4(pow(max(col,0.),vec3(.94)),al)*uFade;}`;
const head = (kind) => `#extension GL_OES_standard_derivatives : enable\n#define KIND ${kind}\n#define RELIEF ${kind === 2 ? ".05" : ".16"}\n#define GLOSS ${kind === 1 ? "(.5*(1.-smoothstep(.0,.12,s.w)))" : ".1"}\n`;

const NAMES = ["uC", "uR", "uT", "uSeed", "uSpin", "uTilt", "uAtm", "uRing", "uCrack", "uLight", "uStorm", "uFade", "uHeat", "uA", "uB", "uCc", "uGlow", "uSun"];
export class Planet {
  constructor(canvas, { keep = false } = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: keep });
    if (!gl) throw new Error("webgl");
    this.gl = gl; this.build();
    this.lost = (e) => { e.preventDefault(); this.dead = true; }; this.back = () => { this.dead = false; this.build(); };
    canvas.addEventListener("webglcontextlost", this.lost); canvas.addEventListener("webglcontextrestored", this.back);
  }
  build() {
    const gl = this.gl; gl.getExtension("OES_standard_derivatives"); this.async = gl.getExtension("KHR_parallel_shader_compile"); this.made = new Map();
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.clearColor(0, 0, 0, 0); gl.disable(gl.DEPTH_TEST);
  }
  // Un programa por tipo de superficie. Compila en segundo plano: devuelve null mientras no esté listo (wait = esperar aquí mismo).
  use(kind, wait) {
    const { gl } = this; let m = this.made.get(kind);
    if (!m) { const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, head(kind) + FRAG]].map(([t, src]) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); m = { p, sh, u: null }; this.made.set(kind, m); }
    if (!m.u) {
      if (!wait && this.async && !gl.getProgramParameter(m.p, this.async.COMPLETION_STATUS_KHR)) return null;
      if (!gl.getProgramParameter(m.p, gl.LINK_STATUS)) { if (gl.isContextLost()) return null; throw new Error(m.sh.map((x) => gl.getShaderInfoLog(x)).join(" ")); }
      m.u = Object.fromEntries(NAMES.map((k) => [k, gl.getUniformLocation(m.p, k)]));
    }
    return m;
  }
  // x, y y r en píxeles del lienzo, con el origen arriba a la izquierda
  draw(look, { x, y, r, t = 0, spin = 0, fade = 1, heat = 0, sun = [-0.62, 0.5, 0.62] }) {
    const { gl, canvas } = this; if (this.dead || gl.isContextLost()) return false; const m = this.use(look.kind); if (!m) return false; const u = m.u; gl.useProgram(m.p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT); if (r < 1) return true;
    gl.uniform2f(u.uC, x, canvas.height - y); gl.uniform1f(u.uR, r); gl.uniform1f(u.uT, t); gl.uniform1f(u.uSpin, spin); gl.uniform1f(u.uFade, fade); gl.uniform1f(u.uHeat, heat); gl.uniform3fv(u.uSun, sun);
    for (const [k, v] of [["uSeed", look.seed], ["uTilt", look.tilt], ["uAtm", look.atm], ["uRing", look.ring], ["uCrack", look.crack], ["uLight", look.light], ["uStorm", look.storm]]) gl.uniform1f(u[k], v);
    for (const [k, v] of [["uA", look.a], ["uB", look.b], ["uCc", look.c], ["uGlow", look.glow]]) gl.uniform3fv(u[k], v);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  }
  free() { this.canvas.removeEventListener("webglcontextlost", this.lost); this.canvas.removeEventListener("webglcontextrestored", this.back); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}

// Sello compartido: un único contexto WebGL pinta muchos mundos pequeños y los copia a lienzos 2D normales.
let shared = null;
export function stamp(target, look, { t = 0, spin = 0, fill = 0.3 } = {}) {
  if (shared === false) return false;
  try { shared ??= new Planet(document.createElement("canvas"), { keep: true }); } catch { shared = false; return false; }
  const W = target.width, H = target.height, c = shared.canvas; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  if (!shared.draw(look, { x: W / 2, y: H / 2, r: Math.min(W, H) * fill, t, spin })) return null; // aún compila: vuelve a intentarlo
  const ctx = target.getContext("2d"); ctx.clearRect(0, 0, W, H); ctx.drawImage(c, 0, 0); return true;
}
