// Generador de tesis: algoritmo evolutivo sobre combinaciones de condiciones fundamentales.
//  1. Aprende SOLO con entradas antiguas cuyo resultado ya se conocía al empezar el examen (corte purgado).
//  2. Cada tesis elegida se examina después con entradas posteriores que no intervinieron en la búsqueda.
//  3. Se devuelve también lo que NO se sostuvo: probar muchas combinaciones siempre encuentra coincidencias.
import { historyMask, evaluate, passes } from "./history.js";

const c = (id, op, a, b) => ({ id, op, a, b });
// [familia, nombre corto, condición, frase]. Dos genes de la misma familia nunca se combinan.
export const GENES = [
  ["growth", "crecimiento ≥10%", c("rev_g", ">=", 10), "venden al menos 10% más que hace un año"],
  ["growth", "crecimiento ≥20%", c("rev_g", ">=", 20), "crecen más de 20% al año"],
  ["growth", "crecimiento moderado", c("rev_g", "between", 3, 15), "crecen a un ritmo moderado, difícil de llamar la atención"],
  ["history", "5 años creciendo", c("rev_cagr5", ">=", 10), "llevan cinco años creciendo por encima de 10%"],
  ["history", "historial tranquilo", c("rev_cagr5", "between", 0, 8), "tienen un historial de crecimiento discreto"],
  ["gross", "margen bruto ≥40%", c("gm", ">=", 40), "conservan al menos 40 centavos de cada dólar vendido antes de gastos"],
  ["gross", "margen bruto ≥60%", c("gm", ">=", 60), "tienen márgenes brutos de más de 60%"],
  ["profit", "rentables", c("nm", ">=", 3), "ya ganan dinero"],
  ["profit", "margen neto ≥10%", c("nm", ">=", 10), "convierten en utilidad más de 10% de sus ventas"],
  ["profit", "cerca del equilibrio", c("nm", "between", -10, 3), "están cerca de empezar a ganar dinero"],
  ["capital", "ROIC ≥12%", c("roic", ">=", 12), "ganan más de 12% sobre el capital invertido"],
  ["capital", "ROIC ≥20%", c("roic", ">=", 20), "ganan más de 20% sobre el capital invertido"],
  ["capital", "activos productivos", c("gp_assets", ">=", 35), "exprimen sus activos (utilidad bruta ≥35% de los activos)"],
  ["cash", "FCF ≥8% de ventas", c("fcf_m", ">=", 8), "dejan caja libre: más de 8% de las ventas"],
  ["price", "FCF yield ≥6%", c("fcf_yield", ">=", 6), "se compran con más de 6% de caja libre sobre el precio"],
  ["price", "FCF yield ≥10%", c("fcf_yield", ">=", 10), "se compran con más de 10% de caja libre sobre el precio"],
  ["price", "P/S ≤1", c("ps", "<=", 1), "cuestan menos que un año de ventas"],
  ["price", "P/E 5–15", c("pe", "between", 5, 15), "cotizan entre 5 y 15 veces utilidades"],
  ["price", "EV/EBITDA ≤8", c("ev_ebitda", "between", 0, 8), "cuestan menos de 8 veces su EBITDA"],
  ["price", "cerca del valor en libros", c("bm", ">=", 0.7), "cotizan cerca de su valor en libros"],
  ["debt", "más caja que deuda", c("net_cash_pct", ">=", 0), "tienen más caja que deuda"],
  ["debt", "caja ≥20% del precio", c("net_cash_pct", ">=", 20), "guardan en caja neta más de una quinta parte de lo que cuestan"],
  ["debt", "deuda baja", c("de", "<=", 0.4), "deben poco frente a su patrimonio"],
  ["owner", "recompran acciones", c("buyback", ">=", 2), "recompran sus acciones"],
  ["owner", "pagan dividendo", c("div_yield", ">=", 2), "pagan dividendo"],
  ["entry", "cerca de mínimos", c("off_low", "<=", 15), "cotizan cerca de su mínimo del año"],
  ["entry", "en recuperación", c("off_low", ">=", 50), "ya subieron más de 50% desde su mínimo"],
  ["size", "small caps", c("mcap", "between", 3e8, 2e9), "valen entre $300M y $2B"],
  ["size", "micro caps", c("mcap", "between", 1e8, 3e8), "valen menos de $300M"],
  ["size", "medianas", c("mcap", "between", 2e9, 1e10), "valen entre $2B y $10B"],
  ["rd", "I+D ≥10%", c("rd_rev", ">=", 10), "reinvierten más de 10% de sus ventas en investigación"],
  ["safety", "Altman Z ≥3", c("altman", ">=", 3), "están lejos de la zona de quiebra (Altman Z ≥3)"],
].map(([family, name, cond, text]) => ({ family, name, cond, text }));
const familyOf = { rev_g: "growth", rev_cagr5: "history", gm: "gross", nm: "profit", roic: "capital", roe: "capital", gp_assets: "capital", fcf_m: "cash", fcf_yield: "price", ps: "price", pe: "price", ev_ebitda: "price", bm: "price", pb: "price",
  net_cash_pct: "debt", de: "debt", buyback: "owner", div_yield: "owner", off_low: "entry", off_high: "entry", mcap: "size", rd_rev: "rd", altman: "safety" };

