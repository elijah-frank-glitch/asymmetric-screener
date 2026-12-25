// Se congelan también los controles y los casos de baja confianza, sin sustituir
// después un ticker que desaparezca. Las marcas iniciales son solo de referencia.
import {existsSync,readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {loadData} from "../load-node.mjs";
import {BENCHMARKS,fetchCloses,fetchFx,sig,predictionsDir} from "../tv-prices.mjs";
import {liveRows,order,sizeMatch,withFiscal} from "../../src/ml/live.js";
import {horizons,targets} from "../../src/ml/features.js";
import {riskScore,robustWeights} from "../../src/ml/robust.js";
import {adaptiveContext,adaptiveEvaluation,adaptivePreset} from "../../src/adaptive.js";
import {companyInputs,computeQuality,DEFAULT_FILTERS} from "../../src/engine.js";
import {due,verify,checksum,writeOnce} from "./registry.mjs";
const root=new URL("../../",import.meta.url);
const byScore=k=>(a,b)=>b[k]-a[k]||order(a,b,0);
const precise=x=>+x.toFixed(8);
export async function freeze() {
  const now=new Date(),date=now.toISOString().slice(0,10);
  const dir=new URL("ml/",predictionsDir(root));
  if(existsSync(new URL(date+".json",dir))){
    console.log("Cohorte ML ya cerrada",date);
    return;
  }
  const ml=JSON.parse(readFileSync(new URL("public/data/ml.json",root),"utf8"));
  const raw=loadData(),D=withFiscal(raw.D,ml.fiscal);
  assert.equal(raw.meta.builtAt,ml.builtAt);
  const age=now-Date.parse(ml.fetchedAt);
  assert(age>=0&&age<=86400000,"Hace falta una descarga del universo de las últimas 24 horas");
  const cohorts={},securities={},quality=computeQuality(D);
  for(const h of horizons){
    const rows=liveRows(D,ml,h);
    const context=adaptiveContext(D,h),fixed={...context,fixed:true};
    for(const r of rows){
      const c=companyInputs(D,r.i,quality[r.i]);
      const model=ctx=>adaptiveEvaluation(D,r.i,c,h,adaptivePreset.params,ctx).score;
      r.fixed=model(fixed); r.dynamic=model(context); r.balanced=riskScore(r.p);
      assert(Number.isFinite(r.fixed)&&Number.isFinite(r.dynamic));
    }
    const guards=cohorts[h]={};
    for(const group of ["all","smid"]){
      const eligible=rows.filter(r=>sizeMatch(r.size,group));
      const subset=guards[group]={matures:due(date,h),n:eligible.length};
      const freezeList=(k,comp)=>{
        const top=eligible.slice().sort(comp).slice(0,20);
        subset[k]=top.map(r=>r.sym);
        for(const r of top){
          const i=r.i;
          const store=securities[r.sym]??={isin:raw.core.isin[i]||null,currency:raw.core.cur[i],price:D.cols.price[i],
            country:r.country,size:r.size,cap:D.cols.mcap[i],fy:ml.fiscal[i]?.[0]??null,model:{}};
          store.model[h]={p:r.p,d:r.d,fixed:precise(r.fixed),dynamic:precise(r.dynamic)};
        }
        return top;
      };
      targets.forEach((g,j)=>{
        const top=freezeList("ml"+g,(a,b)=>order(a,b,j));
        if(j===0){
          const {weights,cash}=robustWeights(top);
          subset.weights=weights.map(precise);subset.cash=precise(cash);
        }
      });
      for(const k of ["balanced","fixed","dynamic"])freezeList(k,byScore(k));
    }
  }
  const marks=await fetchCloses([...Object.keys(securities),...BENCHMARKS.map(b=>b.sym)]);
  const benchmarks={};
  for(const b of BENCHMARKS){
    const l=marks[b.sym];
    benchmarks[b.sym]={price:l?.close??null,currency:l?.currency||"USD"};
  }
  for(const [sym,r] of Object.entries(securities)){
    if(marks[sym]){
      r.price=marks[sym].close;
      r.currency=marks[sym].currency??r.currency;
      r.basis="quote";
    }else r.basis="universe";
  }
  const {fx,missing}=await fetchFx(["USD",...Object.values(securities).map(s=>s.currency)]);
  const createdAt=new Date().toISOString();
  assert.equal(createdAt.slice(0,10),date,"Repita después del cambio de día UTC");
  const body={version:ml.version,date,createdAt,fetchedAt:ml.fetchedAt,modelHash:ml.modelHash,
    universeHash:checksum(ml.rows),study:ml.study,filters:DEFAULT_FILTERS,feeEachSide:.0025,cohorts,benchmarks,
    fx:Object.fromEntries(Object.entries(fx).map(([k,v])=>[k,sig(v)])),missingFx:missing,securities};
  verify({...body,sha256:checksum(body)});
  const frozen=writeOnce(dir,body);
  console.log(date,"ML ·",Object.keys(securities).length,"símbolos · divisas sin marca",missing,"·",frozen.sha256);
  return frozen;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await freeze();
