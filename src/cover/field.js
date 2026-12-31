// Cada punto del cielo es una empresa real. Aquí se decide dónde va; el dibujo está en Cover.jsx.
const ok = Number.isFinite;
// mezcla determinista: la misma empresa cae siempre en el mismo sitio
export function scatter(i, salt = 0) { let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
// dónde se dibuja una empresa que no pasa los filtros: [x, y] de 0 a 1 y su brillo
export function restAt(i) { const a = Math.imul(i + 1, 0x9e3779b1) >>> 0, b = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) >>> 0; return [a / 4294967296, b / 4294967296, ((a ^ b) >>> 24) / 255]; }
export const X = [0.06, 1.2], Y = [0.25, 10]; // múltiplo bajista y múltiplo base que caben en el mapa (escala logarítmica)
const place = (v, [a, b]) => Math.min(1, Math.max(0, Math.log(v / a) / Math.log(b / a)));
export const toX = (v) => place(v, X), toY = (v) => 1 - place(v, Y);

// ranked: empresas que pasan los filtros, en orden. El resto solo se cuenta y se dibuja como fondo.
export function buildField({ n, ranked, base, bear, mcap, sector }) {
  const live = ranked.filter((i) => base[i] > 0 && bear[i] > 0), m = live.length, inside = new Uint8Array(n);
  const f = { m, id: Int32Array.from(live), sx: new Float32Array(m), sy: new Float32Array(m), mx: new Float32Array(m), my: new Float32Array(m), size: new Float32Array(m), tone: new Uint8Array(m), sector: new Int16Array(m), doubles: 0, holds: 0 };
  live.forEach((i, k) => {
    inside[i] = 1;
    f.sx[k] = scatter(i, 1); f.sy[k] = scatter(i, 2); f.mx[k] = toX(bear[i]); f.my[k] = toY(base[i]);
    f.size[k] = Math.min(1, Math.max(0, (Math.log10(Math.max(mcap[i] || 1, 1)) - 8) / 4.3)); // de 100 M a 2 T
    f.tone[k] = base[i] >= 2 ? 2 : base[i] >= 1 ? 1 : 0; f.sector[k] = sector[i];
    if (base[i] >= 2) f.doubles++; if (bear[i] >= 1) f.holds++;
  });
  const rest = []; for (let i = 0; i < n; i++) if (!inside[i]) rest.push(i);
  f.rest = Int32Array.from(rest);
  return f;
}
// empresa más cercana al cursor, en píxeles; −1 si no hay ninguna a la vista
export function nearest(f, x, y, box, reach = 14, only = -1) {
  let best = -1, d = reach * reach;
  for (let k = 0; k < f.m; k++) { if (only >= 0 && f.sector[k] !== only) continue; const a = box.x + f.mx[k] * box.w - x, b = box.y + f.my[k] * box.h - y, q = a * a + b * b; if (q < d) { d = q; best = k; } }
  return best;
}
// lo mismo en el cielo de la portada, donde las estrellas aún no forman un mapa
export function nearestSky(f, x, y, w, h, drift, reach = 20) {
  let best = -1, d = reach * reach;
  for (let k = 0; k < f.m; k++) { const a = f.sx[k] * w - x, b = (f.sy[k] * 1.05 + drift) * h - y, q = (a * a + b * b) * (1.5 - f.size[k]); if (q < d) { d = q; best = k; } }
  return best;
}
export const clamp01 = (x) => (ok(x) ? Math.min(1, Math.max(0, x)) : 0);
export const ramp = (p, a, b) => { const t = clamp01((p - a) / (b - a)); return t * t * (3 - 2 * t); };
