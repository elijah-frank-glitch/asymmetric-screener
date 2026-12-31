// Descarga lo que la ficha necesita para mostrar los estados financieros y el consenso de cada acción:
//   · historia anual (12 ejercicios) y trimestral (12 trimestres) de las líneas que la fuente publica con historia
//   · último ejercicio y últimos doce meses, línea por línea (resultados, balance y caja)
//   · analistas: recomendaciones, objetivos, estimaciones y sorpresas trimestre a trimestre
// Mismo escáner público que fetch-universe.mjs. Salida: data/statements.json.gz, versionado como respaldo.
// Las series "_h" llegan en la moneda de las cuentas y las cifras sueltas en dólares: aquí todo se guarda en la moneda de las cuentas.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { YEAR_IDS, QUARTER_IDS, LINE_IDS } from "../src/statements.js";

// La fuente tarda. Con --budgetMin N se detiene al cumplir N minutos: como empieza por las empresas más grandes,
// lo descargado reemplaza lo suyo en el respaldo y el resto conserva sus datos anteriores.
const OUT = new URL("../data/statements.json.gz", import.meta.url), limit = Number(process.argv[process.argv.indexOf("--budgetMin") + 1]) || Infinity, t0 = Date.now(), late = () => Date.now() - t0 > limit * 60e3;
const before = existsSync(OUT) ? JSON.parse(gunzipSync(readFileSync(OUT))).rows : {};
// Si la fuente responde 403 o 429 el script se detiene sin insistir: se usa el respaldo del repositorio.
const API = "https://scanner.tradingview.com/global/scan", PAGE = 1000, YEARS = 12, QUARTERS = 12;
const TV = { rev: "total_revenue", gp: "gross_profit", eb: "ebitda", ni: "net_income", eps: "earnings_per_share_diluted", as: "total_assets", debt: "total_debt", fcf: "free_cash_flow", dps: "dps_common_stock_prim_issue",
  rd: "research_and_dev", sga: "sell_gen_admin_exp_other", oi: "oper_income", cash: "cash_n_short_term_invest", ca: "total_current_assets", gw: "goodwill", std: "short_term_debt", ltd: "long_term_debt", cl: "total_current_liabilities", li: "total_liabilities", te: "total_equity", eq: "shrhldrs_equity",
  cfo: "cash_f_operating_activities", cx: "capital_expenditures", cfi: "cash_f_investing_activities", cff: "cash_f_financing_activities", div: "total_cash_dividends_paid" };
const STOCK = new Set(["as", "debt", "cash", "ca", "gw", "std", "ltd", "cl", "li", "te", "eq"]); // saldos: no se suman en doce meses
const recent = (id) => (id === "ebm" ? null : TV[id] + (STOCK.has(id) ? "_fq" : "_ttm"));
const ANALYST = ["recommendation_mark", "recommendation_buy", "recommendation_over", "recommendation_hold", "recommendation_under", "recommendation_sell", "price_target_low", "price_target_median", "price_target_average", "price_target_high", "close", "price_target_1y",
  "earnings_per_share_forecast_next_fy", "revenue_forecast_next_fy", "earnings_release_next_date", "earnings_release_date"];
const COLS = ["fiscal_period_fy_h", ...YEAR_IDS.map((k) => TV[k] + "_fy_h"), ...QUARTER_IDS.map((k) => TV[k] + "_fq_h"), ...LINE_IDS.map((k) => TV[k] + "_fy"), ...LINE_IDS.map(recent), "earnings_fq_h", "revenues_fq_h", ...ANALYST];
const at = (() => { let p = 1; const cut = (n) => [p, (p += n)]; return { y: cut(YEAR_IDS.length), q: cut(QUARTER_IDS.length), f: cut(LINE_IDS.length), t: cut(LINE_IDS.length), e: cut(2), a: cut(ANALYST.length) }; })();

