// Pruebas de la ficha a fondo, el Big Bang y las piezas del buscador: cuentas que cuadran, veredictos con motivo y figuras completas.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { splitShares, buildStatements, STATEMENTS, growthOf, shareOf, presets, project, precedent, KNOBS } from "../src/statements.js";
import { prosAndCons, improvements, moatSources, moatNumbers, analysts, watchList, MOAT_STATES } from "../src/verdict.js";
import { SHAPES, shape } from "../src/cover/bang.js";
import { PARTS } from "../src/search/parts.js";
import { parseIdea } from "../src/search/parse.js";
import { cleanInvestor, MAX_ANSWERS } from "../src/investor/store.js";
import { lean } from "../src/touch.js";
import { callOf } from "../src/format.js";
let n = 0; const test = (name, fn) => { fn(); n++; console.log("✓", name); }, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

// una empresa inventada con cuentas exactas: 100, 110, 121… de ventas, 40 % de margen bruto y 10 % neto
const G = [161.051, 146.41, 133.1, 121, 110, 100].map((x) => x * 1e6), part = (k) => G.map((x) => x * k);
const us = [2025, { rev: G, cogs: part(0.6), oi: part(0.2), ni: part(0.1), cfo: part(0.18), cx: part(0.05), as: part(2), ca: part(0.8), cl: part(0.4), li: part(0.9), eq: part(1.1), div: part(0.03), bb: part(0.02), sh: G.map(() => 1e7) }];
const vals = { revenue: 170e6, gp: 68e6, om: 20, ni: 17e6, fcf: 22e6, cfo: 31e6, capex: -9e6, assets: 340e6, liab: 150e6, equity: 190e6, cash: 60e6, debt: 20e6, shares: 1e7, pe: 20, nm: 10, gm: 40, roic: 22, roe: 9, fcf_m: 13, rev_g: 10, rev_fwd_g: 12, rev_fwd: 190e6, eps_fwd: 2, sga_rev: 12, capex_rev: 5, price: 34, pt_low: 30, pt_avg: 40, pt_high: 50, reco: 1.4, next_earn: 4e9 };
const v = (id) => vals[id] ?? NaN, typical = { gm: 30, om: 24, roic: 9, fcf_m: 8, sga_rev: 9, pe: 18, rev_g: 5, roe: 8, nm: 7, capex_rev: 5 }, med = (id) => typical[id] ?? NaN, S = buildStatements({ v, us });

