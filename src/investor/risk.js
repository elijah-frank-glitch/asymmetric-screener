// Matemática de la cartera personal. Funciones puras: sin red, sin estado, probadas en Node.
import { monthlySeries, correlation } from "../correlations.js";
import { countryEs } from "../countries.js";
const ok = Number.isFinite;
export const DAY = 864e5;

// Unidades de moneda local por dólar. No hay un proveedor de divisas: se deduce de los propios datos, porque
// precio × acciones está en moneda local y la capitalización en USD. La mediana por moneda absorbe los errores.
const tables = new WeakMap();
export function fxTable(D) {
  if (tables.has(D.cols.price)) return tables.get(D.cols.price);
  const { price, shares, mcap } = D.cols, group = {}, out = { USD: 1 };
  if (!price || !shares) return out;
  for (let i = 0; i < D.n; i++) if (price[i] > 0 && shares[i] > 0 && mcap[i] > 0 && D.cur[i]) (group[D.cur[i]] ??= []).push((price[i] * shares[i]) / mcap[i]);
  for (const [cur, a] of Object.entries(group)) if (cur !== "USD" && a.length >= 5) { a.sort((x, y) => x - y); out[cur] = a[a.length >> 1]; }
  tables.set(price, out);
  return out;
}

export function valueBook(D, positions, cash = 0) {
  const fx = fxTable(D), index = new Map(), want = new Set(positions.map((p) => p.sym));
  for (let i = 0; i < D.n && index.size < want.size; i++) if (want.has(D.sym[i])) index.set(D.sym[i], i);
  const rows = positions.map((p) => {
    const i = index.get(p.sym) ?? -1, price = i < 0 ? NaN : D.cols.price?.[i], rate = i < 0 ? NaN : fx[D.cur[i]];
    const usd = price > 0 && rate > 0 ? (p.qty * price) / rate : NaN, paid = p.cost > 0 && rate > 0 ? (p.qty * p.cost) / rate : NaN;
    return { ...p, i, price, usd, paid, ret: p.cost > 0 && price > 0 ? price / p.cost - 1 : NaN };
  });
  const total = rows.reduce((s, r) => s + (ok(r.usd) ? r.usd : 0), 0) + cash;
  for (const r of rows) r.w = ok(r.usd) && total > 0 ? r.usd / total : NaN;
  const known = rows.filter((r) => ok(r.usd) && ok(r.paid)), paid = known.reduce((s, r) => s + r.paid, 0), gain = known.reduce((s, r) => s + r.usd - r.paid, 0);
  return { rows: rows.sort((a, b) => (b.usd || 0) - (a.usd || 0)), total, cash, cashW: total > 0 ? cash / total : 0, gain, gainPct: paid > 0 ? gain / paid : NaN, missing: rows.filter((r) => !ok(r.usd)).length };
}

export function exposure(rows, keyOf) {
  const m = new Map();
  for (const r of rows) if (ok(r.w)) { const k = keyOf(r.i); m.set(k, (m.get(k) || 0) + r.w); }
  return [...m].map(([key, w]) => ({ key, w })).sort((a, b) => b.w - a.w);
}
// Número efectivo de posiciones: 1 / Σw². Diez acciones con una al 90 % se comportan casi como una sola.
export const effectiveN = (rows) => { const w = rows.map((r) => r.w).filter(ok), t = w.reduce((a, b) => a + b, 0); return t > 0 ? 1 / w.reduce((s, x) => s + (x / t) ** 2, 0) : 0; };

// Peor caída desde un máximo de una serie de retornos mensuales, con los pesos actuales mantenidos cada mes.
export function drawdown(returns) {
  let v = 1, top = 1, worst = 0; const path = [1];
  for (const r of returns) { v *= 1 + r; top = Math.max(top, v); worst = Math.min(worst, v / top - 1); path.push(v); }
  return { worst, path, total: v - 1 };
}
// Historia mensual de la cartera: solo acciones con serie propia. `covered` dice cuánto del dinero representa.
export function bookHistory(D, rows, returns, months = 60) {
  const have = rows.map((r) => ({ r, s: r.i >= 0 && ok(r.w) ? monthlySeries(returns, D.sym[r.i], D.isin?.[r.i], months) : null })).filter((x) => x.s);
  const invested = rows.reduce((s, r) => s + (ok(r.w) ? r.w : 0), 0), covered = have.reduce((s, x) => s + x.r.w, 0);
  if (!have.length || !(invested > 0)) return null;
  const out = [], spy = [];
  for (let m = 0; m < have[0].s.length; m++) {
    let w = 0, v = 0;
    for (const { r, s } of have) if (ok(s[m])) { w += r.w; v += r.w * s[m]; }
    if (w < 0.8 * covered) { if (out.length) break; continue; } // sin datos suficientes ese mes
    out.push(v / w); spy.push((returns.spy?.[returns.spy.length - have[0].s.length + m] ?? NaN) / 1e6);
  }
  if (out.length < 12) return null;
  const pairs = []; for (let a = 0; a < have.length; a++) for (let b = a + 1; b < have.length; b++) { const c = correlation(have[a].s, have[b].s), v = typeof c === "number" ? c : c?.r ?? c?.value; if (ok(v)) pairs.push(v); }
  return { months: out.length, covered: covered / invested, series: out, book: drawdown(out), spy: spy.every(ok) ? drawdown(spy) : null, worstMonth: Math.min(...out), corr: pairs.length ? pairs.reduce((a, b) => a + b, 0) / pairs.length : NaN };
}

