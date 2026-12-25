import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {loadData} from "../load-node.mjs";
import {features,variables,tails,sizeOf,horizons,netFactor,label} from "../../src/ml/features.js";
import {pack} from "../../src/ml/live.js";
import {liveRows,withFiscal,fiscalInput,order} from "../../src/ml/live.js";
import {predict} from "../../src/ml/inference.js";
import {robustWeights} from "../../src/ml/robust.js";
import {verify,registry,due,resolvePortfolio} from "./registry.mjs";
import {annual} from "../backtest/pit-stats.mjs";
import {applyShared,decodeHash} from "../../src/share.js";
import {validML} from "../../src/ml/research.js";

const read=path=>readFileSync(path,"utf8").replaceAll("\r\n","\n");
const sha=s=>createHash("sha256").update(s).digest("hex");
const json=path=>JSON.parse(read(path));
const near=(x,y,e=2e-7)=>assert(Math.abs(x-y)<e,x+" ≠ "+y);
const study=json("public/ml-study.json"),trained=json("scripts/ml/trained.json");
assert.equal(study.protocol,sha(read("docs/PROTOCOLO-ML.md")));
assert.equal(study.modelHash,sha(read("scripts/ml/trained.json")));
assert.deepEqual(trained.variables,variables);
assert.deepEqual([1e8,3e8-1,3e8,2e9-1,2e9,1e10,1e7].map(sizeOf),["micro","micro","small","small","mid","large",null]);
assert.deepEqual([0,.5,1,2,3,5].map(label),[0,1,2,3,4,5]);
const pCheck=p=>assert(p.length===5&&p.every(x=>x>=0&&x<=1)&&p[0]>=p[1]&&p[1]>=p[2]&&p[3]>=p[4]&&p[0]+p[3]<=1.000001);
for(const [key,s] of Object.entries(study.results)) {
  const [market,size,h]=key.split("-");
  assert(["US","USX","IN","CN"].includes(market));
  assert(s.periods.length&&s.periods.every(x=>x.last<x.year&&x.n>=20));
  assert.equal(s.periods.reduce((a,p)=>a+p.n,0),s.n);
  for(const [name,t] of Object.entries(s.scores)){
    near(annual(s.periods.map(x=>x[name]),+h),t.annual);
    if(name!=="robust")near((1+t.gross)*netFactor**(1/h)-1,t.annual);
    if(!t.versus)continue;
    pCheck(t.hits);pCheck(t.expected);
    for(const [k,q] of Object.entries(t.versus)){
      near(q.diff,t.annual-s.scores[k].annual);
      assert(q.wins+q.ties<=s.periods.length);
      if(s.periods.length<3*Math.max(+h,2))assert.equal(q.ci,null);
    }
  }
  for(const t of s.reliability){
    assert.equal(t.n,s.n);
    assert.equal(t.n,t.bins.reduce((a,b)=>a+b.n,0));
    near(t.actual,t.positives/t.n);
    near(t.actual,t.bins.reduce((a,b)=>a+b.actual*b.n,0)/t.n);
    for(const k of ["brier","base","fixed","dynamic","ece"])assert(t[k]>=0&&t[k]<=1);
  }
}
const main=study.results["US-all-5"];
assert.equal(main.periods.length,4);
assert.equal(main.scores.ml2.versus.spy.wins,0);
assert.equal(main.scores.ml2.hits[0],.15);
for(const k of ["bankruptcy","dilution"]){
  const r=study.risk[k];
  assert(r.folds.every(f=>f.through<f.year));
  assert.equal(r.folds.reduce((n,f)=>n+f.events,0),r.events);
  assert.equal(r.folds.reduce((n,f)=>n+f.n,0),r.n);
}
for(const h of horizons) {
  const m=trained.models[h];
  assert.equal(m.n,m.counts.reduce((a,b)=>a+b,0));
  assert(m.training.every(t=>/^(US|CN)\d{4}$/.test(t)&&Number(t.slice(2))+h<=2026));
  for(const value of [null,0,1e8,-1e8]){
    const out=predict(m,variables.map(()=>value));
    near(out.bands.reduce((x,y)=>x+y),1);
    pCheck(out.p);
    assert.deepEqual(tails(out.bands),out.p);
    assert(out.d.every(x=>x>=0&&x<=1));
  }
}
for(const n of [0,1,5,10,19,20,30])for(const industries of [1,2,6,20]){
  const rows=Array.from({length:n},(_,i)=>({sector:i%industries,p:[.25+i*.004,.1,.03,.3,.12],d:[.02,.03,.01,.1,0]}));
  const r=robustWeights(rows,n>=2?[{i:0,j:1,n:60,r:.9}]:[]);
  near(r.weights.reduce((s,w)=>s+w,r.cash),1);
  assert(r.weights.every(w=>w>=0&&w<=.075001)&&r.cash>=.099999&&r.shockLoss<=1-r.cash+1e-6);
  for(let k=0;k<industries;k++)assert(r.weights.reduce((s,w,i)=>s+(i%industries===k?w:0),0)<=.225001);
}
const fake={fcf_m:[null,null,null,3],mcap:Array(4).fill(1e9),fcf_m_fy:[10,10,44,10],revenue_fy:Array(4).fill(1e8),fcf_fy:Array(4).fill(1e7)};
const time=s=>Date.parse(s)/1000;
assert.deepEqual(fiscalInput(fake,["2026-03-31","2024-03-31","2026-03-31","2026-03-31"].map(time),"2026-11-30"),{0:["2026-03-31",10,1]});
assert.equal(due("2024-02-29",1),"2025-02-28");
const log=registry();
assert(log.length>0);
const s=json("data/predictions/ml/"+log[0].date+".json");
verify(s);
assert.throws(()=>verify({...s,date:"1990-01-01"}));
const t=s.cohorts[5].all.matures;
const r={snapshot:s.sha256,matures:t,reviewedAt:t,outcomes:{}};
assert.equal(resolvePortfolio(s,5,"all",r,t),null);
for(const sym of [...Object.keys(s.securities),"AMEX:SPY"])r.outcomes[sym]={multipleUSD:2,adjusted:true,source:"test"};
assert.equal(resolvePortfolio(s,5,"all",r,s.date),null);
const done=resolvePortfolio(s,5,"all",r,t);
near(done.ml2,2*netFactor);
near(done.spy,done.ml2);
assert.equal(done.events[0].actual,1);
assert.equal(done.events[1].actual,0);
const partial=validML({h:3,j:2,view:"study",market:"IN",country:"India",size:"bad"});
assert.equal(partial.size,"all");
assert.equal(applyShared({t:"ml"},{}).tab,"ml");
assert.equal(decodeHash("#v1.invalid!"),null);
if(existsSync("public/data/ml.json")){
  const ml=json("public/data/ml.json"),{D,meta}=loadData(),F=withFiscal(D,ml.fiscal);
  assert.equal(ml.builtAt,meta.builtAt);
  assert.equal(ml.study,study.spec);
  assert.equal(ml.rows.length,Object.values(ml.counts).reduce((x,y)=>x+y));
  assert.equal(new Set(ml.rows.map(r=>r[1])).size,ml.rows.length);
  assert(!ml.rows.some(r=>r[1]==="BMFBOVESPA:AZUL3"));
  for(const h of horizons){
    const a=liveRows(D,ml,h);
    for(const r of a)pCheck(r.p);
    for(let k=0;k<a.length;k+=41){
      const {i,p,d}=a[k];
      assert.deepEqual(pack(predict(trained.models[h],features(F,i))),pack({p,d}));
    }
    const top=a.slice().sort((a,b)=>order(a,b,0)).slice(0,20);
    if(s.fetchedAt===ml.fetchedAt)assert.deepEqual(top.map(r=>r.sym),s.cohorts[h].all.ml2);
  }
  console.log("ML · población actual verificada",ml.rows.length,"acciones en",ml.countries,"países");
}
console.log("ML ·",Object.keys(study.results).length,"pruebas, calibración, topes, paridad, riesgo y",log.length,"cohortes verificadas");
