import {registry} from "./registry.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {companyInputs,computeQuality,passesFilters,DEFAULT_FILTERS} from "../../src/engine.js";
import {reviewFlags} from "../../src/adaptive.js";
import {features,horizons,sizeOf,variables} from "../../src/ml/features.js";
import {predict} from "../../src/ml/inference.js";
import {pack,region,withFiscal} from "../../src/ml/live.js";

const root=new URL("../../",import.meta.url);
const artifact=file=>readFileSync(new URL(file,root),"utf8").replaceAll("\r\n","\n");
const SHA=v=>createHash("sha256").update(v).digest("hex");
const trained=artifact("scripts/ml/trained.json");
const model=JSON.parse(trained);
const risks=JSON.parse(artifact("scripts/ml/sec-risk.json"));
const study=JSON.parse(artifact("public/ml-study.json"));
export function publishML(core,meta,out,fiscal) {
  const D=withFiscal({...core,...meta,dirs:Object.fromEntries(meta.catalog.map(m=>[m.id,m.better||1]))},fiscal);
  const counts={micro:0,small:0,mid:0,large:0};
  assert.equal(study.modelHash,SHA(trained));
  assert.deepEqual(model.variables,variables);
  assert.deepEqual(risks.stats.bankruptcy.events,study.risk.bankruptcy.events);
  const ml={version:model.version,modelHash:study.modelHash,study:study.spec,fetchedAt:meta.fetchedAt,builtAt:meta.builtAt,counts,
    rows:[],fiscal,risk:{},riskDate:risks.stats.asOf,riskEnd:risks.stats.through,riskCoverage:risks.stats.coverageTo};
  const countries=new Set(),quality=computeQuality(D);
  for(let i=0;i<D.n;i++) {
    if(region(D,i)==="US"&&D.common[i]&&Object.hasOwn(risks.issuers,D.ticker[i]))ml.risk[i]=risks.issuers[D.ticker[i]];
    if(!passesFilters(D,i,DEFAULT_FILTERS))continue;
    if(reviewFlags(companyInputs(D,i,quality[i])).length||ml.risk[i]?.reported)continue;
    const x=features(D,i);
    const forecasts=horizons.map(h=>{
      const result=predict(model.models[h],x);
      assert(result.p.every(v=>v>=0&&v<=1)&&result.d.every(v=>v>=0&&v<=1));
      return pack(result);
    });
    counts[sizeOf(D.cols.mcap[i])]++;
    countries.add(D.country[i]);
    ml.rows.push([i,D.sym[i],...forecasts]);
  }
  ml.countries=countries.size;
  meta.ml={version:ml.version,study:ml.study,modelHash:ml.modelHash,counts,n:ml.rows.length,countries:ml.countries};
  writeFileSync(new URL("ml-track.json",out),JSON.stringify(registry()));
  writeFileSync(new URL("ml.json",out),JSON.stringify(ml));
  writeFileSync(new URL("ml-model.json",out),trained);
  console.log("ML",ml.version,ml.rows.length,"elegibles",counts,countries.size,"países",Object.keys(ml.risk).length,"riesgos SEC");
}
