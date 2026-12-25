import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {annual,paired,mean} from "../backtest/pit-stats.mjs";
import {tails,variables,horizons,events,netFactor,sizes} from "../../src/ml/features.js";
import {predict} from "../../src/ml/inference.js";
import {riskScore,robustWeights} from "../../src/ml/robust.js";

const read=path=>readFileSync(path,"utf8").replaceAll("\r\n","\n");
const sha=text=>createHash("sha256").update(text).digest("hex");
const raw=key=>JSON.parse(gunzipSync(readFileSync("data/backtest/raw/ml-"+key+".json.gz")));
const input=raw("input"),{folds,rawHashes}=raw("replay");
const trained=JSON.parse(read("scripts/ml/trained.json"));
const validation=JSON.parse(read("data/backtest/raw/ml-parity.json"));
const risk=JSON.parse(read("scripts/ml/sec-risk.json")).stats;
const previous=JSON.parse(read("public/pit-study.json"));
assert.deepEqual(input.variables,variables);
assert.deepEqual(trained.variables,variables);
assert.deepEqual(rawHashes,input.rawHashes);
assert.deepEqual(rawHashes,trained.rawHashes);
let maxDiff=0;
for(const {x,h,p,d} of validation){
  const test=predict(trained.models[h],x);
  maxDiff=Math.max(maxDiff,...test.bands.map((v,i)=>Math.abs(v-p[i])),...test.d.map((v,i)=>Math.abs(v-d[i])));
}
assert(maxDiff<1e-6);
const files=["docs/PROTOCOLO-ML.md","src/ml/features.js","src/ml/robust.js","src/ml/inference.js","src/adaptive.js","src/engine.js",
  "src/learning.js","src/model.js","scripts/backtest/pit-input.mjs","scripts/backtest/pit-stats.mjs","scripts/backtest/pit-data.py",
  ...["us.py","panels.py","prepare.mjs","train.py","events.py","evaluate.mjs","trained.json","sec-risk.json"].map(f=>"scripts/ml/"+f)];
const study={version:trained.version,spec:sha(files.map(read).join("\n")),modelHash:sha(read("scripts/ml/trained.json")),
  protocol:sha(read("docs/PROTOCOLO-ML.md")),rawHashes,parity:{n:validation.length,maxErrorE9:maxDiff*1e9},
  risk,coverage:input.periods.map(({records,spy,training,...p})=>p),training:{},results:{}};
