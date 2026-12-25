// Optimización por gradiente proyectado. La matriz de riesgo es la suma de
// componentes semidefinidas positivas. Una pareja sin historial conserva el
// riesgo de mercado y de industria. Nunca se usa correlación cero como relleno.
export const limits={issuer:.075,industry:.225,reserve:.10};
export const riskScore=([two,three,five,loss,half])=>two+.5*three+.25*five-loss-.5*half;
const sum=a=>a.reduce((s,x)=>s+x,0);
const clip=(x,cap)=>Math.max(0,Math.min(cap,x));
function groupsOf(rows) {
  const groups=new Map();
  rows.forEach((r,i)=>{
    const key=r.sector??"unknown";
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i);
  });
  return [...groups.values()];
}
// Proyección euclídea al presupuesto con topes disjuntos. La solución por
// industria saturada no depende del multiplicador del presupuesto global.
function project(v,groups,budget,each,group) {
  const threshold=(a,cap)=>{
    let lo=Math.min(...a)-each,hi=Math.max(...a);
    for(let it=0;it<34;it++) {
      const mid=(lo+hi)/2;
      if(a.reduce((s,x)=>s+clip(x-mid,each),0)>cap)lo=mid;
      else hi=mid;
    }
    return hi;
  };
  const floors=Array(v.length).fill(-Infinity);
  for(const g of groups)if(g.length*each>group){
    const t=threshold(g.map(i=>v[i]),group);
    for(const i of g)floors[i]=t;
  }
  let lo=Math.min(...v)-each,hi=Math.max(...v);
  for(let it=0;it<36;it++) {
    const mid=(lo+hi)/2;
    if(v.reduce((s,x,i)=>s+clip(x-Math.max(mid,floors[i]),each),0)>budget)lo=mid;
    else hi=mid;
  }
  return v.map((x,i)=>clip(x-Math.max(hi,floors[i]),each));
}
export function robustWeights(rows,pairs=[],caps=limits) {
  const n=rows.length;
  if(!n)return {weights:[],cash:1,shockLoss:0,observed:0};
  const groups=groupsOf(rows);
  const budget=Math.min(1-caps.reserve,sum(groups.map(g=>Math.min(caps.industry,g.length*caps.issuer))));
  const vol=rows.map(({p,d})=>.2+.4*p[3]+.55*p[4]+.2*d[3]);
  const joint=rows.map(({p})=>.5+.35*p[3]+.15*p[4]);
  const edge=rows.map(({p,d})=>riskScore(p)-.5*d[0]-.25*d[1]-.125*d[2]-.5*d[3]-.25*d[4]);
  const Q=rows.map((x,i)=>rows.map((y,j)=>{
    const prior=i===j?1:x.sector===y.sector?.65:.4;
    return (i===j?4:0)+2*prior*vol[i]*vol[j]+1.2*joint[i]*joint[j];
  }));
  let observed=0;
  for(const {i,j,r,n:months} of pairs) {
    if(!Number.isFinite(r)||months<24||i===j||!rows[i]||!rows[j])continue;
    observed++;
    const penalty=2*Math.max(0,r-.25)*months/(months+36);
    Q[i][i]+=penalty; Q[j][j]+=penalty; Q[i][j]+=penalty; Q[j][i]+=penalty;
  }
  const step=1/Math.max(...Q.map(sum));
  let w=Array(n).fill(budget/n);
  for(let iter=0;iter<160;iter++){
    const v=w.map((x,i)=>x+step*(edge[i]-Q[i].reduce((s,q,j)=>s+q*w[j],0)));
    const next=project(v,groups,budget,caps.issuer,caps.industry);
    const delta=Math.max(...w.map((v,i)=>Math.abs(v-next[i])));
    w=next;
    if(delta<1e-9)break;
  }
  return {weights:w,cash:Math.max(0,1-sum(w)),shockLoss:sum(w.map((x,i)=>x*joint[i])),observed};
}
