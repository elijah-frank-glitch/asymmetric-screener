import {sizeOf} from "./features.js";
const scale=1e6;
export const pack=({p,d})=>[...p,...d].map(x=>Math.round(x*scale));
export const unpack=row=>({p:row.slice(0,5).map(x=>x/scale),d:row.slice(5,10).map(x=>x/scale)});
export const order=(a,b,j)=>b.p[j]-a.p[j]||(a.sym<b.sym?-1:a.sym>b.sym?1:0);
export function region(D,i) {
  const c=D.countries[D.country[i]],e=D.exchanges[D.exchange[i]];
  if(c==="United States"&&["NYSE","NASDAQ","AMEX"].includes(e))return "US";
  if(c==="China"&&["SSE","SZSE"].includes(e))return "CN";
  if(c==="India"&&e==="NSE")return "IN";
  return "other";
}
export function liveRows(D,ml,h) {
  if(!ml)return [];
  return ml.rows.map(([i,sym,...forecasts])=>{
    if(D.sym[i]!==sym)throw new Error("Diferentes cortes de mercado");
    const a=forecasts[({1:0,3:1,5:2})[h]];
    return {i,sym,...unpack(a),size:sizeOf(D.cols.mcap[i]),sector:D.industry[i],country:D.countries[D.country[i]],market:region(D,i)};
  });
}
export function unpackDetail(ml,i,h) {
  const row=ml?.rows?.find(r=>r[0]===i);
  return row?unpack(row[({1:2,3:3,5:4})[h]]):null;
}
export const sizeMatch=(s,chosen)=>chosen==="all"||s===chosen||chosen==="smid"&&(s==="small"||s==="mid");

// Solo ML y sus controles en el registro prospectivo utilizan la sustitución.
// Los filtros de calidad también se aplican sobre esta misma base.
export function withFiscal(D,fiscal) {
  const cols={...D.cols,fcf_m:D.cols.fcf_m.slice(),fcf_yield:D.cols.fcf_yield.slice()};
  for(const [i,[,margin,yieldPct]] of Object.entries(fiscal??{})) {
    if(Number.isFinite(cols.fcf_m[i]))continue;
    cols.fcf_m[i]=margin;
    cols.fcf_yield[i]=yieldPct;
  }
  return {...D,cols,fiscal};
}
export function fiscalInput(C,end,fetchedAt) {
  const result={},today=new Date(fetchedAt),since=new Date(today);
  since.setUTCMonth(since.getUTCMonth()-15);
  for(let i=0;i<C.mcap.length;i++) {
    if(Number.isFinite(C.fcf_m[i])||!Number.isFinite(C.fcf_fy[i])||!Number.isFinite(C.fcf_m_fy[i])||
      !(C.revenue_fy[i]>1e6&&C.mcap[i]>=1e8)||!(end[i]*1000<=today&&end[i]*1000>=since))continue;
    const m=100*C.fcf_fy[i]/C.revenue_fy[i];
    if(Math.abs(m-C.fcf_m_fy[i])>Math.max(.5,Math.abs(m)*.05))continue;
    result[i]=[new Date(end[i]*1000).toISOString().slice(0,10),+m.toPrecision(5),+(100*C.fcf_fy[i]/C.mcap[i]).toPrecision(5)];
  }
  return result;
}