// Corte purgado: una entrada de aprendizaje vence antes (o en) el primer año de examen.
const START = { 1: 2019, 3: 2017, 5: 2018 };
export function splitYears(H, h) {
  const done = H.years.filter((_, y) => H.spy[h][y] != null), test = done.filter((y) => y >= START[h]);
  return { train: done.filter((y) => y + h <= START[h]), test };
}

function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash(s) { let x = 2166136261; for (const ch of s) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return x >>> 0; }

// Aptitud: ventaja en aciertos menos exceso de pérdidas frente a la tasa base del mismo año, contraída hacia cero
// (equivale a sumar 120 observaciones sin ventaja) y penalizada si depende de un solo año.
export function fitness(H, mask, h, target, train) {
  const keep = new Set(train), t = target * 1000, m = H.m[h], Y = H.years.length;
  const n = new Float64Array(Y), hit = new Float64Array(Y), loss = new Float64Array(Y);
  for (let i = 0; i < m.length; i++) if (mask[i] && m[i] != null) { const y = H.year[i]; n[y]++; if (m[i] >= t) hit[y]++; if (m[i] < 1000) loss[y]++; }
  const base = bases(H, h, t); let N = 0, sum = 0; const each = [];
  for (let y = 0; y < Y; y++) {
    if (!keep.has(H.years[y]) || !n[y]) continue;
    const e = hit[y] / n[y] - base[y][0] - 0.4 * (loss[y] / n[y] - base[y][1]);
    N += n[y]; sum += n[y] * e; if (n[y] >= 5) each.push(e);
  }
  if (N < 45 || each.length < Math.min(3, train.length)) return null;
  const mean = each.reduce((a, b) => a + b, 0) / each.length, sd = Math.sqrt(each.reduce((a, b) => a + (b - mean) ** 2, 0) / each.length);
  return sum / (N + 120) - 0.35 * sd * (N / (N + 120));
}
const baseCache = new WeakMap();
function bases(H, h, t) {
  let m = baseCache.get(H); if (!m) baseCache.set(H, (m = new Map()));
  const key = h + ":" + t; if (m.has(key)) return m.get(key);
  const r = H.years.map(() => [0, 0, 0]);
  H.m[h].forEach((x, i) => { if (x == null) return; const b = r[H.year[i]]; b[2]++; if (x >= t) b[0]++; if (x < 1000) b[1]++; });
  const out = r.map(([a, b, n]) => [n ? a / n : 0, n ? b / n : 0]); m.set(key, out); return out;
}