const audit=[];
const sum=a=>a.reduce((s,x)=>s+x,0);
const controls=["fixed","dynamic"],strategies=["ml2","ml3","ml5","balanced","robust",...controls];
const markets=["US","CN","IN","USX"],universe=["all","smid",...Object.keys(sizes)];
function reliability(rows,j) {
  if(!rows.length)return null;
  const list=rows.map(r=>({p:r.p[j],y:+events[j](r.m),base:r.base[j],fixed:r.fixed.p[j],dynamic:r.dynamic.p[j]}));
  const calc=key=>mean(list.map(r=>(r[key]-r.y)**2));
  const bins=[0,.01,.025,.05,.1,.2,.3,.4,.5,.65,.8,1.00001].slice(1).reduce(({lo,items},hi)=>{
    const a=list.filter(r=>r.p>=lo&&r.p<hi);
    if(a.length)items.push({lo,hi:Math.min(1,hi),n:a.length,forecast:mean(a.map(x=>x.p)),actual:mean(a.map(x=>x.y))});
    return {lo:hi,items};
  },{lo:0,items:[]}).items;
  return {n:list.length,forecast:mean(list.map(r=>r.p)),actual:mean(list.map(r=>r.y)),
          positives:sum(list.map(r=>r.y)),brier:calc("p"),base:calc("base"),fixed:calc("fixed"),dynamic:calc("dynamic"),
          ece:sum(bins.map(b=>b.n*Math.abs(b.forecast-b.actual)))/list.length,bins};
}
function rank(rows,score) {
  return rows.slice().sort((a,b)=>score(b)-score(a)||String(a.id).localeCompare(String(b.id),"en",{numeric:true})).slice(0,20);
}
function test(rows,weights) {
  const n=rows.length;
  const w=weights??rows.map(()=>1/n),cash=Math.max(0,1-sum(w));
  const total=f=>sum(rows.map((r,i)=>w[i]*f(r)));
  const invested=total(r=>r.m);
  const risky=total(r=>r.early||r.missing?0:r.m);
  const recovered=total(r=>r.missing?1:r.m);
  return {gross:cash+invested,net:cash+netFactor*invested,stress:cash+netFactor*risky,
    recovery:cash+netFactor*recovered,cash,hits:events.map(fn=>total(r=>+fn(r.m))/(1-cash)),
    expected:events.map((_,j)=>total(r=>r.p[j])/(1-cash)),early:rows.filter((r,i)=>r.early&&w[i]>0).length,
    missing:rows.filter((r,i)=>r.missing&&w[i]>0).length,noBest:cash+(invested-Math.max(...rows.map((r,i)=>w[i]*(r.m-1))))*netFactor};
}
function replay(fold) {
  const {market,year,h,training,predictions}=fold;
  const p=input.periods.find(p=>p.market===market&&p.year===year);
  assert(p?.spy[h]&&p.eligible===predictions.length);
  assert(fold.lastMaturity<year&&training.every(k=>/^(US|CN)\d{4}$/.test(k)&&+k.slice(2)+h<year));
  assert(p.training[h].every(y=>y+h<year));
  const prior=input.periods.filter(t=>t.market===market&&t.year+h<year).flatMap(t=>t.records.map(r=>r.o[h].m));
  const base=events.map(fn=>(1+prior.filter(fn).length)/(2+prior.length));
  const rows=predictions.map(([id,bands,d],i)=>{
    const row=p.records[i],o=row.o[h];
    assert(id===row.id&&Math.abs(sum(bands)-1)<1e-6&&bands.every(v=>v>=0&&v<=1));
    const probs=tails(bands);
    assert(probs[0]>=probs[1]&&probs[1]>=probs[2]&&probs[3]>=probs[4]);
    assert(Number.isFinite(o.m)&&o.m>=0);
    return {...row,...o,p:probs,base,d};
  });
  return {year,entry:p.date,signal:p.signal,spy:p.spy[h],nTrain:fold.n,last:fold.lastMaturity,rows};
}
function summarize(folds,h,market,size) {
  const periods=[],evalRows=[];
  for(const {year,rows,entry,signal,spy,nTrain,last} of folds) {
    const a=rows.filter(r=>size==="all"||r.size===size||(size==="smid"&&["small","mid"].includes(r.size)));
    if(a.length<20)continue;
    evalRows.push(...a);
    const top={ml2:rank(a,r=>r.p[0]),ml3:rank(a,r=>r.p[1]),ml5:rank(a,r=>r.p[2]),balanced:rank(a,r=>riskScore(r.p)),
               fixed:rank(a,r=>r.fixed.score),dynamic:rank(a,r=>r.dynamic.score)};
    top.robust=top.ml2;
    const {weights,cash}=robustWeights(top.robust);
    assert(weights.every(w=>w>=0&&w<=.075+1e-8)&&cash>=.1-1e-7);
    const period={year,entry,last,nTrain,n:a.length,missing:a.filter(r=>r.missing).length,early:a.filter(r=>r.early).length,
      spy:{gross:spy,net:spy*netFactor},equal:{net:mean(a.map(r=>r.m))*netFactor,gross:mean(a.map(r=>r.m))}};
    for(const k of strategies)period[k]=test(top[k],k==="robust"?weights:null);
    if(size==="all"&&market==="US") {
      const pit=previous.byHorizon[h].periods.find(p=>p.year===year);
      assert.equal(pit.eligible,a.length);
      for(const key of ["fixed","dynamic"])assert(Math.abs(period[key].gross-pit[key==="fixed"?"fixed":"learned"].m)<1e-7);
      assert(Math.abs(spy-pit.spy)<1e-7);
    }
    if(size==="all")for(const r of a) {
      const idx=top.robust.indexOf(r);
      audit.push([market,signal,entry,h,last,r.ticker,r.id,r.filed,r.size,r.cap,r.sector,...r.p,...r.d,...r.base,r.fixed.score,r.dynamic.score,
        ...strategies.map(k=>top[k].indexOf(r)+1),idx>=0?weights[idx]:0,r.exit,+r.early,+r.missing,r.m,spy]);
    }
    periods.push(period);
  }
  if(!periods.length)return null;
  const scores={};
  const series=(k,metric="net")=>periods.map(p=>p[k][metric]);
  for(const k of [...strategies,"spy","equal"]) {
    const net=series(k);
    const results={annual:annual(net,h),gross:annual(series(k,"gross"),h),worst:Math.min(...net),best:Math.max(...net)};
    if(strategies.includes(k))Object.assign(results,{
      hits:events.map((_,j)=>mean(periods.map(p=>p[k].hits[j]))),expected:events.map((_,j)=>mean(periods.map(p=>p[k].expected[j]))),
      stress:annual(series(k,"stress"),h),recovery:annual(series(k,"recovery"),h),noBest:annual(series(k,"noBest"),h),
      missing:sum(series(k,"missing")),early:sum(series(k,"early")),cash:mean(series(k,"cash")),
      versus:Object.fromEntries(["spy","fixed","dynamic","equal"].map(b=>[b,paired(net,series(b),h)]))
    });
    scores[k]=results;
  }
  return {n:evalRows.length,issuers:new Set(evalRows.map(r=>r.id)).size,skipped:folds.length-periods.length,
    missing:evalRows.filter(r=>r.missing).length,early:evalRows.filter(r=>r.early).length,
    reliability:events.map((_,j)=>reliability(evalRows,j)),scores,
    periods:periods.map(p=>({...p,...Object.fromEntries([...strategies,"spy","equal"].map(k=>[k,p[k].net]))}))};
}
for(const h of horizons) {
  const m=trained.models[h];
  study.training[h]={n:m.n,counts:m.counts,through:m.lastMaturity,groups:m.training,prior:m.prior};
  for(const market of markets){
    const periods=folds.filter(f=>f.h===h&&f.market===market).map(replay);
    for(const size of universe) {
      const result=summarize(periods,h,market,size);
      if(!result)continue;
      study.results[[market,size,h].join("-")]=result;
      if(["all","smid"].includes(size))console.log(market,size,h,result.periods.length,result.n,["ml2","ml3","ml5","robust","fixed","dynamic","spy"].map(k=>(result.scores[k].annual*100).toFixed(2)).join("  "));
    }
  }
}
const output=JSON.stringify(study,(_,v)=>typeof v==="number"?+v.toFixed(8):v)+"\n";
if(process.argv.includes("--check"))assert.equal(sha(output),sha(read("public/ml-study.json")));
else writeFileSync("public/ml-study.json",output);
mkdirSync("data/audit",{recursive:true});
const header="Mercado;Señal;Compra;Años;Ultimo vencimiento de ajuste;Ticker;ID;Informe;Tamaño;Capitalizacion USD;Industria;P2;P3;P5;Pperdida;Pmitad;D2;D3;D5;Dperdida;Dmitad;Base2;Base3;Base5;Baseperdida;Basemitad;Score fijo;Score dinámico;R2;R3;R5;Rbalance;Rrobusta;Rfijo;Rdinamico;Peso robusto;Fecha salida;Temprana;Ausente;Multiplo;SPY";
const cell=x=>typeof x==="string"?'"'+x.replaceAll('"','""')+'"':x;
assert.equal(header.split(";").length,audit[0].length);
writeFileSync("data/audit/ml-replay.csv",header+"\n"+audit.map(a=>a.map(cell).join(";")).join("\n")+"\n");
console.log("Comparaciones",Object.keys(study.results).length,"registros en las pruebas",audit.length,"paridad",maxDiff);
