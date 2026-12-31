// Panel histórico compacto para comprobar ideas en el navegador (EE. UU., 2011–2025, data/backtest/panel.json.gz).
// Salida: public/search-history.json, solo con ratios derivados y el múltiplo posterior. Se versiona en el repo.
//   years[], spy{h:[múltiplo por año]}, year[], company[], cols{id:[…]}, m{1|3|5:[múltiplo × 1000 | null]}
//   growth: tasas base de crecimiento de ventas (cuantiles del CAGR observado a 1, 3 y 5 años por tamaño)
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { HISTORY_COLS } from "../src/search/history.js";
import { runWorst, spreadOf, shareUp } from "../src/annual.js";

const root = new URL("../", import.meta.url);
const p = JSON.parse(gunzipSync(readFileSync(new URL("data/backtest/panel.json.gz", root))));
const ok = Number.isFinite, r3 = (x) => (ok(x) ? +x.toPrecision(3) : null);
const years = [], year = [], company = [], cols = Object.fromEntries(HISTORY_COLS.map((k) => [k, []])), m = { 1: [], 3: [], 5: [] }, spy = { 1: [], 3: [], 5: [] };
// reglas de "cada año": solo miran fotos anteriores o de la misma fecha, nunca posteriores
const back = (id, i, y, n) => Array.from({ length: Math.min(n, y + 1) }, (_, k) => p.snapshots[p.dates[y - k]].cols[id]?.[i] ?? null);
const YEARLY = {
  rev_min3: (i, y) => runWorst(back("rev_g", i, y, 3), 3), rev_min5: (i, y) => runWorst(back("rev_g", i, y, 5), 3), rev_min10: (i, y) => runWorst(back("rev_g", i, y, 10), 6),
  gm_sd5: (i, y) => spreadOf(back("gm", i, y, 5), 4), fcf_pos5: (i, y) => shareUp(back("fcf_m", i, y, 5), 3), ni_pos5: (i, y) => shareUp(back("nm", i, y, 5), 3),
};
p.dates.forEach((date, y) => {
  const C = p.snapshots[date].cols, F = p.fwd[date], P = p.partial[date];
  years.push(+date.slice(0, 4));
  for (const h of [1, 3, 5]) spy[h].push(P[h] ? null : r3(1 + p.spy[date][h]));
  for (let i = 0; i < p.companies.length; i++) {
    // mismos mínimos de entrada que la app; el resultado posterior no interviene en la selección
    if (!(C.mcap[i] >= 1e8 && C.liq_usd[i] >= 1e5 && C.revenue[i] > 1e6)) continue;
    year.push(y); company.push(i);
    for (const k of HISTORY_COLS) cols[k].push(r3(YEARLY[k] ? YEARLY[k](i, y) : k === "net_cash_pct" ? (100 * C.net_cash[i]) / C.mcap[i] : k === "mcap" || k === "revenue" ? C[k][i] / 1e6 : C[k]?.[i]));
    for (const h of [1, 3, 5]) m[h].push(P[h] || !ok(F[h][i]) ? null : Math.max(0, Math.round(1000 * (1 + F[h][i]))));
  }
});
// ---- tasas base de crecimiento: ventas de la misma empresa h años después
const sizes = [[0, 300], [300, 2000], [2000, 10000], [10000, Infinity]], growth = {};
const q = (a, x) => { const t = x * (a.length - 1), k = Math.floor(t); return a[k] + (a[Math.min(a.length - 1, k + 1)] - a[k]) * (t - k); };
for (const h of [1, 3, 5]) growth[h] = sizes.map(([lo, hi]) => {
  const a = [], ids = new Set();
  for (let y = 0; y + h < p.dates.length; y++) {
    const A = p.snapshots[p.dates[y]].cols, B = p.snapshots[p.dates[y + h]].cols;
    for (let i = 0; i < p.companies.length; i++) {
      const s = A.revenue[i] / 1e6;
      if (!(A.mcap[i] >= 1e8 && s >= Math.max(10, lo) && s < hi && B.revenue[i] > 0)) continue;
      a.push(100 * ((B.revenue[i] / A.revenue[i]) ** (1 / h) - 1)); ids.add(i);
    }
  }
  a.sort((x, z) => x - z);
  return { lo, hi: ok(hi) ? hi : null, n: a.length, companies: ids.size, q: Array.from({ length: 41 }, (_, k) => +q(a, k / 40).toFixed(1)) };
});
const json = JSON.stringify({ version: 1, source: "SEC XBRL + precios ajustados · NYSE/Nasdaq", years, spy, year, company, cols, m, growth });
writeFileSync(new URL("public/search-history.json", root), json);
console.log(`OK search-history: ${year.length} observaciones, ${new Set(company).size} empresas, ${(json.length / 1e6).toFixed(2)} MB`);
for (const h of [1, 3, 5]) console.log(h, "crecimiento mediano por tamaño", growth[h].map((g) => `${g.q[20]}% (P90 ${g.q[36]}%, n=${g.n})`).join(" · "));
