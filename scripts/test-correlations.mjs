// node scripts/test-correlations.mjs
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { buildWeights, portfolioDistribution, simulateScenarios } from "../src/model.js";
import {
  monthLabel, monthlyReturns, monthlySeries, correlation, correlationMatrix,
  simulationMatrix, simulatedRisk, latentCorrelation, commonShock, SIMULATIONS
} from "../src/correlations.js";

const file = name => new URL("../" + name, import.meta.url);
const read = name => JSON.parse(readFileSync(file(name)));
const near = (a, b, tolerance = 1e-10) => assert.ok(Math.abs(a - b) < tolerance, a + " ≠ " + b);
const sum = list => list.reduce((a, b) => a + b, 0);

// Referencia independiente por sumas de desviaciones respecto de las dos medias.
function pearson(x, y) {
  const cx = x.map(a => a - sum(x) / x.length);
  const cy = y.map(a => a - sum(y) / y.length);
  return sum(cx.map((a, i) => a * cy[i])) / Math.sqrt(sum(cx.map(a => a * a)) * sum(cy.map(b => b * b)));
}
const x = Array.from({ length: 30 }, (_, k) => k / 30);
const y = x.map(k => 1 - k);
const none = Array(30).fill(null);
const constant = Array(30).fill(2);
const { matrix, pairs } = correlationMatrix([x, y, none, constant]);
assert.equal(pairs.length, 1);
near(matrix[0][1].r, -1);
assert.equal(matrix[0][1], matrix[1][0]);
assert.equal(matrix[2][2].r, null);
assert.equal(matrix[3][3].r, null);
assert.equal(correlation(x.slice(0, 23), y.slice(0, 23)).r, null);
assert.equal(correlation(x.slice(0, 24), y.slice(0, 24)).n, 24);
assert.equal(correlation(x.map((v, k) => k < 2 ? null : v), y.map((v, k) => k > 25 ? null : v)).n, 24);
assert.equal(correlation(x, y.slice(1)).r, null);
const t = [0, 1, 3, 4, 5, 5, 6, 7].map(m => Date.UTC(2026, m, 1) / 1000);
assert.deepEqual(monthlyReturns({ t, a: [100, 110, 120, 90, 120, 120, 100, 500] }, 2026 * 12 + 6, 6),
  [100000, null, null, -250000, null, null]);

const data = read("public/returns-monthly.json");
const rows = Object.values(data.rows);
let enough = 0;
for (const [isin, returns] of rows) {
  assert.ok(isin && returns.length === 60 && returns.every(v => v == null || Number.isSafeInteger(v)));
  if (returns.filter(Number.isFinite).length >= 24) enough++;
}
const series = (symbol, n) => monthlySeries(data, symbol, data.rows[symbol][0], n);
assert.equal(monthlySeries(data, "NASDAQ:AAPL", "OTRA_CLASE", 60), null);
assert.equal(monthlySeries(data, "OTC:AAPL", "US0378331005", 60), null);
console.log("Series", rows.length, "con 24 meses o más", enough, "último mes", monthLabel(data.end));
for (const months of [36, 60]) {
  const cell = correlation(series("NASDAQ:AAPL", months), series("NASDAQ:MSFT", months));
  assert.equal(cell.n, months);
  if (existsSync(file("data/backtest/prices/AAPL.json"))) {
    // Comparar contra los cierres originales, sin redondear, alineados por ISO año-mes.
    const direct = ticker => {
      const { t, a } = read("data/backtest/prices/" + ticker + ".json");
      const map = Object.fromEntries(t.map((v, k) => [new Date(v * 1000).toISOString().slice(0, 7), a[k]]));
      const prices = Array.from({ length: months + 1 }, (_, i) =>
        map[new Date(Date.UTC(2000, data.end - 2000 * 12 - months + i, 1)).toISOString().slice(0, 7)]);
      return prices.slice(1).map((v, i) => v / prices[i] - 1);
    };
    near(cell.r, pearson(direct("AAPL"), direct("MSFT")), .00001);
  }
  console.log("AAPL / MSFT", cell.n, "meses · Pearson", cell.r.toFixed(6));
}

const picks = [{ sec: 1, ind: 2 }, { sec: 1, ind: 2 }, { sec: 1, ind: 3 }, { sec: 2, ind: 2 }]
  .map((p, i) => ({ ...p, score: i ? .01 : .99, cagr: i ? .01 : 3, outcomes: [[.1, .1], [.25, .6], [.4, 1.5], [.25, i + 4]] }));
assert.deepEqual(picks.slice(1).map(b => latentCorrelation(picks[0], b)), [.6, .3, .15]);
for (const weighting of ["equal", "conviction", "return", "kelly", "halfkelly", "invested"]) {
  for (const n of [1, 2, 4]) {
    const active = picks.slice(0, n);
    const weights = buildWeights(active, weighting, .4, { cash: 1.03 ** 5 });
    assert.ok(weights.every(w => Number.isFinite(w) && w >= 0 && w <= .4));
    assert.ok(sum(weights) <= Math.min(n * .4, 1) + 1e-10);
    if (!["kelly", "halfkelly"].includes(weighting)) near(sum(weights), Math.min(n * .4, 1));
  }
}
const sim = simulationMatrix(picks);
const ref = Array.from(simulateScenarios(picks, SIMULATIONS, 999));
near(sim.matrix[0][1].r, pearson(ref.filter((_, k) => k % 4 === 0), ref.filter((_, k) => k % 4 === 1)));
const w = [.2, .1, .25, .3];
const dist = portfolioDistribution(picks, w, 6000, undefined, 1.03 ** 5);
const risk = simulatedRisk(sim.columns, w, dist.cash * 1.03 ** 5);
assert.equal(sum(risk.counts), 6000);
assert.equal(sum(risk.counts.slice(0, 2)) / 6000, dist.pLoss);
assert.equal(sum(risk.counts.slice(3)) / 6000, dist.p2x);
assert.equal(sum(risk.counts.slice(4)) / 6000, dist.p5x);
assert.equal(risk.counts[5] / 6000, dist.p10x);
assert.ok(risk.low <= dist.p10 && dist.p90 <= risk.high && risk.worstMean <= dist.p10);
const first = Float64Array.from({ length: SIMULATIONS }, (_, i) => i % 2 ? .25 : 2.75);
const second = Float64Array.from(first, v => 3 - v);
const paired = [first, second];
const together = commonShock(paired, [.5, .5], 0);
assert.equal(together.pLoss, .5);
assert.equal(together.p2x, .5);
assert.equal(simulatedRisk(paired, [.5, .5], 0).pLoss, 0);
assert.equal(simulatedRisk(paired, [.5, .5], 0).p2x, 0);
assert.equal(commonShock(paired, [0, .5], .5), null);
console.log("OK · límites, efectivo, histogramas y correlaciones de Monte Carlo");