test("los cuatro estados cuadran ejercicio a ejercicio", () => {
  assert.deepEqual(S.years, [2020, 2021, 2022, 2023, 2024, 2025]); assert.deepEqual(STATEMENTS.map((s) => s.id), ["pl", "bs", "cf", "eq"]);
  S.cols.forEach((c, k) => {
    near(c.rev - c.cogs, c.gp); near(c.gp - (c.rd || 0) - c.opx, c.oi); near(c.oi - c.below, c.ni); near(c.li + c.eq, c.as); near(c.ca + c.nca, c.as); near(c.cl + c.ncl, c.li);
    near(c.ni + c.adj, c.cfo); near(c.cfo - c.cx, c.fcf); near(c.fcf - c.div - c.bb, c.kept); if (k) near(c.eq0 + c.ni - c.div - c.bb + c.eqo, c.eq);
  });
  for (const s of STATEMENTS) assert.ok(S.lines(s.id).length >= 3, "vacío: " + s.id);
});
test("un dato que falta se queda vacío: no se rellena con cero ni se adivina", () => {
  const T = buildStatements({ v: () => NaN, us: [2025, { rev: [100, 90], ni: [10, null] }] }); assert.deepEqual(T.at("ni"), [null, 10]); assert.equal(T.cols[1].cogs, null); assert.equal(T.cols[1].fcf, null); assert.equal(T.quarters, null); assert.ok(!T.lines("cf").some(([id]) => id === "cfo"));
  assert.deepEqual(buildStatements({ v: () => NaN }).years, []);
});
test("la historia corta se pasa a dólares con un solo cambio", () => { const T = buildStatements({ v: (id) => (id === "revenue_fy" ? 200 : NaN), raw: [2025, [1000, 500], [100, 50], [], [], []] }); assert.deepEqual(T.at("rev"), [100, 200]); assert.deepEqual(T.at("ni"), [10, 20]); });
test("una división de acciones no rompe la serie por acción", () => { assert.equal(splitShares({ sh: 2.51e9, ni: 4.33e9, eps: 0.1725 }), 2.51e10); assert.equal(splitShares({ sh: 1e9, ni: 1e9, eps: 10 }), 1e8); assert.equal(splitShares({ sh: 1e9, ni: 1e9, eps: 0.95 }), 1e9); assert.equal(splitShares({ sh: 1e9, ni: 5, eps: 0 }), 1e9); });
test("enfriarse nunca supone pagar más caro ni crecer más que hoy", () => { for (const [own, ind] of [[15, 34], [60, 20], [NaN, 18]]) { const w = (id) => (id === "pe" ? own : id === "rev_g" ? 93 : v(id)), x = presets(S, w, { indNM: 7, indPE: ind }), cool = x.find((q) => q.id === "cool").s; assert.ok(cool.pe <= ind && !(cool.pe > own)); assert.ok(cool.g1 <= 40); } });
test("el crecimiento solo compara años seguidos", () => { near(growthOf(S)[0].g, 10); const T = buildStatements({ v: () => NaN, us: [2025, { rev: [200, null, 100] }] }); assert.deepEqual(growthOf(T), []); near(shareOf(S, "ni")[0].x, 10); });
test("los supuestos respetan sus límites y la proyección sigue la regla escrita", () => {
  const sets = presets(S, v, { indNM: 7, indPE: 16 }); assert.deepEqual(sets.map((x) => x.id), ["past", "street", "cool"]);
  for (const x of sets) for (const [id, , a, b] of KNOBS) assert.ok(x.s[id] >= a && x.s[id] <= b, x.id + " " + id);
  const flat = project(S, { g1: 0, g5: 0, nm: 10, fm: (100 * 22) / 170, pay: 50, pe: 10 }, 340e6); assert.equal(flat.rows.length, 5); near(flat.rows[4].rev, 170e6); near(flat.rows[4].ni, 17e6); near(flat.times, 0.5); near(flat.rows[4].csti, 60e6 + 5 * 11e6); near(flat.rows[4].eq, 190e6 + 5 * (17e6 - 11e6));
  const loss = project(S, { g1: 0, g5: 0, nm: -5, fm: 0, pay: 0, pe: 10 }, 340e6); assert.equal(loss.times, null, "con pérdidas no se inventa un precio"); assert.deepEqual(precedent(S, "nm", 10.5), { hit: 0, of: 6 });
});
test("cada punto a favor o en contra trae su motivo, y no se contradicen", () => {
  const x = { S, v, med, bank: false, desc: "" }, { pros, cons } = prosAndCons(x); assert.ok(pros.length >= 3); for (const p of [...pros, ...cons]) assert.ok(p.title && p.why && p.k > 0); const ids = [...pros, ...cons].map((p) => p.id); assert.equal(new Set(ids).size, ids.length); assert.ok(pros.some((p) => p.id === "roic"));
  assert.ok(!/NaN|undefined|null/.test(JSON.stringify([pros, cons]).replace(/:null/g, "")));
  const gap = improvements(x); assert.ok(gap.length && gap.every((g, k) => g.usd > 0 && (!k || gap[k - 1].usd >= g.usd))); near(gap.find((g) => g.id === "om" && g.m === 24).usd, 0.04 * 170e6);
  const none = prosAndCons({ S: buildStatements({ v: () => NaN }), v: () => NaN, med: () => NaN, bank: false }); assert.equal(none.pros.length + none.cons.length, 0, "sin datos no hay veredicto");
});
test("el moat separa lo que dice el texto de lo que muestran las cifras", () => {
  const said = moatSources({ S, v, med, desc: "It offers a subscription software platform and online marketplaces.", bank: false }), mute = moatSources({ S, v, med, desc: "", bank: false }); assert.equal(said.length, 5); assert.ok(said.find((m) => m.id === "switch").words.length); assert.ok(mute.every((m) => !m.words.length && ["numbers", "none"].includes(m.state)));
  for (const m of [...said, ...mute]) assert.ok(MOAT_STATES[m.state] && m.ask); const nums = moatNumbers({ S, v, med, bank: false }); assert.ok(nums.length >= 5 && nums.find((x) => x.name === "Su capital rinde más").pass && !nums.find((x) => x.name === "Opera mejor").pass);
});
test("el objetivo de los analistas solo se compara en la misma moneda", () => {
  const D = { cur: ["USD", "THB"] }, a = analysts({ D, i: 0, v }), b = analysts({ D, i: 1, v }); near(a.target.up, 100 * (40 / 34 - 1)); assert.equal(a.label, "Compra clara"); assert.equal(b.target, null); assert.equal(b.targetUsd.avg, 40); assert.equal(a.votes, null);
  const x = { S, v, med, bank: false, desc: "" }, w = watchList({ ...prosAndCons(x), better: improvements(x), moat: moatSources(x), an: a }); assert.ok(w.length >= 2 && w.every((q) => q.length === 2 && q[1].length > 5));
});
test("las figuras del Big Bang usan todas las partículas, siempre en el mismo sitio", () => { for (const name of Object.keys(SHAPES)) { const a = shape(name, 1200); assert.equal(a.length, 3600); assert.ok(a.every((x) => Number.isFinite(x) && Math.abs(x) < 6), name); assert.deepEqual(a, shape(name, 1200)); } });
test("cada pieza del buscador se entiende sola y todas juntas", () => {
  const D = existsSync("public/data/meta.json") ? JSON.parse(readFileSync("public/data/meta.json")) : undefined, all = PARTS.flatMap(([, l]) => l); assert.ok(all.length >= 20);
  for (const x of all) { const p = parseIdea(x, undefined, D); assert.ok(p.criteria.length >= 1, "no se entiende: " + x); assert.ok(!p.unknown?.length, `«${x}» deja sin entender: ${p.unknown}`); }
  const mix = parseIdea("Tecnológicas, que crezcan más de 20% al año, sin deuda, en Japón", undefined, D); assert.ok(mix.criteria.length >= 4 && !mix.unknown?.length);
});
test("las respuestas guardadas se limpian y tienen tope", () => {
  const c = cleanInvestor({ answers: { "NASDAQ:NVDA": { "¿Vuelve a crecer?": "Sí", raro: 5 }, "<b>": { a: "b" }, x: "no" } }); assert.deepEqual(c.answers, { "NASDAQ:NVDA": { "¿Vuelve a crecer?": "Sí" } });
  const many = cleanInvestor({ answers: Object.fromEntries(Array.from({ length: 900 }, (_, k) => ["S" + k, { q: "a" }])) }); assert.ok(Object.values(many.answers).reduce((s, q) => s + Object.keys(q).length, 0) <= MAX_ANSWERS); assert.deepEqual(cleanInvestor({ answers: [] }).answers, {});
});
test("las tarjetas grandes no se inclinan y las pequeñas lo hacen poco", () => { const big = lean(0, 0, 1100, 600), small = lean(0, 0, 200, 120), mid = lean(100, 60, 200, 120); assert.equal(Math.abs(big.rx) + Math.abs(big.ry), 0); assert.ok(Math.abs(small.rx) > 1 && Math.abs(small.rx) < 4); near(mid.rx, 0); near(mid.fx, 50); });
test("un código numérico se muestra con el nombre de la empresa", () => { const D = { ticker: ["267250", "NVDA", "6213"], name: ["HD HYUNDAI CO.,LTD.", "NVIDIA", "L & K Engineering"] }; assert.equal(callOf(D, 0), "HD HYUNDAI"); assert.equal(callOf(D, 1), "NVDA"); assert.equal(callOf(D, 2), "L & K"); });
if (existsSync("public/data/st/0.json")) test("los archivos publicados de estados tienen la forma que espera la ficha", () => {
  const b = JSON.parse(readFileSync("public/data/st/0.json")); assert.equal(b.length, 100); let k = 0; for (const e of b) if (e) { assert.equal(e.length, 2); const T = buildStatements({ v: () => NaN, us: e[0], st: e[1] }); if (e[0]) { k++; assert.ok(T.years.length && T.years.length <= 12); assert.ok(T.cols.every((c) => Object.values(c).every((x) => x == null || Number.isFinite(x)))); } } assert.ok(k > 20);
});
console.log(`OK ficha a fondo: ${n} pruebas`);
