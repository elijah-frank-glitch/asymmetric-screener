// Verificación sin red ni escritura en los archivos históricos.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cohortEvidence, exact95, weightedCagr, adaptiveSummary } from "../src/evidence.js";
import { evaluateSnapshot, maturity, portfolioReturn, trackSummary, usdReturn } from "../src/trackEvidence.js";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url));
const near = (x, y, tol = 1e-8) => assert(Number.isFinite(x) && Math.abs(x - y) <= tol, x + " ≠ " + y);
const mean = (lst) => lst.reduce((s, x) => s + x, 0) / lst.length;
const cagr = (v,h) => v.reduce((m, r) => m * (1 + r), 1) ** (1 / (v.length * h)) - 1;
const B = JSON.parse(read("public/backtest.json"));
const A = JSON.parse(read("public/adaptive-backtest.json"));
const P = JSON.parse(gunzipSync(read("data/backtest/panel.json.gz")));
const source = JSON.parse(read("src/expert-evidence.json"));
const S = JSON.parse(read("data/predictions/2026-11-23.json"));

// Casos límite con fórmulas cerradas y un caso no simétrico.
assert.equal(exact95(0, 0), null);
near(exact95(0, 3)[1], 1 - 0.025 ** (1/3));
near(exact95(3, 3)[0], 0.025 ** (1/3));
near(exact95(1, 2)[0], 1 - Math.sqrt(0.975));
near(exact95(2, 10)[1], 0.5560954623);
near(weightedCagr([{ weight: .5, expCagr: 0 }, { weight: .5, expCagr: 1 }], 2), Math.sqrt(2.5) - 1);
assert.equal(weightedCagr([{ weight: .5, expCagr: null }], 5), null);
const dummy = { partial: false, date:"2011-04-30", nRanked:20, missingTop20:0, top20:1, spy:0, picks:[] };
assert.equal(cohortEvidence([{...dummy, partial:true}],5),null);
assert.equal(cohortEvidence([{...dummy, missingTop20:1}],5),null);
assert.equal(cohortEvidence([{...dummy, spy:null}],5),null);
assert.equal(cohortEvidence([dummy, dummy],5),null);
assert.equal(cohortEvidence([dummy], 5).hits,1);
assert.equal(cohortEvidence([dummy, {...dummy, date:"2016-04-30"}],5).groups.length,1);

let checks = 0;
for (const {id} of B.theories) for (const h of B.horizons) {
  const rows = B.byDate[id][h].filter(r => r.partial === false);
  const summary = B.summary[id][h];
  assert.equal(rows.length, summary.periods);
  for (const k of ["top5", "top20", "top50", "universe", "spy"]) {
    near(cagr(rows.map(r => r[k]), h), summary[k+"Cagr"], 0.00011);
    checks++;
  }
  near(mean(rows.map(r => +(r.top20 > r.spy))), summary.top20WinRateVsSpy, 0.00006);
  if (B.ic[id][h]) {
    const full = B.ic[id][h].filter(r => r.partial === false && Number.isFinite(r.ic));
    near(mean(full.map(r => r.ic)), summary.meanIc, 0.00011);
  }
  for (const r of rows) {
    near(r.spy,P.spy[r.date][h],0.00006);
    for (const p of r.picks) {
      const i = P.companies.findIndex(c => c.ticker === p.ticker && c.name === p.name);
      assert(i >= 0 && P.companies[i].ticker === p.ticker);
      const v = P.fwd[r.date][h][i];
      if (Number.isFinite(v) && !P.delisted[r.date][h].includes(i)) near(p.ret, v, 0.00006);
    }
  }
}
const legacy = cohortEvidence(B.byDate.adn[5],5);
assert.equal(legacy.n, 11);
assert.equal(legacy.hits, 6);
assert.deepEqual(legacy.groups.map(g=>g.hits),[0,1,2,2,1]);
assert.equal(legacy.positionHits,25);
assert.equal(legacy.tickers,32);
assert.equal(legacy.positions,55);
console.log("Resumen histórico validado",checks,"tasas anualizadas");