// D, pool: universo actual y filas candidatas (las que cumplen los criterios del usuario que no son numéricos).
// fixed: condiciones numéricas del usuario presentes en el historial. Se respetan siempre.
export function generateTheses(H, D, pool, fixed, { h = 5, target = 2, seed = 1, count = 4, minLive = 4, maxLive = 250 } = {}) {
  const rnd = random(seed), { train, test } = splitYears(H, h);
  const taken = new Set(fixed.map((x) => familyOf[x.id] ?? x.id));
  const genes = GENES.filter((g) => !taken.has(g.family));
  const and = (a, b) => { const o = new Uint8Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] & b[i]; return o; };
  const root = historyMask(H, fixed), hist = genes.map((g) => and(root, historyMask(H, [g.cond])));
  const live = genes.map((g) => { const col = D.cols[g.cond.id], o = new Uint8Array(pool.length); if (col) pool.forEach((i, k) => { o[k] = passes(col[i], g.cond) ? 1 : 0; }); return o; });
  const cache = new Map(); let evaluated = 0;
  const score = (dna) => {
    const key = dna.join();
    if (cache.has(key)) return cache.get(key);
    evaluated++;
    let m = hist[dna[0]], l = live[dna[0]];
    for (const g of dna.slice(1)) { m = and(m, hist[g]); l = and(l, live[g]); }
    let n = 0; for (const x of l) n += x;
    let r = null;
    if (n >= minLive && n <= maxLive) { const f = fitness(H, m, h, target, train); if (f != null) r = { dna, fit: f - 0.004 * dna.length, mask: m, live: l, n }; }
    cache.set(key, r); return r;
  };
  const clean = (a) => { const fam = new Set(), out = []; for (const g of a) if (!fam.has(genes[g].family)) { fam.add(genes[g].family); out.push(g); } return out.slice(0, 4).sort((x, y) => x - y); };
  const pick = () => Math.floor(rnd() * genes.length);
  if (genes.length < 3 || !train.length || !test.length || !pool.length) return { theses: [], evaluated: 0, train, test };
  let popn = Array.from({ length: 70 }, () => clean([pick(), pick(), ...(rnd() < 0.5 ? [pick()] : [])]));
  for (let gen = 0; gen < 16; gen++) {
    const alive = popn.map(score).filter(Boolean).sort((a, b) => b.fit - a.fit), elite = alive.slice(0, 14).map((x) => x.dna);
    const next = elite.slice();
    while (next.length < 70) {
      if (elite.length < 2 || rnd() < 0.25) { next.push(clean([pick(), pick(), pick()])); continue; }
      const a = elite[Math.floor(rnd() ** 1.6 * elite.length)], b = elite[Math.floor(rnd() * elite.length)];
      const child = [...a, ...b].filter(() => rnd() < 0.62);
      if (rnd() < 0.35 || !child.length) child.push(pick());
      next.push(clean(child));
    }
    popn = next;
  }
  // diversidad: cada tesis debe apuntar a empresas distintas (Jaccard < 0.45) y no repetir la misma combinación
  const best = [...cache.values()].filter((x) => x && x.fit > 0).sort((a, b) => b.fit - a.fit), chosen = [];
  for (const x of best) {
    if (chosen.length >= count) break;
    const close = chosen.some((y) => { let i = 0, u = 0; for (let k = 0; k < x.live.length; k++) { i += x.live[k] & y.live[k]; u += x.live[k] | y.live[k]; } return i / (u || 1) > 0.45 || x.dna.every((g) => y.dna.includes(g)) || y.dna.every((g) => x.dna.includes(g)); });
    if (!close) chosen.push(x);
  }
  const inTrain = new Set(train), inTest = new Set(test);
  return {
    train, test, evaluated,
    theses: chosen.map((x) => {
      const G = x.dna.map((g) => genes[g]), learn = evaluate(H, x.mask, h, target, (y) => inTrain.has(y)), exam = evaluate(H, x.mask, h, target, (y) => inTest.has(y));
      return { id: x.dna.map((g) => genes[g].name).join(" + "), genes: G, conds: G.map((g) => g.cond), rows: pool.filter((_, k) => x.live[k]), learn, exam, verdict: verdictOf(exam) };
    }),
  };
}
export function verdictOf(e) {
  if (e.n < 40 || e.issuers < 20 || e.measured < 2) return "thin";
  const edge = e.hit - e.base;
  return edge >= 0.03 && e.wins > e.measured / 2 ? "held" : edge > -0.02 ? "flat" : "failed";
}
