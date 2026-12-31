// Dónde flota cada empresa. Todo es determinista: la misma empresa está siempre en el mismo sitio.
// Sector = galaxia · industria = cúmulo · dentro del cúmulo, las más grandes al centro.
import { scatter } from "../cover/field.js";
const ok = Number.isFinite, GOLD = Math.PI * (3 - Math.sqrt(5)), GAP = 0.62;

// coloca círculos sin solaparse, del más grande al más pequeño, buscando en espiral desde el centro
export function pack(radii, pad = 1.06) {
  const order = radii.map((_, k) => k).sort((a, b) => radii[b] - radii[a] || a - b), at = radii.map(() => [0, 0]), done = [];
  for (const k of order) {
    const r = radii[k] * pad; let best = [0, 0];
    for (let s = 0; s < 6000; s++) { const d = 0.35 * r * Math.sqrt(s) * (done.length ? 1 : 0), a = s * GOLD, x = d * Math.cos(a), z = d * Math.sin(a); if (done.every((q) => (x - at[q][0]) ** 2 + (z - at[q][1]) ** 2 >= (r + radii[q] * pad) ** 2)) { best = [x, z]; break; } }
    at[k] = best; done.push(k);
  }
  return { at, r: Math.max(...radii.map((r, k) => Math.hypot(...at[k]) + r)) };
}

const slog = (x, a) => Math.sign(x) * Math.log1p(Math.abs(x) / a);
export const MAP = { x: "rev_g", y: "roic", limits: { x: [-60, 200], y: [-60, 100] } };
export const mapX = (g) => 150 * (slog(Math.min(200, Math.max(-60, g)), 12) / slog(200, 12)), mapY = (r) => 95 * (slog(Math.min(100, Math.max(-60, r)), 12) / slog(100, 12));

export function constellation(D) {
  const n = D.n, cap = D.cols.mcap, a = new Float32Array(3 * n), b = new Float32Array(3 * n), size = new Float32Array(n), seed = new Float32Array(n), onMap = new Uint8Array(n), groups = new Map();
  for (let i = 0; i < n; i++) { const s = D.sector[i], d = D.industry[i]; if (!groups.has(s)) groups.set(s, new Map()); const g = groups.get(s); if (!g.has(d)) g.set(d, []); g.get(d).push(i); }
  const sectors = [];
  for (const [s, g] of groups) {
    const kids = [...g].map(([d, ids]) => ({ d, ids: ids.sort((x, y) => (cap[y] || 0) - (cap[x] || 0) || x - y), r: GAP * Math.sqrt(ids.length) + 1.1 })), p = pack(kids.map((k) => k.r), 1.12);
    kids.forEach((k, j) => { k.x = p.at[j][0]; k.z = p.at[j][1]; }); sectors.push({ s, r: p.r, kids, count: kids.reduce((t, k) => t + k.ids.length, 0) });
  }
  const p = pack(sectors.map((x) => x.r), 1.1);
  sectors.forEach((q, k) => {
    const tiltX = (scatter(q.s, 61) - 0.5) * 0.5, tiltZ = (scatter(q.s, 62) - 0.5) * 0.5, lift = (scatter(q.s, 63) - 0.5) * 26; // cada sector flota inclinado a su manera
    q.x = p.at[k][0]; q.z = p.at[k][1]; q.y = lift;
    const put = (x, y, z) => [q.x + x, q.y + y + x * tiltZ + z * tiltX, q.z + z];
    for (const c of q.kids) {
      [c.cx, c.cy, c.cz] = put(c.x, 0, c.z); const turn = scatter(c.d, 64) * 6.283;
      c.ids.forEach((i, rank) => {
        const d = GAP * Math.sqrt(rank + 0.4), t = turn + rank * GOLD, thick = 0.9 * Math.exp(-d / (c.r * 0.6)) + 0.35;
        const at = put(c.x + d * Math.cos(t), (scatter(i, 65) - 0.5) * c.r * 0.55 * thick, c.z + d * Math.sin(t)); a.set(at, 3 * i);
      });
    }
  });
  const X = D.cols[MAP.x], Y = D.cols[MAP.y];
  for (let i = 0; i < n; i++) {
    const m = ok(cap[i]) && cap[i] > 0 ? Math.min(1, Math.max(0, (Math.log10(cap[i]) - 7) / 5.5)) : 0; size[i] = 0.1 + 0.92 * m ** 2.3; seed[i] = scatter(i, 66);
    if (ok(X?.[i]) && ok(Y?.[i])) { onMap[i] = 1; b.set([mapX(X[i]) + (scatter(i, 67) - 0.5) * 0.8, mapY(Y[i]) + (scatter(i, 68) - 0.5) * 0.8, (scatter(i, 69) - 0.5) * 16], 3 * i); }
    else b.set([a[3 * i] * 1.6, -160 - 60 * seed[i], a[3 * i + 2] * 1.6], 3 * i); // sin los dos datos no cabe en el mapa
  }
  return { n, a, b, size, seed, onMap, sectors: sectors.sort((x, y) => y.count - x.count), r: p.r };
}

