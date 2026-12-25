import {tails,features,variables} from "./features.js";

export function predict(model,x) {
  if(x.length!==model.median.length)throw new Error("Cambió el esquema de variables");
  const z=x.map((v,j)=>Number.isFinite(v)?v:model.median[j]).concat(x.map(v=>+!Number.isFinite(v)))
    .map((v,j)=>Math.max(-5,Math.min(5,(v-model.mu[j])/model.scale[j])));
  const log=model.beta.map((coefs,i)=>coefs.reduce((v,b,j)=>v+b*z[j],model.bias[i]));
  const max=Math.max(...log),exp=log.map(v=>Math.exp(v-max)),sum=exp.reduce((a,b)=>a+b,0);
  const a=Array(6).fill(0),b=a.slice(),q=z.map(Math.fround);
  model.classes.forEach((k,j)=>{a[k]=exp[j]/sum});
  for(const tree of model.trees) {
    let t=tree[0];
    while(t.length===4)t=tree[q[t[0]]<=t[1]?t[2]:t[3]];
    for(let j=0;j<t.length;j++)b[model.classes[j]]+=t[j]/model.trees.length;
  }
  const raw=a.map((v,j)=>model.mix*.5*(v+b[j])+(1-model.mix)*model.prior[j]);
  const total=raw.reduce((s,v)=>s+v,0),bands=raw.map(v=>v/total);
  const tA=tails(a),tB=tails(b);
  return {bands,p:tails(bands),d:tA.map((v,j)=>Math.abs(v-tB[j])*model.mix)};
}
// Sensibilidad local. Sustituye una variable por la mediana de entrenamiento.
// El resto se mantiene constante. Las diferencias no son aditivas ni causales.
export function explain(model,D,i,j) {
  const x=features(D,i),base=predict(model,x).p[j];
  return variables.map((label,k)=>{
    const v=x.slice();
    v[k]=model.median[k];
    return {label,missing:x[k]==null,change:base-predict(model,v).p[j]};
  }).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
}
