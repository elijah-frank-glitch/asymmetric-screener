// Aritmética del constructor de escenarios de la ficha. Identidad contable, sin pronóstico:
//   múltiplo = (ventas finales × margen × P/E) / (capitalización × (1 + dilución)^años)
const ok = Number.isFinite;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const INTERM = /Banks|Insurance|Brokers|Financial Conglomerates|Savings/;

export function startingPoint(D, meta, i, v) {
  const sales = D.cols.revenue[i], mcap = D.cols.mcap[i];
  if (!(sales > 0 && mcap > 0)) return null;
  const industryMargin = meta.indNM?.[D.industry[i]] ?? 7, industryPe = Math.round(clamp(meta.indPE?.[D.industry[i]] ?? 16, 6, 40));
  const nm = v("nm"), pe = ok(nm) && nm > 0 ? mcap / (sales * nm / 100) : NaN;
  // supuestos iniciales prudentes: crecimiento a mitad de camino entre lo observado y 4 %, el margen cede 25 % hacia lo normal y el precio, la mitad
  const seen = [v("rev_g"), v("rev_cagr5")].filter(ok), g = seen.length ? clamp(Math.min(...seen), -10, 40) : 4;
  return {
    sales, mcap, nm, pe, industryMargin, industryPe, interm: INTERM.test(D.industries[D.industry[i]]),
    defaults: {
      years: 5, g: Math.round((g + 4) / 2), margin: clamp(Math.round(2 * (ok(nm) && nm > 0 ? 0.75 * nm + 0.25 * industryMargin : industryMargin * 0.7)) / 2, 0.5, 50),
      pe: Math.round(clamp(ok(pe) ? (clamp(pe, 5, 40) + industryPe) / 2 : industryPe, 4, 60)), dilution: clamp(Math.round(2 * (ok(v("shares_g3")) ? v("shares_g3") : 1)) / 2, -5, 15),
    },
  };
}
export function build(start, s) {
  const sales = (1 + s.g / 100) ** s.years, shares = 1 / (1 + s.dilution / 100) ** s.years;
  const now = start.mcap / start.sales, valuation = (s.margin / 100) * s.pe / now; // cambio conjunto de margen y P/E
  const profitable = ok(start.pe);
  const margin = profitable ? s.margin / start.nm : NaN, multiple = profitable ? s.pe / start.pe : NaN;
  return { multiple: sales * valuation * shares, parts: { sales, shares, valuation, margin, multiple } };
}
export function neededGrowth(start, s, target) {
  const rest = (s.margin / 100) * s.pe * start.sales / start.mcap / (1 + s.dilution / 100) ** s.years;
  return rest > 0 ? 100 * ((target / rest) ** (1 / s.years) - 1) : NaN;
}
