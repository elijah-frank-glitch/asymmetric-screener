import {existsSync,readFileSync,writeFileSync,readdirSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {horizons,netFactor} from "../../src/ml/features.js";

export const checksum=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export const due=(date,h)=>{
  const d=new Date(date+"T00:00:00.000Z");
  d.setUTCFullYear(d.getUTCFullYear()+h);
  if(d.getUTCDate()!==Number(date.slice(-2)))d.setUTCDate(0);
  return d.toISOString().slice(0,10);
};
export function writeOnce(dir,body) {
  const data={...body,sha256:checksum(body)};
  mkdirSync(dir,{recursive:true});
  writeFileSync(new URL(body.date+".json",dir),JSON.stringify(data,null,1)+"\n",{flag:"wx"});
  return data;
}
export function verify(snapshot) {
  const {sha256,...body}=snapshot;
  assert.equal(checksum(body),sha256,"Se modificó una cohorte prospectiva");
  assert(body.fetchedAt<=body.createdAt&&body.date===body.createdAt.slice(0,10));
  assert(body.benchmarks["AMEX:SPY"].price>0);
  for(const h of horizons) {
    for(const group of ["all","smid"]){
      const s=body.cohorts[h][group];
      assert(s.n>=20&&s.matures===due(body.date,h));
      for(const key of ["ml2","ml3","ml5","dynamic","fixed","balanced"]){
        const a=s[key];
        assert(a.length===20&&new Set(a).size===20);
        for(const sym of a) {
          const row=body.securities[sym],p=row.model[h].p;
          assert(row.price>0&&p[0]>=p[1]&&p[1]>=p[2]&&p[3]>=p[4]&&p.every(x=>x>=0&&x<=1));
          if(group==="smid")assert(["small","mid"].includes(row.size));
        }
      }
      assert(s.weights.length===20&&s.weights.every(w=>w>=0&&w<=.075001));
      assert(Math.abs(s.weights.reduce((s,v)=>s+v,0)+s.cash-1)<1e-5&&s.cash>=.09999);
    }
  }
  return body;
}
// Un cierre bruto posterior no sirve para puntuar. Se necesitan series o documentos
// con dividendos, canjes, desdoblamientos, bajas y divisa para TODAS las posiciones.
export function resolvePortfolio(snap,h,group,resolution,asOf) {
  const cohort=snap.cohorts[h][group];
  if(cohort.matures>asOf||!resolution)return null;
  assert.equal(resolution.snapshot,snap.sha256);
  assert.equal(resolution.matures,cohort.matures);
  assert(resolution.reviewedAt>=cohort.matures&&resolution.reviewedAt<=asOf);
  function multiple(sym) {
    const out=resolution.outcomes[sym];
    if(!out||!(Number.isFinite(out.multipleUSD)&&out.multipleUSD>=0)||!out.source||!out.adjusted)return null;
    return out.multipleUSD;
  }
  const result={};
  for(const k of ["ml2","ml3","ml5","fixed","dynamic","balanced","robust"]){
    const list=cohort[k==="robust"?"ml2":k],m=list.map(multiple);
    if(m.includes(null))return null;
    result[k]=m.reduce((s,x,j)=>s+netFactor*x*(k==="robust"?cohort.weights[j]:.05),k==="robust"?cohort.cash:0);
  }
  const spy=multiple("AMEX:SPY");
  if(spy===null)return null;
  result.spy=spy*netFactor;
  result.events=[2,3,5].map((goal,j)=>{
    const list=cohort["ml"+goal];
    const y=list.map(sym=>+(multiple(sym)>=goal));
    return {target:goal,actual:y.reduce((s,v)=>s+v,0)/20,
      brier:list.reduce((s,sym,i)=>s+(snap.securities[sym].model[h].p[j]-y[i])**2,0)/20};
  });
  return result;
}
export function registry(dir=new URL("../../data/predictions/ml/",import.meta.url),today=new Date().toISOString().slice(0,10)) {
  if(!existsSync(dir))return [];
  return readdirSync(dir).filter(f=>/^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse().map(f=>{
    const s=JSON.parse(readFileSync(new URL(f,dir),"utf8"));
    verify(s);
    assert.equal(f,s.date+".json");
    const data={date:s.date,createdAt:s.createdAt,fetchedAt:s.fetchedAt,version:s.version,sha256:s.sha256,
      count:Object.keys(s.securities).length,missing:s.missingFx,cohorts:{}};
    for(const h of horizons){
      const file=new URL("resolved/"+s.date+"-"+h+".json",dir);
      const res=existsSync(file)?JSON.parse(readFileSync(file,"utf8")):null;
      const result={};
      for(const g of ["all","smid"]){
        const t=s.cohorts[h][g];
        result[g]={n:t.n,matures:t.matures,resolved:resolvePortfolio(s,h,g,res,today),
          top:[2,3,5].map((v,j)=>t["ml"+v].map(sym=>[sym,s.securities[sym].model[h].p[j]]))};
      }
      data.cohorts[h]=result;
    }
    return data;
  });
}
