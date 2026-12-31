// Terminal: cada orden con datos pequeños, entradas hostiles y, si están los datos locales, una pasada real. Sin red.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { execute, company, metricOf, histogram, toCsv, suggest, COMMANDS, MAX_COMMAND } = await import("../src/terminal/commands.js");
const n = 120, seq = (f) => Array.from({ length: n }, (_, i) => f(i));
const D = { n, sym: seq((i) => "NYSE:" + (i === 0 ? "KO" : i === 1 ? "META" : i === 2 ? "AAPL" : "Z" + i)), name: seq((i) => (i === 0 ? "Coca-Cola Company" : i === 1 ? "Meta Platforms" : i === 2 ? "Apple" : "Zeta " + i)), cur: seq(() => "USD"), isin: seq(() => null), common: seq(() => 1), sector: seq((i) => i % 2), country: seq(() => 0), industry: seq(() => 0), exchange: seq(() => 0),
  countries: ["United States"], sectors: ["Finance", "Technology Services"], industries: ["Packaged Software"], exchanges: ["NYSE"], cols: { mcap: seq((i) => 1e10 - i * 1e6), liq_usd: seq(() => 1e7), revenue: seq(() => 1e9), roic: seq((i) => i / 4), pe: seq((i) => (i % 7 ? 5 + i / 12 : -3)), rev_g: seq((i) => i / 3), price: seq((i) => 10 + i), shares: seq(() => 1e6), beta: seq(() => 1), perf_1m: seq(() => 2), perf_1y: seq(() => -4), next_earn: seq(() => 0), fcf_yield: seq(() => 3), gm: seq(() => 40), om: seq(() => 10), ps: seq(() => 2), de: seq(() => 0.4) } };
D.ticker = D.sym.map((s) => s.split(":")[1]);
const catalog = [["roic", "ROIC", "pct"], ["pe", "P/E", "x"], ["rev_g", "Crecimiento de ventas", "pct"], ["mcap", "Capitalización", "usd"], ["fcf_yield", "Rendimiento de caja", "pct"], ["gm", "Margen bruto", "pct"], ["om", "Margen operativo", "pct"], ["ps", "P/S", "x"], ["de", "Deuda / patrimonio", "x"], ["perf_1y", "Un año", "pct"]].map(([id, label, unit]) => ({ id, label, unit, desc: label, cat: "x", better: 1 }));
const meta = { catalog, categories: ["x"], countries: D.countries, sectors: D.sectors, sectorEs: ["Finanzas", "Tecnología"], industries: D.industries, industryEs: ["Software"], exchanges: D.exchanges }, ranked = seq((i) => i), calls = [];
const investor = { positions: [{ sym: "NYSE:KO", qty: 10, cost: 5, at: 0 }], cash: 0, alerts: [{ id: "NYSE:KO|below", sym: "NYSE:KO", kind: "below", value: 50 }], rules: {}, goal: {} };
const ctx = { D, meta, R: { score: seq((i) => 1 - i / n), base: seq(() => 2), bear: seq(() => 0.5), bull: seq(() => 4), model: { horizon: 5 } }, ranked, rankPos: Int32Array.from(ranked), settings: { capital: 10000 }, investor, now: Date.now(), tabs: [["portfolio", "Portafolio"], ["metrics", "Métricas y modelo"]],
  load: { metrics: async () => {}, returns: async () => ({ end: 24000, rows: {} }), history: async () => ({ n: 0, cols: {}, m: { 1: [], 3: [], 5: [] }, year: [], issuer: [] }), themes: async () => ({ themes: {} }) },
  act: { open: (i) => calls.push(["open", i]), goTab: (k) => calls.push(["tab", k]), addPosition: (p) => calls.push(["pos", p]), addAlert: (...a) => calls.push(["alert", ...a]) } };
const run = (t) => execute(t, ctx), kind = async (t) => (await run(t))?.kind;

