// Reconstruye evidencia transversal con el panel local. No descarga datos
// ni reescribe las predicciones históricas. El histórico no incluye SIC fiable.
import {readFileSync, writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {METRICS} from './metrics.mjs';
import {expertFactors, profile, profiles, experts} from '../src/learning.js';
import {percentileRanks} from '../src/model.js';
const panel=JSON.parse(gunzipSync(readFileSync(new URL('../data/backtest/panel.json.gz',import.meta.url))));
const dirs=Object.fromEntries(METRICS.map(m=>[m.id,m.better||1]));
const evidence={builtAt:panel.builtAt,experts,byHorizon:{}};
function rho(a,b) {
  const x=percentileRanks(a,1), y=percentileRanks(b,1);
  let xx=0,yy=0,xy=0;
  for(let i=0;i<x.length;i++){
    const u=x[i]-0.5,v=y[i]-0.5;
    xx+=u*u; yy+=v*v; xy+=u*v;
  }
  return xx*yy ? +(xy/Math.sqrt(xx*yy)).toFixed(6) : 0;
}
for(const date of panel.dates) {
  const C=panel.snapshots[date].cols, n=C.mcap.length;
  const ids=C.mcap.map((_,i)=>i).filter(i=>C.mcap[i]>=1e8 && C.liq_usd[i]>=1e5 && C.revenue[i]>1e6);
  const factor=expertFactors({cols:C,n,dirs});
  for(const h of panel.horizons) {
    if(panel.partial[date][h] || !panel.fwd[date][h]) continue;
    const ret=panel.fwd[date][h], dl=new Set(panel.delisted?.[date]?.[h]||[]);
    const groups=profiles.map((_,k)=>{
      const ix=ids.filter(i=>profile(C,i)===k && Number.isFinite(ret[i])&&!dl.has(i));
      if(ix.length<30) return null;
      const outcomes=ix.map(i=>ret[i]);
      return {n:ix.length,rho:factor.map(f=>rho(ix.map(i=>f.score[i]),outcomes))};
    });
    (evidence.byHorizon[h]??=[]).push({date,groups});
  }
}
writeFileSync(new URL('../src/expert-evidence.json',import.meta.url),JSON.stringify(evidence)+'\n');
for(const [h,ys] of Object.entries(evidence.byHorizon)) console.log(h,ys.length,ys[0].date,ys.at(-1).date,ys.flatMap(y=>y.groups).reduce((s,x)=>s+(x?.n||0),0));
