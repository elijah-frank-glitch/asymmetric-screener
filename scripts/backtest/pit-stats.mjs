import assert from "node:assert/strict";
export const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
export const annual=(multiples,h)=>Math.exp(mean(multiples.map(Math.log))/h)-1;
export const matured=(years,y,h)=>years.filter(o=>o.year+h<y);
export const prob=(ev,fn)=>ev.outcomes.reduce((s,[w,m])=>s+(fn(m)?w:0),0);
export const bucket=p=>Math.min(4,Math.floor(5*p));
export function forecast(samples) {
 const n=samples.length;
 if(!n) return null;
 const rate=(samples.reduce((sum,x)=>sum+x.y,0)+1)/(n+2);
 const bins=Array.from({length:5},(_,i)=>{
   const b=samples.filter(x=>bucket(x.raw)===i);
   return (b.reduce((s,x)=>s+x.y,0)+50*rate)/(b.length+50);
 });
 return raw=>({raw,base:rate,cal:bins[bucket(raw)]});
}
export function reliability(a) {
 if(!a.length)return null;
 const metric=(k,b)=>mean(b.map(x=>(x[k]-x.y)**2));
 const scores=Object.fromEntries(["raw","base","cal"].map(k=>[k,metric(k,a)]));
 const bins=Array.from({length:5},(_,i)=>{
   const b=a.filter(x=>bucket(x.raw)===i);
   return {i,n:b.length,observed:mean(b.map(x=>x.y)),raw:mean(b.map(x=>x.raw)),cal:mean(b.map(x=>x.cal))};
 });
 return {n:a.length,observed:mean(a.map(x=>x.y)),raw:mean(a.map(x=>x.raw)),cal:mean(a.map(x=>x.cal)),scores,bins};
}
// Circular paired block bootstrap. Blocks preserve horizon overlap. Short records
// are deliberately not given an inferential interval. Even longer runs are exploratory.
export function paired(A,B,h) {
 assert(A.length&&A.length===B.length);
 const diff=annual(A,h)-annual(B,h);
 const wins=A.filter((x,i)=>x>B[i]+1e-10).length;
 const ties=A.filter((x,i)=>Math.abs(x-B[i])<=1e-10).length;
 const block=Math.max(2,h),n=A.length;
 if(n<3*block)return {diff,wins,ties,ci:null,block};
 let seed=73815;
 const vals=[];
 for(let k=0;k<4000;k++){
   const idx=[];
   while(idx.length<n){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const j=Math.floor(seed/4294967296*n);
     for(let l=0;l<block&&idx.length<n;l++)idx.push((j+l)%n);
   }
   vals.push(annual(idx.map(i=>A[i]),h)-annual(idx.map(i=>B[i]),h));
 }
 vals.sort((x,y)=>x-y);
 return {diff,wins,ties,ci:[vals[99],vals[3899]],block};
}
