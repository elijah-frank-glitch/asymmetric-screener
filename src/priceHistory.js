// Historia aproximada del precio, en la moneda de cotización: puntos [mes (con fracción), precio].
// La serie mensual termina antes que la cotización, así que NO se puede anclar su último cierre al precio actual:
// se borraría lo ocurrido entre ambas fechas. Se ancla con los cambios exactos a 6 meses y 1 año, y se añade el precio actual al final.
import { monthlySeries } from "./correlations.js";
const ok = Number.isFinite;
const STEPS = [["perf_5y", 60], ["perf_3y", 36], ["perf_1y", 12], ["perf_6m", 6], ["perf_1m", 1]];
export function timeOf(date) {
  const d = new Date(date), y = d.getUTCFullYear(), m = d.getUTCMonth();
  return 12 * y + m + d.getUTCDate() / new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}
export function priceHistory({ returns, sym, isin, price, perf, date }) {
  if (!(price > 0)) return null;
  const now = timeOf(date), past = STEPS.map(([id, m]) => [now - m, price / (1 + perf(id) / 100), id]).filter((p) => ok(p[1]) && p[1] > 0);
  const s = returns && monthlySeries(returns, sym, isin, 60);
  if (s) {
    let first = s.length; while (first > 0 && ok(s[first - 1])) first--;
    // el cierre del mes m ocurre en el instante m + 1
    let v = 1; const t0 = returns.end + 1 - (s.length - first), idx = [[t0, 1], ...s.slice(first).map((x, k) => [t0 + k + 1, (v *= 1 + x)])].filter((p) => p[0] < now && p[1] > 0);
    const at = (t) => { const k = idx.findIndex((p) => p[0] >= t); if (k < 0 || (k === 0 && idx[0][0] > t)) return NaN; if (k === 0) return Math.log(idx[0][1]); const [a, b] = [idx[k - 1], idx[k]], w = (t - a[0]) / (b[0] - a[0]); return (1 - w) * Math.log(a[1]) + w * Math.log(b[1]); };
    const gaps = past.filter((p) => p[2] === "perf_6m" || p[2] === "perf_1y").map((p) => Math.log(p[1]) - at(p[0])).filter(ok);
    if (idx.length >= 12 && gaps.length) { const f = Math.exp(gaps.reduce((a, b) => a + b, 0) / gaps.length); return { pts: [...idx.map(([t, x]) => [t, x * f]), [now, price]], rough: false }; }
  }
  return past.length < 3 ? null : { pts: [...past.map((p) => [p[0], p[1]]), [now, price]], rough: true };
}