assert.equal((await run("KO")).title, "KO"); assert.equal((await run("coca-cola")).title, "KO"); assert.equal((await run("empresa AAPL")).title, "AAPL");
assert.equal((await run("META")).title, "META", "en mayúsculas y sola es la empresa"); assert.equal((await run("meta 10000 a 100000 en 10 con 200")).items[0][0], "Rendimiento necesario");
assert.equal(await kind("comparar KO AAPL"), "table"); assert.equal(await kind("comparar KO"), "error"); assert.equal((await run("top 5")).rows.length, 5);
{ const b = await run("filtra roic > 20"); assert.equal(b.count, D.cols.roic.filter((x) => x >= 20).length); assert(b.rows.every((r) => D.cols.roic[r.i] >= 20)); assert.equal((await run("roic > 20 y p/e < 15")).kind, (await run("filtra roic > 20 y p/e < 15")).kind); }
assert.equal((await run("top 3 roic > 20")).rows.length, 3); assert.equal(await kind("filtra hola"), "error");
{ const b = await run("distribucion roic KO"); assert.equal(b.kind, "hist"); assert.equal(b.h.bins.reduce((a, x) => a + x, 0) > 100, true); assert.equal(b.i, 0); assert.equal((await run("distribución p/e")).kind, "hist"); assert.equal(await kind("distribucion nada"), "error"); }
assert.equal(await kind("correlacion KO AAPL"), "error"); assert.equal((await run("riesgo")).rows.length, 1); assert.equal(await kind("tormenta 40"), "table"); assert.equal(await kind("tormenta 200"), "error");
assert.equal((await run("tamano capital 10000 riesgo 1 entrada 50 salida 42")).items[0][1], "12,50"); assert.equal(await kind("tamaño entrada 5 salida 9"), "error");
assert.equal((await run("kelly 60 gana 100 pierde 100")).items[0][1], "20,0 %"); assert.equal(await kind("kelly"), "error"); assert.equal((await run("alertas")).rows[0].cells[3], "Se cumple");
calls.length = 0; await run("posicion KO 1.500,5 a 60,25"); await run("alerta AAPL > 300"); await run("alerta KO score 40"); await run("abrir AAPL"); await run("ir métricas");
assert.deepEqual(calls, [["pos", { sym: "NYSE:KO", qty: 1500.5, cost: 60.25 }], ["alert", "NYSE:AAPL", "above", 300], ["alert", "NYSE:KO", "score", 40], ["open", 2], ["tab", "metrics"]]);
assert.equal(await kind("ayuda"), "help"); assert.equal(await kind("limpiar"), "clear"); assert.equal(await run("   "), null); assert.equal(await run(null), null);
for (const t of ["__proto__", "constructor", "<script>", "posicion", "posicion KO -5", "alerta", "meta", "ir", "comparar", "()[]{}\\", "historia", "historia roic > 20", "9".repeat(5000), "a ".repeat(MAX_COMMAND), "=1+1", "%%%", "filtra", "top 0", "top 999"]) { const b = await run(t); assert(b && typeof b.kind === "string", t); if (b.kind === "error") assert(b.text.length < 700, t); }
assert.equal((await execute("tormenta", { ...ctx, investor: { ...investor, positions: [] } })).kind, "error");
const broken = await execute("filtra roic > 20", { ...ctx, load: { ...ctx.load, metrics: async () => { throw Error("HTTP 500"); } } }); assert.equal(broken.kind, "error"); assert.match(broken.text, /descargar/);
for (const c of COMMANDS) if (!["historia", "correlacion", "empresa", "comparar", "abrir", "top", "distribucion"].includes(c.id)) assert.notEqual((await run(c.use)).kind, "error", "el ejemplo de la ayuda debe funcionar: " + c.use);
assert.equal(company(D, "ko"), 0); assert.equal(company(D, ""), -1); assert.equal(metricOf(meta, "p/e").id, "pe"); assert.equal(metricOf(meta, ""), null);
assert.equal(histogram(seq(() => 5), ranked, "roic"), null, "sin variación no hay histograma"); assert.equal(histogram(undefined, ranked, "roic"), null);
const csv = toCsv({ cols: [{ l: "a" }, { l: "b" }], rows: [{ raw: ["=HYPERLINK(1)", 2] }, { raw: ['di "x", y', NaN] }] }); assert.equal(csv, 'a,b\r\n\'=HYPERLINK(1),2\r\n"di ""x"", y",');
assert(suggest("com", D).some((x) => x.label === "comparar")); assert(suggest("comparar AA", D).some((x) => x.text === "comparar AAPL ")); assert.deepEqual(suggest("", D), []);
console.log("OK · terminal: órdenes, símbolos, entradas hostiles, errores de red, CSV y sugerencias");

