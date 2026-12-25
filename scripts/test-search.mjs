// Pruebas del buscador de ideas, el generador, la calibración y el constructor de escenarios.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parseIdea, findCompany } from "../src/search/parse.js";
import { THEMES } from "../src/search/themes.js";
import { historyMask, evaluate, growthOdds, inHistory } from "../src/search/history.js";
import { generateTheses, splitYears, GENES, fitness } from "../src/search/generate.js";
import { calibrator, calibrated } from "../src/ml/calibrate.js";
import { build, neededGrowth } from "../src/scenario.js";

const read = (f) => JSON.parse(readFileSync(new URL("../" + f, import.meta.url)));
const metric = (q, id) => { const c = parseIdea(q).criteria.find((x) => x.kind === "metric" && x.id === id); return c && [c.op, c.a, c.b]; };
const kinds = (q, k) => parseIdea(q).criteria.filter((c) => c.kind === k).map((c) => (c.neg ? "-" : "") + (c.id ?? c.label));

// ---- intérprete
assert.deepEqual(metric("margen bruto mayor a 40%", "gm"), [">=", 40, undefined]);
assert.deepEqual(metric("P/E menor a 15", "pe"), ["<=", 15, undefined]);
assert.deepEqual(metric("deuda/patrimonio menor a 0,5", "de"), ["<=", 0.5, undefined]);
assert.deepEqual(metric("al menos 30% de margen operativo", "om"), [">=", 30, undefined]);
assert.deepEqual(metric("capitalización entre 500 millones y 5 mil millones", "mcap"), ["between", 5e8, 5e9]);
assert.deepEqual(metric("ventas > 500 millones", "revenue"), [">=", 5e8, undefined]);
assert.deepEqual(metric("small y mid caps", "mcap"), ["between", 3e8, 1e10]);
assert.deepEqual(metric("sin deuda", "net_cash_pct"), [">=", 0, undefined]);
assert.deepEqual(metric("crecimiento de ventas a 5 años superior al 15%", "rev_cagr5"), [">=", 15, undefined]);
assert.equal(parseIdea("crecimiento de ventas a 5 años superior al 15%").horizon, null, "el plazo de la métrica no es el horizonte");
assert.deepEqual(metric("que paguen dividendo", "div_yield"), [">=", 2, undefined]);
assert.deepEqual(metric("sin dividendos", "div_yield"), ["<=", 0.01, undefined]);
assert.deepEqual(kinds("mineras de oro en Canadá", "theme"), ["gold"]);
assert.deepEqual(kinds("mineras de oro en Canadá", "industry"), []);
assert.deepEqual(kinds("software en Europa excepto Reino Unido", "place"), ["Europa", "-Reino Unido"]);
assert.deepEqual(kinds("crecimiento alto, sin China", "place"), ["-China"]);
{ const p = parseIdea("que puedan triplicar mi dinero en 3 años"); assert.equal(p.goal, 3); assert.equal(p.horizon, 3); assert.equal(p.criteria.length, 0); assert.deepEqual(p.unknown, []); }
assert.equal(parseIdea("hacer 10x en 5 años").goal, 5);
for (const q of ["", "   ", "???", null, undefined, 42, "a".repeat(5000)]) assert(Array.isArray(parseIdea(q).criteria));
assert.equal(parseIdea("a".repeat(5000)).raw.length, 240);
assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length, "ids de tema repetidos");
for (const t of THEMES) { new RegExp(t.en.join("|")); assert.equal(t.es.join("").normalize("NFD").replace(/[\u0300-\u036f]/g, ""), t.es.join(""), "los alias no llevan acentos: " + t.id); }
console.log("OK · intérprete: números, rangos, negaciones, tamaños, lugares, metas y entradas vacías");

// ---- historial y generador
const H = read("public/search-history.json"), n = H.year.length;
assert(Object.values(H.cols).every((c) => c.length === n) && H.company.length === n);
const all = evaluate(H, new Uint8Array(n).fill(1), 5, 2);
assert(Math.abs(all.hit - all.base) < 1e-9 && Math.abs(all.loss - all.baseLoss) < 1e-9, "todo el mercado = tasa base");
for (const h of [1, 3, 5]) { // purga: ningún resultado usado para aprender se conoció después de empezar el examen
  const { train, test } = splitYears(H, h);
  assert(train.length >= 3 && test.length >= 3);
  assert(Math.max(...train) + h <= Math.min(...test), "fuga temporal a " + h);
  assert(!train.some((y) => test.includes(y)));
  // cambiar resultados del examen no puede alterar la aptitud de aprendizaje
  const mask = historyMask(H, [GENES[0].cond]), a = fitness(H, mask, h, 2, train);
  const fake = { ...H, m: { ...H.m, [h]: H.m[h].map((x, i) => (test.includes(H.years[H.year[i]]) && x != null ? 9999 : x)) } };
  assert.equal(fitness(fake, mask, h, 2, train), a);
}
for (const g of GENES) assert(inHistory(g.cond.id), g.name);
{ let last = 1; for (const g of [-40, -10, 0, 5, 10, 20, 40, 90, 400]) { const o = growthOdds(H, 5e8, g, 5); assert(o.share <= last && o.share >= 0 && o.share <= 1); last = o.share; } }
console.log("OK · historial de", n, "casos, purga temporal y tasas base de crecimiento");

