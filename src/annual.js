// Historial anual de una empresa: funciones puras, compartidas por la construcción de datos, la ficha y las pruebas.
// Una serie va del ejercicio más reciente al más antiguo y puede tener huecos (null). Todo se mide en la moneda de sus cuentas.
const ok = Number.isFinite;
const r2 = (x) => (ok(x) ? Math.round(x * 100) / 100 : null);

// Crecimiento de cada año frente al anterior; null si falta uno de los dos o si la base no es positiva.
export const growths = (rev) => rev.slice(0, -1).map((x, k) => (ok(x) && x >= 0 && rev[k + 1] > 0 ? 100 * (x / rev[k + 1] - 1) : null));
export const margins = (part, rev) => rev.map((x, k) => (x > 0 && ok(part?.[k]) ? (100 * part[k]) / x : null));

// Peor crecimiento de los últimos n años. Exige que los años sean seguidos y un mínimo de observaciones:
// "más de 20 % cada año" no se puede afirmar de una empresa con un solo dato ni saltándose el año que falta.
export function runWorst(g, min) { const upto = g.findIndex((x) => !ok(x)), run = upto < 0 ? g : g.slice(0, upto); return run.length >= min ? Math.min(...run) : null; }
export const worstYear = (rev, n, min) => runWorst(growths(rev).slice(0, n), min);
export function streak(rev) { const g = growths(rev); let k = 0; while (k < g.length && ok(g[k]) && g[k] > 0) k++; return ok(g[0]) ? k : null; }
const spread = (a) => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
export const spreadOf = (list, min) => { const a = list.filter(ok); return a.length >= min ? spread(a) : null; };
export const shareUp = (list, min) => { const a = list.filter(ok); return a.length >= min ? (100 * a.filter((x) => x > 0).length) / a.length : null; };
const total = (a) => a.reduce((s, x) => s + x, 0);

export const ANNUAL_IDS = ["rev_min3", "rev_min5", "rev_min10", "rev_streak", "gm_sd5", "gm_ch22", "fcf_pos5", "ni_pos5", "cash_conv5"];
// row: [último ejercicio, ventas[], utilidad[], caja libre[], utilidad bruta[], deuda[]]
export function annualMetrics(row) {
  if (!row) return Object.fromEntries(ANNUAL_IDS.map((k) => [k, null]));
  const [last, rev, ni, fcf, gp] = row, gm = margins(gp, rev), base = gm[last - 2022];
  const pairs = [0, 1, 2, 3, 4].filter((k) => ok(ni[k]) && ok(fcf[k])), earned = total(pairs.map((k) => ni[k])), kept = total(pairs.map((k) => fcf[k]));
  return {
    rev_min3: r2(worstYear(rev, 3, 3)), rev_min5: r2(worstYear(rev, 5, 3)), rev_min10: r2(worstYear(rev, 10, 6)), rev_streak: streak(rev),
    gm_sd5: r2(spreadOf(gm.slice(0, 5), 4)),
    gm_ch22: last > 2022 && ok(gm[0]) && ok(base) ? r2(gm[0] - base) : null,
    fcf_pos5: r2(shareUp(fcf.slice(0, 5), 3)), ni_pos5: r2(shareUp(ni.slice(0, 5), 3)),
    cash_conv5: pairs.length >= 3 && earned > 0 ? r2((100 * kept) / earned) : null,
  };
}

// Serie lista para dibujar, del año más antiguo al más reciente. scale convierte a dólares con el cambio de hoy (o 1).
export function timeline(row, scale = 1) {
  if (!row) return [];
  const [last, rev, ni, fcf, gp, debt] = row, g = growths(rev), gm = margins(gp, rev), nm = margins(ni, rev), fm = margins(fcf, rev), k = (a, i) => (ok(a?.[i]) ? a[i] * scale : null);
  return rev.map((_, i) => ({ year: last - i, rev: k(rev, i), ni: k(ni, i), fcf: k(fcf, i), gp: k(gp, i), debt: k(debt, i), g: ok(g[i]) ? g[i] : null, gm: gm[i], nm: nm[i], fm: fm[i] })).filter((x) => ok(x.rev)).reverse();
}
