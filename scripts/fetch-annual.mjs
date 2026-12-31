// Descarga los estados anuales (hasta 12 ejercicios) de todas las acciones: ventas, utilidad neta, caja libre, utilidad bruta, deuda.
// Mismo escáner público que fetch-universe.mjs. Salida: data/annual.json.gz, versionado como respaldo si la fuente falla.
//   { fetchedAt, rows: { símbolo: [último ejercicio, ventas[], utilidad[], caja[], bruta[], deuda[]] } }  del más reciente al más antiguo,
//   en la moneda de las cuentas de cada empresa: así el crecimiento no se mezcla con el tipo de cambio.
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const API = "https://scanner.tradingview.com/global/scan", PAGE = 2500, KEEP = 12;
const SERIES = ["total_revenue_fy_h", "net_income_fy_h", "free_cash_flow_fy_h", "gross_profit_fy_h", "total_debt_fy_h"];
async function page(from) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const r = await fetch(API, {
        method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(90000),
        body: JSON.stringify({
          filter: [{ left: "type", operation: "equal", right: "stock" }, { left: "is_primary", operation: "equal", right: true }],
          columns: ["fiscal_period_fy_h", ...SERIES], range: [from, from + PAGE], sort: { sortBy: "market_cap_basic", sortOrder: "desc", nullsFirst: false },
        }),
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { console.warn(`anual ${from}, intento ${attempt}: ${e.message}`); await new Promise((res) => setTimeout(res, 1500 * attempt)); }
  }
  throw new Error("Falló la página " + from);
}
const short = (x) => (Number.isFinite(x) ? Number(x.toPrecision(4)) : null), rows = {};
const take = (data) => {
  for (const { s, d } of data) {
    const years = d[0], last = Number(years?.[0]);
    if (!Number.isInteger(last) || last < 1990 || last > 2100 || rows[s]) continue;
    // se coloca cada cifra por su año: si a la serie le falta un ejercicio queda un hueco, no un desplazamiento
    const at = d.slice(1).map((list) => { const out = Array(KEEP).fill(null); years.forEach((y, k) => { const p = last - Number(y); if (p >= 0 && p < KEEP && out[p] == null) out[p] = short(list?.[k]); }); while (out.length && out.at(-1) == null) out.pop(); return out; });
    if (at[0].length) rows[s] = [last, ...at];
  }
};
const first = await page(0), total = first.totalCount; take(first.data);
let next = PAGE;
await Promise.all(Array.from({ length: 3 }, async () => { while (next < total) { const from = next; next += PAGE; take((await page(from)).data); } }));
const n = Object.keys(rows).length;
if (!Number.isInteger(total) || n < 0.6 * total) throw new Error(`Historial anual incompleto: ${n} de ${total}`);
mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
const gz = gzipSync(JSON.stringify({ fetchedAt: new Date().toISOString(), rows }), { level: 9 });
writeFileSync(new URL("../data/annual.json.gz", import.meta.url), gz);
console.log(`OK anual: ${n} de ${total} empresas, ${(gz.length / 1e6).toFixed(1)} MB`);
