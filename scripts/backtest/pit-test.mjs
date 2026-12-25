// Prospective replay with a common opportunity set. Never fit on the test year's returns.
import fs from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {snapshot} from "./pit-input.mjs";
import {annual,mean,prob,matured,paired,reliability,forecast} from "./pit-stats.mjs";
import {PRESETS,percentileRanks,evaluate} from "../../src/model.js";
import {companyInputs,runModel,passesFilters,DEFAULT_FILTERS} from "../../src/engine.js";
import {adaptiveEvaluation,adaptiveContext,adaptivePreset,reviewFlags} from "../../src/adaptive.js";
import {fitEvidence,profile,profiles} from "../../src/learning.js";
import {sectorCase,sectorInput} from "../../src/sector.js";
const read=f=>fs.readFileSync(f,"utf8").replaceAll("\r\n","\n");
const panel=JSON.parse(read("data/backtest/raw/pit-history.json"));
const files=["scripts/backtest/pit-data.py","scripts/backtest/pit-aliases.json","scripts/backtest/pit-input.mjs","scripts/backtest/pit-test.mjs","scripts/backtest/pit-stats.mjs","src/adaptive.js","src/engine.js","src/model.js","src/sector.js","src/learning.js","scripts/metrics.mjs"];
const sha=str=>createHash("sha256").update(str).digest("hex");
const methods=["adn","fixed","rules","learned","sector"];
const events={double:m=>m>=2,loss:m=>m<1};
const report={spec:sha(files.map(read).join("\n")),panel:sha(JSON.stringify(panel)),coverage:[],byHorizon:{}};
const ledger=[];
const liveCIKs=new Set(panel[2026].rows.map(r=>r.cik).filter(Boolean));
const neutral=fitEvidence([]);
const atYear=Object.entries(panel).map(([yr,v])=>{
 const year=+yr;
 const {D,rows}=snapshot(v);
 const r=runModel(D,{...PRESETS.adn,preset:"adn",horizon:5});
 const inputs=rows.map((_,i)=>companyInputs(D,i,r.quality[i]));
 const ids=inputs.map((_,i)=>i).filter(i=>passesFilters(D,i,DEFAULT_FILTERS)&&!reviewFlags(inputs[i]).length);
 const unique=new Set(ids.map(i=>rows[i].cik));
 assert(unique.size===ids.length);
 const observable=rows.map((_,i)=>i).filter(i=>D.cols.mcap[i]>=1e8&&D.cols.liq_usd[i]>=1e5&&D.cols.revenue[i]>1e6);
 const all=v.rows;
 report.coverage.push({year,members:all.length,linked:all.filter(x=>x.cik).length,filings:all.filter(x=>x.reports[0]).length,
   valued:rows.length,implied:rows.filter(x=>x.reports[0].implied).length,eligible:ids.length,
   exits:all.filter(x=>x.returns[1]?.early).length,eligibleExits:ids.filter(i=>rows[i].returns[1]?.early).length});
 return {year,D,rows,ids,r,inputs,observable};
});
function rho(a,b) {
 const x=percentileRanks(a,1),y=percentileRanks(b,1);
 let xx=0,yy=0,xy=0;
 for(let i=0;i<x.length;i++){const u=x[i]-.5,v=y[i]-.5;xx+=u*u;yy+=v*v;xy+=u*v}
 return xx*yy?xy/Math.sqrt(xx*yy):0;
}
function rank(xs,k){
 return xs.slice().sort((a,b)=>b[k]-a[k]||a.cik-b.cik).slice(0,20);
}
for(const h of [1,3,5,10]){
 const hist=[],periods=[],scores={double:[],loss:[]},bySector={};
 for(const {year,D,rows,ids,r,inputs,observable} of atYear){
   if(!panel[year+h])continue;
   const train=matured(hist,year,h);
   const ctx=adaptiveContext(D,h,null,fitEvidence(train));
   const rules={...ctx,evidence:neutral},fixed={...rules,fixed:true};
   // Score all entry-day candidates before seeing any forward return.
   const scored=ids.map(i=>{
     const c=inputs[i];
     const f=x=>adaptiveEvaluation(D,i,c,h,adaptivePreset.params,x,x===ctx);
     const ev=f(ctx),base=f(fixed),business=f(rules);
     const orig=evaluate(c,h,PRESETS.adn.params,r.score[i]);
     assert([orig,ev,base,business].every(x=>x&&x.E>0&&x.E<500));
     const sec=sectorCase(sectorInput(D,i),h);
     // Experimental challenger: replace half of expected log growth by an independent sector case.
     const delta=sec?.values?.length ? .5*Math.log(Math.max(.02,sec.values[1])/ev.base)/h:0;
     return {i,cik:rows[i].cik,ticker:rows[i].ticker,adn:orig.elog,fixed:base.score,rules:business.score,learned:ev.score,
       sector:1/(1+Math.exp(-10*(ev.adaptive.edge+delta))),sec,ev,base};
   });
   const selections=Object.fromEntries(methods.map(k=>[k,rank(scored,k)]));
   const get=i=>rows[i].returns[h];
   const groups=profiles.map((_,g)=>{
     const ix=observable.filter(i=>profile(D.cols,i)===g);
     if(ix.length<30)return null;
     const m=ix.map(i=>get(i).m);
     assert(m.every(Number.isFinite));
     return {n:ix.length,rho:ctx.factors.map(f=>rho(ix.map(i=>f.score[i]),m))};
   });
   const samples={},calibrators={};
   for(const [key,fn] of Object.entries(events)){
     const calibrate=calibrators[key]=forecast(train.flatMap(t=>t.samples[key]));
     samples[key]=scored.map(s=>{
       const raw=prob(s.ev,fn), y=+fn(get(s.i).m);
       const test={y,raw};
       if(calibrate) scores[key].push({...calibrate(raw),y,year,top:selections.learned.includes(s),fixed:prob(s.base,fn)});
       return test;
     });
   }
   hist.push({year,groups,samples});
   if(!train.length)continue;
   const period={year,training:train.map(t=>t.year),eligible:scored.length,spy:panel[year+h].spy/panel[year].spy,
     trained:ctx.evidence.map(g=>g.cohorts),
     weightChange:Math.max(...ctx.evidence.flatMap(g=>g.mean.map(w=>Math.abs(w-.2)))),
     deltaScore:100*mean(scored.map(s=>Math.abs(s.learned-s.rules))),
     changedOrder:selections.learned.filter((s,i)=>s!==selections.rules[i]).length};
   // Deliberately biased comparison only. Never feed membership at the endpoint to scoring.
   const survivors=rank(scored.filter(s=>liveCIKs.has(s.cik)),"learned");
   assert(survivors.length===20);
   period.survivors=mean(survivors.map(s=>get(s.i).m));
   period.equal=mean(scored.map(s=>get(s.i).m));
   period.noBest=mean(selections.learned.map(s=>get(s.i).m).sort((a,b)=>a-b).slice(0,-1));
   for(const [i,row] of rows.entries()){
     const bank=sectorCase(sectorInput(D,i),h);
     if(bank?.key!=="bank"||!bank.values)continue;
     const m=get(i).m;
     assert(Number.isFinite(m));
     (bySector.bank??=[]).push({base:1,sector:bank.values[1],m});
   }
   for(const k of methods) {
     const top=selections[k];
     assert(top.length===20);
     const outcomes=top.map(s=>get(s.i));
     assert(outcomes.every(o=>Number.isFinite(o.m)&&o.m>=0));
     period[k]={m:mean(outcomes.map(o=>o.m)),five:mean(outcomes.slice(0,5).map(o=>o.m)),ten:mean(outcomes.slice(0,10).map(o=>o.m)),early:outcomes.filter(o=>o.early).length,
       stress:mean(outcomes.map(o=>o.early?0:o.m)),gaps:outcomes.filter(o=>o.gap>0).length,
       tickers:top.map(s=>s.ticker),overlap:top.filter(s=>selections.learned.includes(s)).length};
   }
   for(const s of scored){
     const row=rows[s.i],rep=row.reports[0],o=get(s.i);
     if(s.sec?.values){
       const z=bySector[s.sec.key]??=[];
       z.push({base:s.ev.base,sector:s.sec.values[1],m:o.m});
     }
     ledger.push([year,h,s.ticker,s.cik,rep.adsh,rep.filed,rep.sic,rep.implied?1:0,o.date,+o.early,o.gap,o.m,...methods.map(k=>selections[k].indexOf(s)+1),s.ev.base,s.sec?.key,s.sec?.values?.[1],prob(s.ev,events.double),prob(s.ev,events.loss),...Object.keys(events).flatMap(key=>{const q=calibrators[key](prob(s.ev,events[key]));return [q.cal,q.base]}),panel[year].signal,panel[year].date,s.fixed,s.rules,s.learned]);
   }
   periods.push(period);
 }
 if(!periods.length){report.byHorizon[h]={periods};continue}
 const list=(k,field="m")=>periods.map(p=>k==="spy"?p.spy:p[k][field]);
 const summary={};
 for(const k of methods){
   const a=list(k);
   summary[k]={annual:annual(a,h),five:annual(list(k,"five"),h),ten:annual(list(k,"ten"),h),stress:annual(list(k,"stress"),h),doubles:a.filter(x=>x>=2).length,
     exits:periods.reduce((s,p)=>s+p[k].early,0),gaps:periods.reduce((s,p)=>s+p[k].gaps,0),
     common:mean(periods.map(p=>p[k].overlap)),comparison:paired(list("learned"),a,h)};
 }
 const calibration={};
 for(const [key,a] of Object.entries(scores)){
   const calc=b=>({...reliability(b),fixed:mean(b.map(x=>(x.fixed-x.y)**2))});
   calibration[key]={all:calc(a),top:calc(a.filter(x=>x.top))};
 }
 const sectors={};
 for(const [key,a] of Object.entries(bySector)){
   const err=k=>mean(a.map(x=>Math.abs(Math.log(Math.max(x[k],.02)/Math.max(x.m,.02)))));
   sectors[key]={n:a.length,base:err("base"),sector:err("sector")};
 }
 const extras=Object.fromEntries(["survivors","equal","noBest"].map(k=>[k,annual(periods.map(p=>p[k]),h)]));
 report.byHorizon[h]={periods,summary,...extras,spy:annual(list("spy"),h),calibration,sectors};
 console.log(h,periods.length,JSON.stringify(summary),JSON.stringify(sectors));
}
const result=JSON.stringify(report,(_,v)=>typeof v==="number"?+v.toFixed(7):v)+"\n";
if(process.argv.includes("--check"))assert.equal(sha(result),sha(read("public/pit-study.json")));
else fs.writeFileSync("public/pit-study.json",result);
fs.mkdirSync("data/audit",{recursive:true});
fs.writeFileSync("data/audit/pit-replay.csv","Entrada;Plazo;Ticker;CIK;Informe;Publicado;SIC;Acciones inferidas;Salida;Salida anticipada;Desfase dias;Multiplo observado;ADN;Fijo;Reglas;Adaptativo;Sectorial;Base;Sector;Base sectorial;P2x bruta;Pperdida bruta;P2x calibrada;Frecuencia previa 2x;Pperdida calibrada;Frecuencia previa perdida;Sesion de decision;Compra;Score fijo;Score de reglas;Score aprendido\n"+ledger.map(r=>r.join(";")).join("\n")+"\n");
