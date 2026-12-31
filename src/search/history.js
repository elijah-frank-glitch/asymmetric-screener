// Comprobación histórica de una idea: qué pasó con las acciones de EE. UU. que cumplían las mismas condiciones numéricas.
import { meaningless } from "../ratios.js";
export const HISTORY_COLS = ["mcap", "revenue", "rev_g", "rev_cagr5", "gm", "nm", "fcf_m", "ebitda_m", "roic", "roe", "roa", "rd_rev", "net_cash_pct",
  "div_yield", "buyback", "ps", "pe", "bm", "fcf_yield", "ev_ebitda", "de", "gp_assets", "payout", "altman", "runway", "off_low", "cr", "shares_g1", "shares_g3",
  "rev_min3", "rev_min5", "rev_min10", "gm_sd5", "fcf_pos5", "ni_pos5"];
const has = new Set(HISTORY_COLS);
export const inHistory = (id) => has.has(id);
const ok = Number.isFinite;

let request = null;
export function loadHistory() {
  request ??= fetch("/search-history.json", { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).catch((e) => { request = null; throw e; });
  return request;
}

// Condición numérica: { id, op: ">=" | "<=" | "between", a, b }. Un dato ausente nunca cumple.
// "P/E menor a 15" tampoco incluye ratios negativos, salvo que el umbral pedido sea negativo.
export const passes = (x, c) => ok(x) && !(meaningless(c.id, x) && !(c.a < 0)) && (c.op === ">=" ? x >= c.a : c.op === "<=" ? x <= c.a : x >= c.a && x <= c.b);
export function historyMask(H, conds) {
  const n = H.year.length, mask = new Uint8Array(n).fill(1);
  for (const c of conds) {
    const col = H.cols[c.id];
    if (!col) throw new Error("Métrica sin historial: " + c.id);
    // capitalización y ventas se guardan en millones de USD
    const k = c.id === "mcap" || c.id === "revenue" ? 1e-6 : 1;
    const s = k === 1 ? c : { ...c, a: c.a * k, b: c.b * k };
    for (let i = 0; i < n; i++) if (mask[i] && !passes(col[i], s)) mask[i] = 0;
  }
  return mask;
}

// Resumen por año de entrada frente a la tasa base (todas las acciones elegibles de ese mismo año).
// La comparación dentro del año elimina el efecto de que unos años fueran mejores que otros.
export function evaluate(H, mask, h, target, keep = () => true) {
  const T = H.years.map((y) => ({ year: y, n: 0, hit: 0, loss: 0, N: 0, HIT: 0, LOSS: 0 }));
  const m = H.m[h], ids = new Set(), t = target * 1000;
  for (let i = 0; i < m.length; i++) {
    const x = m[i];
    if (x == null) continue;
    const r = T[H.year[i]];
    r.N++; if (x >= t) r.HIT++; if (x < 1000) r.LOSS++;
    if (mask[i] && keep(r.year)) { r.n++; if (x >= t) r.hit++; if (x < 1000) r.loss++; ids.add(H.company[i]); }
  }
  const rows = T.filter((r) => r.N && keep(r.year)).map((r) => ({ ...r, p: r.n ? r.hit / r.n : null, base: r.HIT / r.N, pl: r.n ? r.loss / r.n : null, baseLoss: r.LOSS / r.N }));
  const used = rows.filter((r) => r.n > 0), n = used.reduce((s, r) => s + r.n, 0);
  const w = (f) => (n ? used.reduce((s, r) => s + r.n * f(r), 0) / n : null);
  return {
    n, issuers: ids.size, years: rows, hit: w((r) => r.p), base: w((r) => r.base), loss: w((r) => r.pl), baseLoss: w((r) => r.baseLoss),
    wins: used.filter((r) => r.n >= 5 && r.p > r.base).length, measured: used.filter((r) => r.n >= 5).length,
  };
}

// Tasa base de crecimiento: fracción de empresas de ese tamaño que creció al menos g % anual durante h años.
export function growthOdds(H, sales, g, h) {
  const H0 = [1, 3, 5].reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a));
  const row = H.growth[H0].find((r) => sales / 1e6 >= r.lo && (r.hi == null || sales / 1e6 < r.hi));
  if (!row || !ok(g)) return null;
  const q = row.q;
  let share;
  if (g <= q[0]) share = 1; else if (g > q[q.length - 1]) share = 0;
  else { let k = 0; while (q[k + 1] < g) k++; share = 1 - (k + (g - q[k]) / (q[k + 1] - q[k] || 1)) / (q.length - 1); }
  return { share, h: H0, n: row.n, companies: row.companies, median: q[(q.length - 1) / 2], lo: row.lo, hi: row.hi };
}