// Tormentas: supuestos declarados, no pronósticos.
export function storms(D, R, meta, rows, cashW, drop = 0.35) {
  const known = rows.filter((r) => ok(r.w)), sum = (f) => known.reduce((s, r) => s + r.w * f(r), 0);
  if (!known.length) return [];
  const sector = exposure(rows, (i) => D.sector[i])[0], country = exposure(rows, (i) => D.country[i])[0], beta = (i) => { const b = D.cols.beta?.[i]; return ok(b) ? Math.min(3, Math.max(0.3, b)) : 1; };
  const bear = known.filter((r) => ok(R?.bear?.[r.i])), cover = bear.reduce((s, r) => s + r.w, 0) / (sum(() => 1) || 1);
  const out = [
    { id: "market", name: `El mercado cae ${Math.round(100 * drop)} %`, note: "Cada acción cae según su beta, entre 0,3 y 3. Sin beta, se usa 1.", loss: sum((r) => Math.max(-0.95, -drop * beta(r.i))) },
    { id: "sector", name: `Se hunde a la mitad: ${meta.sectorEs[sector.key]}`, note: `Es tu sector más grande, ${Math.round(100 * sector.w)} % de la cartera.`, loss: -0.5 * sector.w },
    { id: "country", name: `${countryEs(meta.countries[country.key])} pierde 40 %`, note: `Es tu país más grande, ${Math.round(100 * country.w)} % de la cartera.`, loss: -0.4 * country.w },
    { id: "top", name: `${D.ticker[known[0].i]} vale cero`, note: "Tu posición más grande quiebra y las demás no se mueven.", loss: -known[0].w },
  ];
  if (cover > 0.5) out.push({ id: "bear", name: "Todas en su caso bajista", note: `Proyección del modelo a ${R.model?.horizon ?? 5} años, sin calibrar. Cubre ${Math.round(100 * cover)} % de lo invertido.`, loss: bear.reduce((s, r) => s + r.w * (R.bear[r.i] - 1), 0) / cover });
  return out.sort((a, b) => a.loss - b.loss);
}

// Compara la cartera con las reglas que el propio inversor escribió. No juzga si las reglas son buenas.
export function checkRules(D, meta, book, rules, worst) {
  const { rows } = book, top = rows.find((r) => ok(r.w)); if (!top) return [];
  const s = exposure(rows, (i) => D.sector[i])[0], c = exposure(rows, (i) => D.country[i])[0], line = (id, label, who, value, limit) => ({ id, label, who, value, limit, ok: value <= limit + 1e-9 });
  const out = [line("maxPos", "Mayor posición", D.ticker[top.i], 100 * top.w, rules.maxPos), line("maxSector", "Mayor sector", meta.sectorEs[s.key], 100 * s.w, rules.maxSector), line("maxCountry", "Mayor país", countryEs(meta.countries[c.key]), 100 * c.w, rules.maxCountry)];
  if (ok(worst)) out.push(line("maxFall", "Si el mercado cae 35 %", "según las betas", -100 * worst, rules.maxFall));
  return out;
}

export function checkAlert(D, R, i, a, now) {
  if (i < 0) return { hit: false, now: null };
  const price = D.cols.price?.[i], c = D.cols;
  if ((a.kind === "below" || a.kind === "above") && !(price > 0)) return { hit: false, now: null };
  if (a.kind === "below") return { hit: price <= a.value, now: price, gap: price / a.value - 1 };
  if (a.kind === "above") return { hit: price >= a.value, now: price, gap: price / a.value - 1 };
  if (a.kind === "score") { const s = 100 * R?.score?.[i]; return { hit: s <= a.value, now: s }; }
  if (a.kind === "move") { const m = c.perf_1m?.[i]; return { hit: Math.abs(m) >= a.value, now: m }; }
  const days = Math.ceil((c.next_earn?.[i] * 1000 - now) / DAY); return { hit: days >= 0 && days <= a.value, now: days >= 0 ? days : null };
}
export function changes(seen) {
  if (!seen?.prev) return [];
  const out = [];
  for (const [sym, [p, s]] of Object.entries(seen.vals)) { const old = seen.prev.vals[sym]; if (!old) continue; const dp = p > 0 && old[0] > 0 ? p / old[0] - 1 : NaN, ds = ok(s) && s != null && old[1] != null ? 100 * (s - old[1]) : NaN; if (ok(dp) || ok(ds)) out.push({ sym, dp, ds }); }
  return out.sort((a, b) => Math.abs(b.dp || 0) - Math.abs(a.dp || 0));
}

// ---------- calculadoras
// Cuántas acciones comprar para que, si salta la salida, se pierda solo lo decidido de antemano.
export function positionSize({ capital, risk, entry, stop }) {
  if (!(capital > 0) || !(risk > 0 && risk <= 1) || !(entry > 0) || !(stop >= 0) || stop >= entry) return null;
  const lose = capital * risk, qty = Math.min(lose / (entry - stop), capital / entry);
  return { qty, amount: qty * entry, weight: (qty * entry) / capital, lose: qty * (entry - stop), capped: lose / (entry - stop) > capital / entry };
}
export function futureValue(rate, { start, monthly, years }) {
  const m = (1 + rate) ** (1 / 12) - 1, n = Math.round(years * 12), g = (1 + m) ** n;
  return start * g + (Math.abs(m) < 1e-12 ? monthly * n : (monthly * (g - 1)) / m);
}
// Rendimiento anual que haría falta para llegar a la meta. No dice si es posible conseguirlo.
export function goalRate(g) {
  if (!(g.target > 0) || !(g.years > 0) || !(g.start + g.monthly > 0)) return null;
  let lo = -0.99, hi = 10; if (futureValue(hi, g) < g.target) return Infinity;
  if (futureValue(lo, g) > g.target) return lo;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (futureValue(m, g) < g.target) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
export const kelly = (p, win, lose) => (p > 0 && p < 1 && win > 0 && lose > 0 ? Math.max(0, p / lose - (1 - p) / win) : null);
