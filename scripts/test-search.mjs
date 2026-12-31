// Pruebas del buscador de ideas, el generador, la calibración y el constructor de escenarios.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parseIdea, findCompany } from "../src/search/parse.js";
import { THEMES } from "../src/search/themes.js";
import { historyMask, passes, evaluate, growthOdds, inHistory } from "../src/search/history.js";
import { generateTheses, splitYears, GENES, fitness } from "../src/search/generate.js";
import { rankColumn } from "../src/ratios.js";
import { calibrator, calibrated, adjusted, separates } from "../src/ml/calibrate.js";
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
assert.equal(parseIdea("a".repeat(5000)).raw.length, 600);
assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length, "ids de tema repetidos");
for (const t of THEMES) { new RegExp(t.en.join("|")); assert.equal(t.es.join("").normalize("NFD").replace(/[\u0300-\u036f]/g, ""), t.es.join(""), "los alias no llevan acentos: " + t.id); }
console.log("OK · intérprete: números, rangos, negaciones, tamaños, lugares, metas y entradas vacías");

// ---- frases reales: ninguna puede devolver lo contrario de lo pedido
const show = (q) => { const p = parseIdea(q); return [...p.criteria.map((x) => (x.neg ? "-" : "") + (x.kind === "metric" ? `${x.id}${x.op === "between" ? `[${x.a},${x.b}]` : x.op + x.a}` : x.kind === "any" ? x.parts.map((y) => y.id || y.label).join("|") : x.id || x.label)), ...(p.notes.length ? ["aviso"] : [])].sort().join(" "); };
const PHRASES = `
que no paguen dividendo = div_yield<=0.01
que no quiero que paguen dividendos = div_yield<=0.01
sin historial de dividendos = div_yield<=0.01
que paguen dividendos altos = div_yield>=2
que no quemen caja = fcf_m>=0
biotech que no queme caja = Biotecnología fcf_m>=0
crecimiento alto pero sin quemar caja = fcf_m>=0 rev_g>=15
que no generen caja = fcf_m<=0
que no pierdan dinero = nm>=0
no quiero que pierdan dinero = nm>=0
que no tengan pérdidas = nm>=0
no rentables = nm<=0
que todavía no sean rentables = nm<=0
nada rentables = nm<=0
poco rentables = roic<=5
no muy endeudadas = de<=1.5
sin mucha deuda = de<=1.5
que no tengan mucha deuda = de<=1.5
sin deuda excesiva = de<=1.5
evitando empresas endeudadas = de<=1.5
muy endeudadas = de>=1.5
que tengan poca o ninguna deuda = de<=0.5
que no tengan deuda = net_cash_pct>=0
sin pérdidas ni deuda = net_cash_pct>=0 nm>=0
sin deuda ni pérdidas = net_cash_pct>=0 nm>=0
que no paguen dividendo ni tengan deuda = div_yield<=0.01 net_cash_pct>=0
que no diluyan = buyback>=0
que ni diluyan ni quemen caja = buyback>=0 fcf_m>=0
sin recompras = buyback<=1
sin fundador = founder<=0
no volátiles = beta<=1.3
que no crezcan = rev_g<=5
poco crecimiento = rev_g<=5
que no tengan crecimiento negativo = rev_g>=0
que no sean de alto crecimiento = rev_g<=15
que crezcan más de 20% = rev_g>=20
crecimiento mayor al 20 y menor al 50 = rev_g[20,50]
crecimiento no menor al 10% = rev_g>=10
no más de 20% de crecimiento = rev_g<=20
que no tengan margen bruto mayor a 40% = gm<=40
margen neto mayor a -5% = nm>=-5
margen neto no mayor a 10% = nm<=10
pe menor a 10 = pe<=10
P/E que no supere 15 = pe<=15
bancos baratos = Bancos fcf_yield>=4 ps<=2
no baratas = aviso
que no sean caras = aviso
que no sean grandes = mcap<=10000000000
no pequeñas = mcap>=2000000000
no quiero bancos, aseguradoras o mineras = -Bancos -Minería -insurance
bancos o aseguradoras = insurance|Bancos
no quiero biotech ni bancos = -Bancos -Biotecnología
rentables y no endeudadas = de<=1.5 nm>=0
que nunca hayan pagado dividendo = div_yield<=0.01
que no estén perdiendo dinero = nm>=0
que el P/E no sea mayor a 20 = pe<=20
sin caer en mínimos = aviso
que no trabajen con bancos = aviso
que no me hagan perder dinero = aviso
bancos no = -Bancos`.trim().split("\n").map((x) => x.split(" = "));
for (const [q, want] of PHRASES) assert.equal(show(q), want.split(" ").sort().join(" "), q);
{ // lugares, plazos y metas que el historial no cubre
  assert.deepEqual(kinds("sin exposición a China", "place"), ["-China"]);
  assert.deepEqual(kinds("excepto China, Japón y Corea", "place"), ["-China", "-Japón", "-Corea del Sur"]);
  assert.deepEqual(kinds("rentables pero que no sean chinas", "place"), ["-China"]);
  assert.deepEqual(kinds("no solo China", "place"), []);
  { const p = parseIdea("que no dependan de China"); assert(!p.criteria.some((x) => x.kind === "place" && !x.neg) && p.notes.length, "ante la duda avisa, no filtra al revés"); }
  const doubt = parseIdea("no quiero empresas chinas que paguen dividendo"); assert(!doubt.criteria.some((x) => x.id === "div_yield") && doubt.notes.length === 1);
  const far = parseIdea("hacer 10x en 10 años"); assert(far.goal === 5 && far.horizon === 5 && far.notes.length === 2 && far.notes.every((x) => /10/.test(x)));
  assert.equal(parseIdea("triplicar en 3 años").notes.length, 0);
  assert.deepEqual(parseIdea("robótica sin tabaco").excluded, ["tabaco"], "lo negado que no conoce se marca para excluir, no para buscar");
  // un ratio negativo no es barato ni sano
  assert(!passes(-3, { id: "peg", op: "<=", a: 1 }) && passes(0.8, { id: "peg", op: "<=", a: 1 }) && passes(-3, { id: "nm", op: "<=", a: 1 }) && passes(-3, { id: "peg", op: "<=", a: -1 }));
  const D = { n: 4, cols: { peg: [-2, 0.5, 3, null], payout: [0, 90, -40, 30] }, dirs: { peg: -1, payout: 1 } };
  assert.deepEqual([...rankColumn(D, "peg")], [NaN, 1, 0, NaN]);
  assert.deepEqual([...rankColumn(D, "payout")], [1, 0, NaN, 0.5], "para Mayer, reinvertir es mejor que repartir");
}
console.log("OK ·", PHRASES.length, "frases reales, negaciones y avisos");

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
// donde el modelo no distingue, todas reciben la misma cifra; donde sí, se conserva
assert(!separates(study, "US", 5, 0) && !separates(study, "other", 5, 0) && !separates(study, "CN", 1, 0) && separates(study, "US", 5, 3) && separates(study, "US", 1, 0));
for (const mk of ["US", "CN", "IN", "other"]) for (const h of [1, 3, 5]) {
  const a = adjusted(study, mk, h, [0.9, 0.5, 0.3, 0.1, 0.02]), b = adjusted(study, mk, h, [0.02, 0.01, 0, 0.95, 0.9]);
  a.same.forEach((same, j) => { if (same) assert.equal(a.adj[j], b.adj[j]); });
  for (const { adj } of [a, b]) assert(adj[2] <= adj[1] + 0.005 && adj[1] <= adj[0] && adj[4] <= adj[3] && adj[0] + adj[3] <= 1 + 1e-9);
}
console.log("OK · calibración monótona y coherente en 4 mercados y 3 plazos");