// Comparar todos los precios de las selecciones con el panel, por emisor y
// símbolo. Comprobar las fechas de entrenamiento con un cálculo independiente.
let observations = 0;
const prices = new Map();
const havePrices = existsSync(new URL("../data/backtest/prices/SPY.json", import.meta.url));
function rawReturn(ticker, date, h) {
  if (!prices.has(ticker)) prices.set(ticker,JSON.parse(read("data/backtest/prices/" + ticker + ".json")));
  const bars = prices.get(ticker);
  const april = (year) => bars.a[bars.t.findIndex(t => new Date(t*1000).toISOString().startsWith(year + "-04"))];
  const y = +date.slice(0,4);
  return +(april(y+h) / april(y) - 1).toPrecision(4);
}
assert.equal(P.builtAt,A.panelBuiltAt);
for (const h of P.horizons) {
  const rows = A.byHorizon[h];
  const permitted = (date) => source.byHorizon[h].filter(r => Number(r.date.slice(0,4)) + h < Number(date.slice(0,4))).map(r => r.date);
  assert.deepEqual(rows.map(r=>r.date), P.dates.filter(d => !P.partial[d][h] && permitted(d).length));
  if (!rows.length) continue;
  for (const r of rows) {
    assert.deepEqual(r.trainingDates, permitted(r.date));
    assert(r.trainingDates.length);
    assert.equal(r.picks.length,20);
    assert.equal(new Set(r.picks.map(p => p.ticker)).size,20);
    assert(r.picks.every((p,i)=>Number.isFinite(p.score) && p.score >= 0 && p.score <= 1 && (i===0 || p.score <= r.picks[i-1].score)));
    assert.equal(r.picks.filter(p=>r.neutralTickers.includes(p.ticker)).length, r.overlap);
    const resolve = (ticker,cik) => {
      const i = P.companies.findIndex(c=>c.ticker===ticker && (cik == null || c.cik === cik));
      assert(i>=0);
      return P.delisted[r.date][h].includes(i) ? null : P.fwd[r.date][h][i];
    };
    const actual = r.picks.map(({ticker,cik,ret})=>{
      const x=resolve(ticker,cik);
      if (havePrices && Number.isFinite(x)) near(rawReturn(ticker,r.date,h), x);
      if (Number.isFinite(x)) near(ret,x,5.01e-7);
      else assert.equal(ret,null);
      observations++;
      return x;
    });
    const control = r.neutralTickers.map(t => resolve(t));
    for (const [key,v] of [["top20",actual],["neutral",control]]) {
      if (v.every(Number.isFinite)) near(r[key],mean(v),1e-6);
      else assert.equal(r[key],null);
    }
    assert.equal(r.doubled, actual.filter(x=>x>=1).length);
    assert.equal(r.losses, actual.filter(x=>Number.isFinite(x) && x<0).length);
    near(r.spy,P.spy[r.date][h],5.01e-7);
    if (havePrices) near(rawReturn("SPY",r.date,h),P.spy[r.date][h]);
  }
  const summary = adaptiveSummary(rows,h);
  const paired = rows.filter(r=>[r.top20,r.spy,r.neutral].every(Number.isFinite));
  near(summary.annual,cagr(paired.map(r=>r.top20),h));
  near(summary.neutral,cagr(paired.map(r=>r.neutral),h));
  near(summary.benchmark,cagr(paired.map(r=>r.spy),h));
  near(summary.withoutBest,cagr(paired.map(r => mean(r.picks.map(p => p.ret).sort((a,b)=>a-b).slice(0,-1))),h));
  console.log("Prueba cronológica",h,summary.count,summary.doubles,summary.losses,summary.annual,summary.neutral,summary.benchmark);
}
console.log("Resultados individuales cotejados con el panel", observations, "series de precios originales",prices.size);