async function page(from) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(90000),
        body: JSON.stringify({ filter: [{ left: "type", operation: "equal", right: "stock" }, { left: "is_primary", operation: "equal", right: true }], columns: COLS, range: [from, from + PAGE], sort: { sortBy: "market_cap_basic", sortOrder: "desc", nullsFirst: false } }) });
      if (r.status === 403 || r.status === 429) throw Object.assign(new Error("la fuente limitó el acceso (HTTP " + r.status + ")"), { stop: true });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (e.stop) throw e; console.warn(`estados ${from}, intento ${attempt}: ${e.message}`); await new Promise((res) => setTimeout(res, 1500 * attempt)); }
  }
  throw new Error("Falló la página " + from);
}
const ok = Number.isFinite, short = (x) => (ok(x) ? Number(x.toPrecision(4)) : null);
const trim = (a) => { while (a.length && a.at(-1) == null) a.pop(); return a; };
// Cambio implícito entre dólares y moneda de las cuentas: la misma cifra del último ejercicio en ambas monedas.
function rate(d) {
  const seen = [];
  for (const id of ["rev", "as", "debt", "ni", "gp"]) { const usd = d[at.f[0] + LINE_IDS.indexOf(id)], own = d[at.y[0] + YEAR_IDS.indexOf(id)]?.[0]; if (ok(usd) && ok(own) && Math.abs(usd) > 1000 && own / usd > 0) seen.push(own / usd); }
  if (!seen.length) return null; seen.sort((a, b) => a - b); return seen[seen.length >> 1];
}
const rows = {};
function take(data) {
  for (const { s, d } of data) {
    if (rows[s]) continue;
    const years = d[0], last = Number(years?.[0]), fx = rate(d), seg = (k) => d.slice(at[k][0], at[k][1]);
    const y = Number.isInteger(last) && last > 1989 && last < 2101 ? seg("y").map((list) => { const o = Array(YEARS).fill(null); years.forEach((v, k) => { const p = last - Number(v); if (p >= 0 && p < YEARS && o[p] == null) o[p] = short(list?.[k]); }); return trim(o); }) : null;
    const q = seg("q").map((l) => trim((l ?? []).slice(0, QUARTERS).map(short)));
    const own = (list) => (fx ? list.map((x) => (ok(x) ? short(x * fx) : null)) : null), f = own(seg("f")), t = own(seg("t"));
    const [eps, rev] = seg("e"), by = new Map();
    for (const [list, k] of [[eps, 1], [rev, 3]]) for (const r of list ?? []) { if (!/^\d{4}-Q\d$/.test(r?.FiscalPeriod ?? "")) continue; const row = by.get(r.FiscalPeriod) ?? [r.FiscalPeriod, null, null, null, null]; row[k] = r.IsReported ? short(r.Actual) : null; row[k + 1] = short(r.Estimate); by.set(r.FiscalPeriod, row); }
    const all = [...by.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), done = all.filter((r) => r[1] != null || r[3] != null).slice(-QUARTERS), next = all.filter((r) => r[1] == null && r[3] == null && (r[2] != null || r[4] != null) && (!done.length || r[0] > done.at(-1)[0])).slice(0, 8);
    const a = seg("a").map((x, k) => (k >= 14 ? (ok(x) ? x : null) : short(x))), covered = a.slice(1, 6).some((x) => x > 0) || a[8] != null || a[12] != null;
    if (!y?.some((l) => l.length) && !f?.some((x) => x != null)) continue;
    rows[s] = [last || null, y, q.some((l) => l.length) ? q : null, f, t, done.length + next.length ? [...done, ...next] : null, covered ? a : null, fx ? Number((1 / fx).toPrecision(6)) : null];
  }
}
const first = await page(0), total = first.totalCount; take(first.data);
let next = PAGE;
await Promise.all(Array.from({ length: 2 }, async () => { while (next < total && !late()) { const from = next; next += PAGE; take((await page(from)).data); await new Promise((r) => setTimeout(r, 300)); } }));
const fresh = Object.keys(rows).length; for (const s in before) rows[s] ??= before[s];
const n = Object.keys(rows).length;
if (!Number.isInteger(total) || n < 0.6 * total) throw new Error(`Estados incompletos: ${n} de ${total}`);
mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
const gz = gzipSync(JSON.stringify({ fetchedAt: new Date().toISOString(), rows }), { level: 9 });
writeFileSync(OUT, gz);
const has = (k) => Object.values(rows).filter((r) => r[k]).length;
console.log(`OK estados: ${n} de ${total} empresas, ${fresh} recién descargadas (${has(2)} con trimestres, ${has(5)} con sorpresas, ${has(6)} con analistas), ${(gz.length / 1e6).toFixed(1)} MB`);
