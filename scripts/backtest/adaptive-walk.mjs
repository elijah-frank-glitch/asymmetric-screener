// Evaluación temporal de la selección de títulos. No escribe en los archivos
// de las estrategias históricas ni ajusta el algoritmo a sus resultados.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { METRICS } from "../metrics.mjs";
import { DEFAULT_FILTERS, passesFilters, runModel } from "../../src/engine.js";
import { adaptivePreset } from "../../src/adaptive.js";
import { fitEvidence } from "../../src/learning.js";

const root = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const panel = JSON.parse(gunzipSync(read("data/backtest/panel.json.gz")));
const source = JSON.parse(read("src/expert-evidence.json"));
assert.equal(source.builtAt, panel.builtAt, "Actualiza expert-evidence.json con el panel que se va a evaluar");
assert(!panel.synthetic, "No se admite evidencia sintética");
const inputs = ["src/adaptive.js", "src/engine.js", "src/learning.js", "src/model.js", "src/expert-evidence.json", "scripts/metrics.mjs", "scripts/backtest/adaptive-walk.mjs"];
const hash = createHash("sha256");
for (const path of inputs) hash.update(read(path).toString().replaceAll("\r\n", "\n"));
const modelHash = hash.digest("hex");
const directions = Object.fromEntries(METRICS.map((m) => [m.id, m.better || 1]));
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const ok = Number.isFinite;
const n = panel.companies.length;
const zeros = new Uint8Array(n);
const uniform = fitEvidence([]);

// Misma base de percentiles que fit-experts.mjs. El panel no conserva la
// industria histórica ni el tipo de título. No se importa la clasificación de hoy.
function snapshot(date) {
  const cols = panel.snapshots[date].cols;
  return {
    n, cols, dirs: directions, common: new Uint8Array(n).fill(1),
    industry: zeros, industries: ["Sin clasificación histórica"], indNM: [7],
    country: zeros, countries: ["United States"], sector: zeros, sectors: ["Sin sector"],
  };
}

function rank(D, h, training) {
  const r = runModel(D, { ...adaptivePreset, preset: "adaptive", horizon: h, training });
  const ids = [];
  let passing = 0;
  for (let i = 0; i < n; i++) {
    if (!passesFilters(D, i, DEFAULT_FILTERS)) continue;
    passing++;
    if (!r.flagged[i] && ok(r.score[i]) && ok(r.E[i]) && ok(r.cagr[i])) ids.push(i);
  }
  ids.sort((a, b) => r.score[b] - r.score[a] || a - b);
  return { ids, passing, r };
}

function evaluate(date, h, ranking, control, trainingDates) {
  // Los precios posteriores se consultan después de fijar ambas selecciones.
  const returns = panel.fwd[date][h];
  const missing = new Set(panel.delisted?.[date]?.[h] || []);
  const fwd = (i) => !missing.has(i) && ok(returns[i]) && returns[i] >= -1 ? returns[i] : null;
  const ids = ranking.ids.slice(0, 20);
  const neutral = control.ids.slice(0, 20);
  assert(ids.length === 20 && neutral.length === 20);
  const picks = ids.map((i) => ({
    ticker: panel.companies[i].ticker, cik: panel.companies[i].cik,
    score: ranking.r.score[i], forecast: ranking.r.E[i], ret: fwd(i),
  }));
  const basket = (a) => a.every(ok) ? mean(a) : null;
  const complete = picks.filter((p) => ok(p.ret));
  return {
    date, trainingDates, passing: ranking.passing, eligible: ranking.ids.length,
    picks, observed: complete.length, doubled: complete.filter((p) => p.ret >= 1).length,
    losses: complete.filter((p) => p.ret < 0).length,
    top20: basket(picks.map((p) => p.ret)), forecast: mean(picks.map((p) => p.forecast)),
    neutral: basket(neutral.map(fwd)), overlap: neutral.filter((i) => ids.includes(i)).length,
    neutralTickers: neutral.map((i) => panel.companies[i].ticker),
    spy: panel.spy[date][h],
  };
}

const result = { panelBuiltAt: panel.builtAt, modelHash, filters: DEFAULT_FILTERS, byHorizon: {} };
for (const h of panel.horizons) {
  const rows = result.byHorizon[h] = [];
  for (const date of panel.dates) {
    if (panel.partial?.[date]?.[h] !== false) continue;
    const train = source.byHorizon[h].filter((x) => {
      const end = new Date(x.date);
      end.setUTCFullYear(end.getUTCFullYear() + h);
      return end.toISOString().slice(0, 10) < date && panel.partial[x.date]?.[h] === false;
    });
    if (!train.length) continue;
    const D = snapshot(date);
    const ranking = rank(D, h, fitEvidence(train));
    const neutral = rank(D, h, uniform);
    const row = evaluate(date, h, ranking, neutral, train.map((x) => x.date));
    rows.push(row);
    console.log(h, date, "entrenamiento", train.length, "aptas", row.eligible, "≥2×", row.doubled + "/" + row.observed,
      "retornos", [row.top20, row.neutral, row.spy].map((x) => ok(x) ? x.toFixed(3) : "—").join(" / "));
  }
}
const compact = (_, v) => typeof v === "number" ? Number(v.toFixed(6)) : v;
const file = "public/adaptive-backtest.json";
const data = JSON.stringify(result, compact) + "\n";
if (process.argv.includes("--check")) {
  if (read(file).toString().replaceAll("\r\n", "\n") !== data) {
    throw new Error("Prueba adaptativa desactualizada. Ejecuta node scripts/backtest/adaptive-walk.mjs");
  }
  console.log("Reproducción exacta de la prueba adaptativa");
} else writeFileSync(new URL(file, root), data);