near(usdReturn(100, "EUR", {close:125,currency:"EUR"}, {EUR:1.2}, {EUR:1.1}), 1.25*1.1/1.2-1,1e-6);
assert.equal(usdReturn(100, "EUR", {close:125,currency:"USD"}, {EUR:1.2}, {EUR:1.1}),null);
assert.equal(usdReturn(100, "EUR", {close:125,currency:"EUR"}, {}, {}),null);
assert.equal(maturity(S.date,S.horizon,"2031-11-22").complete,false);
assert.equal(maturity(S.date,S.horizon,"2031-11-23").complete,true);
near(portfolioReturn([{weight:0.5,ret:.1}],0.5,365).ret,.065);
assert.equal(portfolioReturn([{weight:.5,ret:.1}],0.4,365).ret,null);
const partial = portfolioReturn([{weight:.5,ret:.1},{weight:.5,ret:null}],0,365);
assert.equal(partial.ret,null);
near(partial.coveredRet,.1);
near(partial.coverage,.5);
const mock = {
  date:S.date,horizon:5,fx:{},benchmarks:{"AMEX:SPY":{close:50,currency:"USD"}},
  theories:{adaptive:{top:[], extras:[{sym:"X",price:50,currency:"USD"}],portfolio:[{sym:"X",weight:0.5}],cash:0.5}},
};
const refs = [{sym:"AMEX:SPY",label:"SPY"}];
const evaluated = evaluateSnapshot(mock,{X:{close:55,currency:"USD"},"AMEX:SPY":{close:51,currency:"USD"}},{},"2027-11-23",refs);
near(evaluated.theories.adaptive.portfolio.ret,.065);
const uncovered = evaluateSnapshot(mock,{},{},"2027-11-23",refs);
const summary = trackSummary([evaluated,uncovered],["adaptive"]).adaptive;
assert.equal(summary.snapshots,1);
near(summary.avgExcessVsSPY,.045);
assert.equal(summary.avgTop20Ret,null);
assert.equal(summary.winRateVsSPY,1);

const vite = await createServer({configFile:false,appType:"custom",server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}});
try {
  const load = name => vite.ssrLoadModule("/src/components/" + name + ".jsx");
  const render = (component,props) => {
    const html = renderToStaticMarkup(React.createElement(component,props));
    assert.doesNotMatch(html,/NaN|undefined|Infinity/);
    return html;
  };
  const { BacktestView } = await load("Backtest");
  assert.match(render(BacktestView,{B}), /Prueba adaptativa/);
  const {Study,SectorCard} = await load("PitResearch");
  assert.match(render(Study,{data:JSON.parse(read("public/pit-study.json"))}),/Error de Brier/);
  assert.match(render(SectorCard,{D:{industries:["Major Banks"],industry:[0],indNM:[7],cols:{mcap:[100],bm:[.5],roe:[15]}},i:0,H:5}),/patrimonio y ROE/);
  const {AdaptiveWalkView} = await load("AdaptiveWalk");
  assert.match(render(AdaptiveWalkView,{data:A}), /No hay suficientes periodos/);
  const {default: Evidence} = await load("CohortEvidence");
  assert.match(render(Evidence,{rows:B.byDate.adn[5],h:5}), /25 de 55/);
  const {default: Validation} = await load("Validation");
  assert.match(render(Validation,{B,h:5,theory:"adn"}), /Brier/);
  assert.doesNotMatch(render(Validation,{B,h:5,theory:"value"}), /Brier|percentil medio/);
  const {TrackView, loadArchive} = await load("Track");
  const archive = await loadArchive(new Error("No hay predicciones"));
  const offline = render(TrackView,{T:archive});
  assert.match(offline,/Sin valoración de mercado/);
  assert.match(offline,/Registros con plazo cumplido/);
  const live = render(TrackView,{T:{snapshots:[evaluated],theories:[{id:"adaptive",name:"Adaptativo"}],summary:{adaptive:summary},benchmarks:refs,evaluatedAt:"2027-11-23",version:2}});
  assert.match(live,/6.50%/);
  assert.match(live,/Efectivo/);
} finally { await vite.close(); }
console.log("Registro y vistas validados sin red");
