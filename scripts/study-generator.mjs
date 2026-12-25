// ¿Sirve el generador de tesis? Compara sus propuestas con tesis al azar del mismo espacio, SOLO en los años de examen.
//   node scripts/study-generator.mjs   → public/generator-study.json (la app muestra este resultado, favorable o no)
import { readFileSync, writeFileSync } from "node:fs";
import { generateTheses, GENES, splitYears } from "../src/search/generate.js";
import { historyMask, evaluate } from "../src/search/history.js";
import { loadData } from "./load-node.mjs";
import { passesFilters, DEFAULT_FILTERS } from "../src/engine.js";
const H = JSON.parse(readFileSync(new URL("../public/search-history.json", import.meta.url)));
const { D } = loadData();
D.cols.net_cash_pct ??= D.cols.net_cash.map((x, i) => (x == null || !(D.cols.mcap[i] > 0) ? null : (100 * x) / D.cols.mcap[i]));
const pool = []; for (let i = 0; i < D.n; i++) if (passesFilters(D, i, DEFAULT_FILTERS)) pool.push(i);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
let state = 7; const rnd = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
const out = [], SEEDS = 12;
for (const h of [1, 3, 5]) for (const target of h === 1 ? [2] : [2, 3]) {
  const { train, test } = splitYears(H, h), exam = new Set(test), gen = [], seen = new Set();
  for (let s = 1; s <= SEEDS; s++) for (const t of generateTheses(H, D, pool, [], { h, target, seed: s, maxLive: 2500 }).theses) if (t.exam.n >= 40 && !seen.has(t.id)) { seen.add(t.id); gen.push(t); }
  const rand = [];
  while (rand.length < 300) {
    const k = 2 + Math.floor(rnd() * 3), fam = new Set(), g = [];
    while (g.length < k) { const x = GENES[Math.floor(rnd() * GENES.length)]; if (!fam.has(x.family)) { fam.add(x.family); g.push(x); } }
    const e = evaluate(H, historyMask(H, g.map((x) => x.cond)), h, target, (y) => exam.has(y));
    if (e.n >= 40) rand.push({ exam: e });
  }
  const edge = (a) => a.map((t) => 100 * (t.exam.hit - t.exam.base)), loss = (a) => a.map((t) => 100 * (t.exam.loss - t.exam.baseLoss));
  const r = { h, target, train: [train[0], train.at(-1)], test: [test[0], test.at(-1)], generated: gen.length, learnEdge: med(gen.map((t) => 100 * (t.learn.hit - t.learn.base))), examEdge: med(edge(gen)), examLoss: med(loss(gen)),
    positive: mean(edge(gen).map((x) => +(x > 0))), randomEdge: med(edge(rand)), randomLoss: med(loss(rand)), randomPositive: mean(edge(rand).map((x) => +(x > 0))), base: gen.length ? mean(gen.map((t) => t.exam.base)) : null };
  out.push(r);
  console.log(`${h}a ${target}×  aprende ${train.join(",")} examina ${test.join(",")}\n   ${gen.length} tesis distintas · ventaja al aprender ${r.learnEdge.toFixed(1)} pp → en examen ${r.examEdge.toFixed(1)} pp (al azar ${r.randomEdge.toFixed(1)}) · positivas ${(100 * r.positive).toFixed(0)}% (azar ${(100 * r.randomPositive).toFixed(0)}%) · pérdidas ${r.examLoss.toFixed(1)} pp (azar ${r.randomLoss.toFixed(1)})`);
}
writeFileSync(new URL("../public/generator-study.json", import.meta.url), JSON.stringify({ version: 1, seeds: SEEDS, rows: out }, (k, v) => (typeof v === "number" ? +v.toFixed(3) : v)));