// ---------- lentes: qué cuenta el color. Cinco tramos con nombre; gris cuando falta el dato.
export const GREY = [0.42, 0.48, 0.56];
const RAMP = [[0.93, 0.45, 0.36], [0.95, 0.72, 0.42], [0.78, 0.82, 0.88], [0.38, 0.78, 0.86], [0.36, 0.93, 0.7]];
export const LENSES = [
  { id: "kind", label: "A qué se dedican", say: "El color dice el sector. Las más grandes brillan más." },
  { id: "rev_g", label: "Quién crece", say: "Ventas del último año frente al anterior.", cuts: [-10, 3, 12, 30], names: ["cae más de 10 %", "casi quieta", "3 a 12 %", "12 a 30 %", "más de 30 %"] },
  { id: "fcf_m", label: "Quién genera caja", say: "Caja libre que queda de cada 100 vendidos.", cuts: [-10, 0, 6, 15], names: ["quema mucha", "quema algo", "0 a 6", "6 a 15", "más de 15"] },
  { id: "roic", label: "Quién rinde", say: "Ganancia anual sobre el capital que usa.", cuts: [0, 5, 10, 20], names: ["pierde", "0 a 5 %", "5 a 10 %", "10 a 20 %", "más de 20 %"] },
  { id: "ps", label: "Qué cuesta poco", say: "Precio frente a un año de ventas. Barato no significa bueno.", cuts: [0.7, 1.6, 4, 10], names: ["menos de 0,7 años", "0,7 a 1,6", "1,6 a 4", "4 a 10", "más de 10"], flip: true, positive: true },
  { id: "base", label: "Qué proyecta el modelo", say: "Caso base del modelo, sin calibrar. En el pasado esperó más de lo que ocurrió.", cuts: [0.7, 1, 1.6, 2.5], names: ["pierde más de 30 %", "pierde algo", "1 a 1,6 veces", "1,6 a 2,5", "más de 2,5"] },
];
export const lensColors = (l) => (l.flip ? [...RAMP].reverse() : RAMP);
export const bucket = (l, x) => (!ok(x) || (l.positive && x <= 0) ? -1 : l.cuts.findIndex((c) => x < c) < 0 ? 4 : l.cuts.findIndex((c) => x < c));
export function paintLens(D, lens, R, hue) {
  const out = new Float32Array(3 * D.n);
  if (lens.id === "kind") { for (let i = 0; i < D.n; i++) out.set(hue(D.sector[i], i), 3 * i); return out; }
  const col = lens.id === "base" ? R?.base : D.cols[lens.id], tones = lensColors(lens);
  for (let i = 0; i < D.n; i++) { const k = bucket(lens, col?.[i]); out.set(k < 0 ? GREY : tones[k], 3 * i); }
  return out;
}