// ---- con los datos locales, si están
const file = (f) => new URL("../public/" + f, import.meta.url), read = (f) => JSON.parse(readFileSync(file(f)));
if (existsSync(file("data/meta.json")) && existsSync(file("data/core.bin.json"))) {
  const { decodeCore } = await import("../src/corebin.js"), { runModel, passesFilters, DEFAULT_FILTERS } = await import("../src/engine.js"), { strategies } = await import("../src/adaptive.js"), { funnel } = await import("../src/sections/funnel.js");
  const M = read("data/meta.json"), core = decodeCore(readFileSync(file("data/" + M.coreFile))), L = { ...core, n: M.n, dirs: Object.fromEntries(M.catalog.map((m) => [m.id, m.better || 1])), countries: M.countries, sectors: M.sectors, industries: M.industries, exchanges: M.exchanges, indNM: M.indNM };
  const R = runModel(L, { preset: "adaptive", weights: {}, params: { ...strategies.adaptive.params }, horizon: 5 }), rk = []; for (let i = 0; i < L.n; i++) if (passesFilters(L, i, DEFAULT_FILTERS) && !R.flagged[i] && Number.isFinite(R.E[i])) rk.push(i); rk.sort((a, b) => R.score[b] - R.score[a]);
  const pos = new Int32Array(L.n).fill(-1); rk.forEach((i, k) => (pos[i] = k));
  const f = funnel(L, R, DEFAULT_FILTERS, rk.length, 5); assert.equal(f.rows[0].n, L.n); assert.equal(f.rows[7].n, rk.length, "el embudo termina en el mismo ranking que ve el usuario"); assert(f.rows.every((r, k) => !k || r.n <= f.rows[k - 1].n)); assert.equal(f.stopOf(rk[0], true, true), 9);
  const live = { ...ctx, D: L, meta: M, R: { ...R, model: { horizon: 5 } }, ranked: rk, rankPos: pos, investor: { ...investor, positions: [{ sym: "NASDAQ:AAPL", qty: 10, cost: 180 }, { sym: "NYSE:KO", qty: 20, cost: 50 }] }, load: { metrics: async (ids) => { for (const id of ids) L.cols[id] ??= read(`data/m/${id}.json`); }, returns: async () => read("returns-monthly.json"), history: async () => read("search-history.json"), themes: async () => read("data/search/themes.json") } };
  for (const c of COMMANDS.filter((c) => !["abrir", "ir"].includes(c.id))) { const t = performance.now(), b = await execute(c.use, live); assert.notEqual(b.kind, "error", c.use + " → " + b.text); assert(performance.now() - t < 4000, "lento: " + c.use); }
  const { fxTable } = await import("../src/investor/risk.js"), fx = fxTable(L); assert(fx.EUR > 0.6 && fx.EUR < 1.3); assert(fx.JPY > 80 && fx.JPY < 260);
  console.log(`OK · con datos reales: ${rk.length.toLocaleString("es")} en el ranking, embudo y ${COMMANDS.length - 2} órdenes`);
}