// ---- calibración
const study = read("public/ml-study.json");
for (const mk of ["US", "CN", "IN", "other"]) for (const h of [1, 3, 5]) {
  for (let j = 0; j < 5; j++) { const c = calibrator(study, mk, h, j); let last = -1; for (let p = 0; p <= 1; p += 0.01) { const v = c.map(p); assert(v >= last - 1e-12 && v >= 0 && v <= 1); last = v; } }
  for (const p of [[0.9, 0.5, 0.3, 0.1, 0.02], [0.02, 0.01, 0, 0.95, 0.9], [0.4, 0.09, 0.01, 0.2, 0.06]]) {
    const [two, three, five, loss, half] = calibrated(study, mk, h, p);
    assert(five <= three && three <= two && half <= loss && two + loss <= 1 + 1e-9);
  }
}
{ const r = study.results["US-all-5"].reliability[0], c = calibrator(study, "US", 5, 0); // no puede prometer más que lo observado en sus tramos
  assert(c.hi <= Math.max(...["US", "USX"].flatMap((k) => study.results[k + "-all-5"].reliability[0].bins.map((b) => b.actual))) + 1e-9); assert(r.forecast > r.actual); }
console.log("OK · calibración monótona y coherente en 4 mercados y 3 plazos");

// ---- constructor de escenarios
{ const start = { sales: 1e9, mcap: 2e9, nm: 10, pe: 20 };
  const same = build(start, { years: 5, g: 0, margin: 10, pe: 20, dilution: 0 }); assert(Math.abs(same.multiple - 1) < 1e-12);
  const s = { years: 5, g: 12, margin: 14, pe: 17, dilution: 2 }, r = build(start, s), p = r.parts;
  assert(Math.abs(p.sales * p.margin * p.multiple * p.shares - r.multiple) < 1e-12, "las partes multiplican al total");
  const g = neededGrowth(start, s, 3); assert(Math.abs(build(start, { ...s, g }).multiple - 3) < 1e-9, "el crecimiento requerido alcanza la meta"); }
console.log("OK · identidad del constructor de escenarios");

// ---- universo actual (si está compilado)
if (existsSync(new URL("../public/data/search/themes.json", import.meta.url))) {
  const { loadData } = await import("./load-node.mjs"), { runIdea, similarTo, textHits } = await import("../src/search/run.js"), { shardOf } = await import("../src/search/text.js"), { passesFilters, DEFAULT_FILTERS } = await import("../src/engine.js");
  const { D, meta } = loadData(), themes = read("public/data/search/themes.json");
  assert.equal(themes.builtAt, meta.builtAt, "índice de otra versión: ejecutar scripts/build-search.mjs");
  const base = Uint8Array.from({ length: D.n }, (_, i) => +passesFilters(D, i, DEFAULT_FILTERS)), nv = findCompany(D, "nvidia");
  assert.equal(D.sym[nv], "NASDAQ:NVDA");
  const idea = parseIdea("software en Japón con margen bruto mayor a 60%", D, meta), r = runIdea(D, meta, idea, base, themes);
  assert(r.hits.length > 0 && r.hits.every((i) => base[i] && D.cols.gm[i] >= 60 && meta.countries[D.country[i]] === "Japan"));
  for (const { k, gain } of r.relax) { const x = runIdea(D, meta, { ...idea, criteria: idea.criteria.filter((_, q) => q !== k) }, base, themes); assert.equal(x.hits.length, r.hits.length + gain, "el conteo al relajar es exacto"); }
  const sim = similarTo(D, nv, base, themes, 12); assert(sim.length === 12 && !sim.some((x) => x.i === nv) && sim.filter((x) => D.sector[x.i] === D.sector[nv]).length >= 6);
  const shard = (k) => { const f = new URL(`../public/data/search/t/${k}.json`, import.meta.url); return existsSync(f) ? JSON.parse(readFileSync(f)) : null; };
  const t = await textHits("titanium", shard, shardOf); assert(t.hits.size > 5 && [...t.hits.keys()].every((i) => i >= 0 && i < D.n));
  for (const [id, a] of Object.entries(themes.themes)) for (let k = 0; k < a.length; k += 2) if (!(a[k] < D.n && (k === 0 || a[k] > a[k - 2]))) assert.fail("tema dañado " + id);
  D.cols.net_cash_pct ??= D.cols.net_cash.map((x, i) => (x == null ? null : (100 * x) / D.cols.mcap[i]));
  const pool = []; for (let i = 0; i < D.n; i++) if (base[i]) pool.push(i);
  const fixed = [{ id: "gm", op: ">=", a: 30 }], g1 = generateTheses(H, D, pool, fixed, { h: 3, seed: 5 }), g2 = generateTheses(H, D, pool, fixed, { h: 3, seed: 5 });
  assert.deepEqual(g1.theses.map((x) => x.id), g2.theses.map((x) => x.id), "misma semilla, mismas tesis");
  for (const x of g1.theses) { assert(!x.genes.some((g) => g.family === "gross"), "no contradice al usuario"); assert(x.rows.every((i) => x.conds.every((c) => c.op === ">=" ? D.cols[c.id][i] >= c.a : c.op === "<=" ? D.cols[c.id][i] <= c.a : D.cols[c.id][i] >= c.a && D.cols[c.id][i] <= c.b))); }
  console.log("OK · universo actual:", r.hits.length, "coincidencias verificadas, parecidas, índice de texto y", g1.theses.length, "tesis reproducibles");
}