// ---- constructor de escenarios
{ const start = { sales: 1e9, mcap: 2e9, nm: 10, pe: 20 };
  const same = build(start, { years: 5, g: 0, margin: 10, pe: 20, dilution: 0 }); assert(Math.abs(same.multiple - 1) < 1e-12);
  const s = { years: 5, g: 12, margin: 14, pe: 17, dilution: 2 }, r = build(start, s), p = r.parts;
  assert(Math.abs(p.sales * p.margin * p.multiple * p.shares - r.multiple) < 1e-12, "las partes multiplican al total");
  const g = neededGrowth(start, s, 3); assert(Math.abs(build(start, { ...s, g }).multiple - 3) < 1e-9, "el crecimiento requerido alcanza la meta"); }
console.log("OK · identidad del constructor de escenarios");

// ---- frases largas, ideas abstractas y años seguidos
{ const P = (q) => parseIdea(q), kinds = (r) => r.criteria.map((c) => c.kind + ":" + (c.id ?? c.label));
  const r = P("quiero que aparezcan tecnologicas que sean resistentes a la IA que generen caja (positivo) que tengan un crecimiento mayor al 20% anual en los años vigentes que se puedan rescatar");
  assert(r.criteria.some((c) => c.kind === "concept" && c.id === "ai_resist"), kinds(r).join()); assert(r.criteria.some((c) => c.id === "rev_min5" && c.op === ">=" && c.a === 20)); assert(r.criteria.some((c) => /^fcf/.test(c.id) && c.a === 0)); assert.deepEqual(r.unknown ?? [], []);
  assert(P("negocios con poder de precios").criteria.some((c) => c.kind === "concept" && c.id === "pricing"));
  assert(P("más baratas que su industria").criteria.some((c) => c.kind === "rel")); const o = P("las 10 más baratas de salud"); assert.equal(o.order?.n, 10); }
console.log("OK · frases largas, conceptos, comparación con rivales y orden");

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
  { const { conceptOf, metricIds } = await import("../src/search/run.js"), q = parseIdea("tecnologicas resistentes a la IA que generen caja (positivo) con crecimiento mayor al 20% anual en los años vigentes", D, meta); for (const id of metricIds(q)) D.cols[id] ??= read("public/data/m/" + id + ".json");
    const x = runIdea(D, meta, q, base, themes), c = q.criteria.find((c) => c.kind === "concept"); assert(x.hits.length >= 5 && x.hits.length < 200, "resultado útil: " + x.hits.length);
    for (const i of x.hits) { assert(D.cols.rev_min5[i] >= 20 && conceptOf(D, c.id, i).pass >= c.need); } for (const [i, k] of x.near) assert(k < q.criteria.length && !x.hits.includes(i)); console.log("OK · consulta de referencia:", x.hits.length, "empresas,", x.near.length, "a una condición"); }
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
