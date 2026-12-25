import fs from "node:fs";
import assert from "node:assert/strict";
import {matured,annual,paired,forecast,reliability,prob} from "./backtest/pit-stats.mjs";
import {sectorCase} from "../src/sector.js";
const read=path=>JSON.parse(fs.readFileSync(path));
const data=read("public/pit-study.json");
const path="data/backtest/raw/pit-history.json";
const panel=fs.existsSync(path)?read(path):null;
const near=(x,y,eps=1e-6)=>assert(Math.abs(x-y)<eps,x+" != "+y);
assert.deepEqual(matured([{year:2010},{year:2011}],2016,5),[{year:2010}]);
assert.equal(forecast([]),null);
near(forecast([{raw:.5,y:1}])(.4).base,2/3);
near(prob({outcomes:[[.6,2],[.4,.01]]},x=>x>=2),.6);
near(reliability([{raw:.8,cal:.5,base:.4,y:1}]).scores.raw,.04);
assert.equal(paired([1,2,3],[1,2,3],5).ci,null);
for(const industry of ["Airlines","Semiconductors","Packaged Software","Major Banks"]){
 const c={industry,bm:1,mcap:100,net_cash:4,roe:14,ind_nm:6,nm:16,rev_g:16,revenue:150,fcf_m:12};
 const [l,m,u]=sectorCase(c,5).values;
 assert(l<=m&&m<=u&&l>=0);
 assert(sectorCase({...c,mcap:0},5).values===null);
}
assert.equal(sectorCase({industry:"Biotechnology",mcap:100,net_cash:30},5).required,170);
for(const [hh,v] of Object.entries(data.byHorizon)){
 const h=+hh;if(!v.periods.length){assert.equal(h,10);continue}
 for(const p of v.periods){
   assert(p.training.length&&p.training.every(y=>y+h<p.year));
   for(const k of Object.keys(v.summary)){
     assert.equal(new Set(p[k].tickers).size,20);
     if(!panel)continue;
     const selected=panel[p.year].rows.filter(r=>p[k].tickers.includes(r.ticker));
     assert.equal(new Set(selected.map(x=>x.cik)).size,20);
     assert(selected.every(r=>r.reports[0].filed<p.year+"0401"&&r.returns[h].date<=panel[p.year+h].date));
     near(selected.reduce((s,r)=>s+r.returns[h].m,0)/20,p[k].m);
     assert.equal(selected.filter(r=>r.returns[h].early).length,p[k].early);
   }
 }
 for(const [k,m] of Object.entries(v.summary)){
   near(m.annual,annual(v.periods.map(x=>x[k].m),h));
   near(v.summary.learned.annual-m.annual,m.comparison.diff);
 }
 for(const event of Object.values(v.calibration)){
   assert.equal(event.top.n,v.periods.length*20);
   for(const t of Object.values(event)){
     assert.equal(t.bins.reduce((s,b)=>s+b.n,0),t.n);
     near(t.bins.reduce((s,b)=>s+b.observed*b.n,0)/t.n,t.observed);
     assert(Object.values(t.scores).every(x=>x>=0&&x<=1));
   }
 }
}
if(panel){
 for(const entry of Object.values(panel))assert(entry.signal<entry.date);
 for(const entry of Object.values(panel))for(const r of entry.rows){
   assert(Object.values(r.returns).every(x=>Number.isFinite(x.m)&&x.m>=0));
 }
 for(const t of ["SBNY","SIVB"]){
   const o=panel[2022].rows.find(x=>x.ticker===t).returns[1];
   assert(o.early&&o.m<.01&&o.date==="2023-03-28");
 }
 assert.equal(panel[2018].rows.find(r=>r.ticker==="META").cik,1326801);
}
console.log("OK · períodos vencidos, Brier, sectores y posiciones históricas",panel?"con panel local":"con agregado");
