// Guarda una foto inmutable de lo que recomienda el modelo HOY: top 20 y portafolio de 5 (Kelly) por teoría,
// con precio de entrada, benchmarks y tipos de cambio. Salida: data/predictions/YYYY-MM-DD.json (fecha UTC).
// Contrato: docs/TRACK_CONTRACT.md §1. No sobrescribe un snapshot existente salvo con --force.
// Opcional: --dir <carpeta> o PREDICTIONS_DIR para escribir en otro directorio.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { loadData } from "./load-node.mjs";
import { runModel, passesFilters, DEFAULT_FILTERS, detail } from "../src/engine.js";
import { strategies as PRESETS } from "../src/adaptive.js";
import { buildWeights } from "../src/model.js";
import { calDist, rankPercentiles } from "../src/calcore.js";
import { readFileSync } from "node:fs";
import { BENCHMARKS, fetchCloses, fetchFx, rnd, sig, predictionsDir } from "./tv-prices.mjs";

const root = new URL("../", import.meta.url);
import {freeze} from "./ml/freeze.mjs";
await freeze();
const H = 5, TOP = 20, NPORT = 5;
const now = new Date();
const date = now.toISOString().slice(0, 10);
const dir = predictionsDir(root);
const file = new URL(`${date}.json`, dir);
if (existsSync(file) && !process.argv.includes("--force")) {
  console.log(`Ya existe el snapshot ${date}; no se sobrescribe (usa --force).`);
  process.exit(0);
}

let commit = "local";
try { commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "local"; } catch {}

const { D, meta, core } = loadData();
// Calibración (si existe): se guarda junto a cada predicción para poder evaluarla después contra lo realizado
const calUrl = new URL("public/calibration.json", root);
const CT = existsSync(calUrl) ? JSON.parse(readFileSync(calUrl)) : null;

// Universo: cuántas pasan los filtros default y su CAGR mediana (con la teoría default)
const theories = {};
let universe = null;
for (const [id, P] of Object.entries(PRESETS)) {
  if (id === "custom") continue;
  const R = runModel(D, { preset:id, weights: P.weights, params: P.params, horizon: H });
  const ranked = [];
  let passing = 0;
  for (let i = 0; i < D.n; i++) {
    if (!passesFilters(D, i, DEFAULT_FILTERS)) continue;
    passing++;
    if (!R.flagged[i] && Number.isFinite(R.cagr[i])) ranked.push(i);
  }
  ranked.sort((a,b)=>id==="adaptive" ? R.score[b]-R.score[a] : R.elog[b]-R.elog[a]);
  if (id === "adn") {
    const c = ranked.map((i) => R.cagr[i]).sort((a, b) => a - b);
    const med = c.length ? (c.length % 2 ? c[(c.length - 1) / 2] : (c[c.length / 2 - 1] + c[c.length / 2]) / 2) : null;
    universe = { n: D.n, passing, medianCagr: rnd(med) };
  }
  const topIdx = ranked.slice(0, TOP);
  const pct = CT ? rankPercentiles(D, R, passesFilters, DEFAULT_FILTERS) : null;
  const calOf = (i) => { if (!CT?.tables[id] || Number.isNaN(pct[i])) return {}; const c = calDist(CT, id, H, pct[i]); return c ? { calPct: rnd(pct[i]), calMedCagr: rnd(c.cagrMed), calP2x: rnd(c.p2x), calPLoss: rnd(c.pLoss) } : {}; };
  const toRow = (i, k) => ({
    rank: k + 1, sym: D.sym[i], ticker: D.ticker[i], name: D.name[i], country: meta.countries[D.country[i]],
    industry: meta.industries[D.industry[i]], currency: core.cur[i] || null, price: D.cols.price?.[i] ?? null,
    mcap: D.cols.mcap[i] != null ? Math.round(D.cols.mcap[i]) : null,
    cagr: rnd(R.cagr[i]), E: rnd(R.E[i]), bull: rnd(R.bull[i]), base: rnd(R.base[i]), bear: rnd(R.bear[i]),
    score: rnd(R.score[i]), conf: rnd(R.conf[i]), kelly: rnd(R.kelly[i]), ...calOf(i),
  });
  const top=topIdx.map(toRow);
  // Portafolio: top 5 evaluadas con trayectorias, pesos Kelly de portafolio con tope 40%
  const perIndustry=new Map();
  const selected=ranked.filter(i=>{
    const n=perIndustry.get(D.industry[i])||0;
    if(n>=2) return false;
    perIndustry.set(D.industry[i],n+1);
    return true;
  }).slice(0,NPORT);
  const extras=selected.filter(i=>!topIdx.includes(i)).map(i=>toRow(i,ranked.indexOf(i)));
  const picks = selected.map((i) => ({ i, ind: D.industry[i], sec: D.sector[i], ...detail(D,i,{...P,horizon:H},R), score: R.score[i] }));
  const w = buildWeights(picks, "kelly", 0.4, {cash:1.03**H});
  const portfolio = picks.map((p, j) => ({ sym: D.sym[p.i], weight: rnd(w[j]) }));
  // El efectivo queda separado de la primera posición.
  const s = portfolio.reduce((a, p) => a + p.weight, 0);
  theories[id] = { name: P.name, top, extras, portfolio, cash:rnd(Math.max(0,1-s)) };
  console.log(`${id}: ${ranked.length} con CAGR, top ${top.length}, portafolio ${portfolio.map((p) => p.sym).join(", ")}`);
}

// Precio de entrada = último cierre de TradingView al momento del snapshot (si falla, el del universo descargado)
const syms = [...new Set(Object.values(theories).flatMap((t) => [...t.top,...t.extras].map((r) => r.sym)))];
let live = {};
try {
  live = await fetchCloses([...syms, ...BENCHMARKS.map((b) => b.sym)]);
} catch (e) {
  console.warn(`⚠ No se pudieron obtener cierres actuales (${e.message}); se usan los precios del universo.`);
}
for (const t of Object.values(theories))
  for (const r of [...t.top,...t.extras]) {
    const l = live[r.sym];
    if (l) { r.price = l.close; if (l.currency) r.currency = l.currency; }
  }

const benchmarks = {};
for (const b of BENCHMARKS) {
  const l = live[b.sym];
  benchmarks[b.sym] = { label: b.label, close: l ? l.close : null, currency: l?.currency || "USD" };
}

const curs = [...new Set(["USD", ...Object.values(theories).flatMap((t) => [...t.top,...t.extras].map((r) => r.currency)), ...Object.values(benchmarks).map((b) => b.currency)])].filter(Boolean);
let fx = { USD: 1 };
try {
  const r = await fetchFx(curs);
  fx = Object.fromEntries(Object.entries(r.fx).map(([k, v]) => [k, sig(v)]));
  if (r.missing.length) console.warn(`⚠ Sin tipo de cambio para: ${r.missing.join(", ")}`);
} catch (e) {
  console.warn(`⚠ No se pudieron obtener tipos de cambio (${e.message}).`);
}

const snap = {
  version: 1, date, createdAt: now.toISOString().replace(/\.\d{3}Z$/, "Z"), dataFetchedAt: meta.fetchedAt, commit,
  horizon: H, filters: { ...DEFAULT_FILTERS }, universe, benchmarks, fx, theories,
};
mkdirSync(dir, { recursive: true });
writeFileSync(file, JSON.stringify(snap, null, 1));
console.log(`OK snapshot ${date}: ${Object.keys(theories).length} teorías, ${syms.length} símbolos, ${Object.keys(fx).length} monedas`);
