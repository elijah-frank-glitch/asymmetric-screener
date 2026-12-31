import {useEffect,useState} from "react";
export const defaultsML={h:5,j:0,view:"list",size:"all",country:"",market:"US",studySize:"all",coverage:"",method:"target"};
export function validML(a) {
  const b={...defaultsML};
  if(!a||typeof a!=="object")return b;
  const bands=["all","smid","small","mid","micro","large"];
  for(const [k,v] of Object.entries({h:[1,3,5],j:[0,1,2],view:["list","study","portfolio","track"],size:bands,
    market:["US","CN","IN","USX"],studySize:bands,coverage:["","known","other","US","CN","IN"],method:["target","robust","balanced"]}))
    if(v.includes(a[k]))b[k]=a[k];
  if(typeof a.country==="string"&&a.country.length<80)b.country=a.country;
  return b;
}
const requests=new Map();
export const fileUrl=(path,version)=>path+"?v="+encodeURIComponent(version);
export function getFile(url) {
  if(!requests.has(url))requests.set(url,fetch(url,{cache:"no-cache"}).then(r=>{
    if(!r.ok)throw Error("HTTP "+r.status);
    return r.json();
  }).catch(e=>{requests.delete(url);throw e}));
  return requests.get(url);
}
export function useFile(path,version) {
  const url=path&&fileUrl(path,version);
  const [state,set]=useState(null);
  useEffect(()=>{
    if(!url)return;
    let active=true;
    getFile(url).then(data=>active&&set({url,data})).catch(e=>active&&set({url,error:e.message}));
    return ()=>{active=false};
  },[url]);
  return state?.url===url?state:{};
}
export function useResearch(meta) {
  const a=useFile("/data/ml.json",meta.builtAt),b=useFile("/ml-study.json",meta.ml?.study);
  const ml=a.data,study=b.data;
  const outdated=ml&&(ml.builtAt!==meta.builtAt||ml.version!==meta.ml?.version||ml.modelHash!==meta.ml?.modelHash)||
    study&&(study.spec!==meta.ml?.study||study.modelHash!==meta.ml?.modelHash);
  if(a.error||b.error||outdated)return {error:outdated?"Cambió la versión de datos. Recarga la página.":"Faltan resultados del estudio. Reintenta la descarga."};
  return {ml,study};
}
export const pct=(p,d=1)=>!Number.isFinite(p)?"—":p>0&&p<.0005?"<0,05 %":(p*100).toFixed(d).replace(".",",")+" %";
export const num=n=>n==null?"—":n.toLocaleString("de-DE");
export const dec=(n,d=4)=>n==null?"—":n.toFixed(d).replace(".",",");
export const pts=n=>(n>0?"+":"")+dec(n*100,2)+" pp";
export const duration=h=>h+" "+(h===1?"año":"años");
export const marketNames={US:"S&P 500 histórico",CN:"China · acciones A",IN:"India · muestra NSE",USX:"EE. UU. · fuera del índice"};
export const originNames={US:"EE. UU.",CN:"Acciones A",IN:"India · NSE",other:"Extrapolación"};
export const methods={ml2:"ML · 2×",ml3:"ML · 3×",ml5:"ML · 5×",fixed:"Pesos fijos",dynamic:"Dinámico",balanced:"ML con penalización",robust:"Cartera robusta",spy:"SPY",equal:"Todas por igual"};
export const universeNames={all:"Todos los tamaños",smid:"Small + mid caps",micro:"Micro · 100–300 M",small:"Small · 300 M–2.000 M",mid:"Mid · 2.000–10.000 M",large:"Grandes · ≥10.000 M"};
export const github="https://github.com/elijah-frank-glitch/asymmetric-screener/blob/main/";
