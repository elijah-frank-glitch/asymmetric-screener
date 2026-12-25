// Construye cortes de entrada comunes para los tres modelos. Se apartan resultados
// y estados de salida de la creación de variables y de los filtros.
import fs from "node:fs";
import {gunzipSync,gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {snapshot} from "../backtest/pit-input.mjs";
import {prob,matured} from "../backtest/pit-stats.mjs";
import {METRICS} from "../metrics.mjs";
import {percentileRanks} from "../../src/model.js";
import {companyInputs,computeQuality,passesFilters,DEFAULT_FILTERS,CORE_IDS} from "../../src/engine.js";
import {adaptiveEvaluation,adaptiveContext,adaptivePreset,reviewFlags} from "../../src/adaptive.js";
import {fitEvidence,profile,profiles} from "../../src/learning.js";
import {features,sizeOf,variables,horizons,events} from "../../src/ml/features.js";
const dir="data/backtest/raw/";
const read=f=>fs.readFileSync(dir+f);
const load=k=>k==="US"?Object.entries(JSON.parse(read("pit-history.json"))).map(([y,p])=>({...p,year:+y,market:k})):
 JSON.parse(gunzipSync(read("ml-"+k+".json.gz")));
function panel(p) {
  if(["US","USX"].includes(p.market))return snapshot(p);
  const rows=p.rows,n=rows.length,industries=[...new Set(rows.map(s=>s.industry))];
  const cols=Object.fromEntries(CORE_IDS.map(k=>[k,rows.map(r=>r.vals[k]??null)]));
  const indNM=industries.map(name=>{
    const a=rows.filter(r=>r.industry===name&&r.vals.nm>0&&r.vals.nm<60).map(x=>x.vals.nm).sort((a,b)=>a-b);
    return a.length>=5?a[Math.floor(a.length/2)]:7;
  });
  const D={n,cols,indNM,industries,industry:rows.map(r=>industries.indexOf(r.industry)),
    dirs:Object.fromEntries(METRICS.map(m=>[m.id,m.better||1])),common:new Uint8Array(n).fill(1),
    country:new Uint8Array(n),countries:[p.market==="CN"?"China":"India"],
    sector:rows.map(r=>Number(/Banks|Financial/.test(r.industry))),sectors:["Other","Finance"]};
  return {D,rows};
}
function rho(a,b) {
  const x=percentileRanks(a,1),y=percentileRanks(b,1);
  let xx=0,yy=0,xy=0;
  for(let i=0;i<x.length;i++){const u=x[i]-.5,v=y[i]-.5;xx+=u*u;yy+=v*v;xy+=u*v}
  return xx*yy?xy/Math.sqrt(xx*yy):0;
}
const neutral=fitEvidence([]);
const periods=[],rawHashes={};
const round=x=>+x.toFixed(9);
for(const market of ["US","CN","USX","IN"]) {
  const all=load(market);
  rawHashes[market]=createHash("sha256").update(JSON.stringify(all)).digest("hex");
  const history={1:[],3:[],5:[]};
  for(const p of all) {
    const {year,signal,date}=p;
    assert(signal<date&&year===+date.slice(0,4));
    const {D,rows}=panel(p);
    const quality=computeQuality(D);
    const inputs=rows.map((_,i)=>companyInputs(D,i,quality[i]));
    const obs=rows.map((_,i)=>i).filter(i=>D.cols.mcap[i]>=1e8&&D.cols.liq_usd[i]>=1e5&&D.cols.revenue[i]>1e6);
    const ids=obs.filter(i=>passesFilters(D,i,DEFAULT_FILTERS)&&!reviewFlags(inputs[i]).length);
    const records=ids.map(i=>{
      const r=rows[i],x=features(D,i),f=r.reports?.[0],filed=f?.filed??r.filed??null;
      assert(!filed||filed<signal.replaceAll("-",""));
      assert.equal(x.length,variables.length);
      assert(x.every(a=>a===null||Number.isFinite(a)));
      return {id:r.cik??r.id,ticker:r.ticker??r.id,sector:r.industry,filed,cap:r.vals.mcap,size:sizeOf(r.vals.mcap),x,o:{}};
    });
    assert.equal(new Set(records.map(r=>r.id)).size,ids.length);
    const period={market,year,signal,date,input:p.rows.length,quoted:p.screen?.quoted,priced:rows.length,
      observable:obs.length,eligible:ids.length,spy:{},training:{},records};
    for(const h of horizons) {
      const end=all.find(z=>z.year===year+h);
      if(!end)continue;
      period.spy[h]=end.spy/p.spy;
      assert(period.spy[h]>0);
      const train=matured(history[h],year,h);
      period.training[h]=train.map(a=>a.year);
      const ctx=adaptiveContext(D,h,null,fitEvidence(train)),fixed={...ctx,evidence:neutral,fixed:true};
      const comps=ids.map(i=>{
        const evalOne=cfg=>{
          const ev=adaptiveEvaluation(D,i,inputs[i],h,adaptivePreset.params,cfg);
          assert(ev&&Number.isFinite(ev.score)&&ev.E>0);
          return {score:ev.score,p:events.map(fn=>round(prob(ev,fn)))};
        };
        return {fixed:evalOne(fixed),dynamic:evalOne(ctx)};
      });
      const get=i=>rows[i].returns[h];
      ids.forEach((i,j)=>{
        const out=get(i);
        assert(out&&Number.isFinite(out.m)&&out.m>=0);
        records[j].o[h]={...comps[j],m:out.m,exit:out.date,early:Boolean(out.early),missing:out.gap===true,lag:out.gap>0};
      });
      const groups=profiles.map((_,g)=>{
        const ix=obs.filter(i=>profile(D.cols,i)===g);
        if(ix.length<30)return null;
        const m=ix.map(i=>get(i).m);
        assert(m.every(Number.isFinite));
        return {n:ix.length,rho:ctx.factors.map(f=>rho(ix.map(i=>f.score[i]),m))};
      });
      if(groups.some(Boolean))history[h].push({year,groups});
    }
    periods.push(period);
  }
  console.log(market,"elegibles por corte",periods.filter(p=>p.market===market).map(p=>p.eligible));
}
const result={variables,rawHashes,periods};
fs.writeFileSync(dir+"ml-input.json.gz",gzipSync(JSON.stringify(result),{level:3}));
