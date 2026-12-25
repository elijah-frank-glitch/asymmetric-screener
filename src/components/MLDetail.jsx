import React,{useState,useMemo} from "react";
import {horizons,targets,bandNames} from "../ml/features.js";
import {region,unpackDetail,withFiscal} from "../ml/live.js";
import {calibrated} from "../ml/calibrate.js";
import {explain} from "../ml/inference.js";
import {useResearch,useFile,originNames,duration,pts,pct,num} from "../ml/research.js";
import {Choice} from "./MLStudy.jsx";
import {companyInputs,confidence,DEFAULT_FILTERS} from "../engine.js";
import {reviewFlags} from "../adaptive.js";

function Events({risk,ml}){
  if(!risk)return <div className="ml-note">Sin cobertura individual de insolvencia y dilución SEC. Solo se estiman para emisores estadounidenses con informe anual comparable.</div>;
  const url="https://www.sec.gov/Archives/edgar/data/"+risk.cik+"/"+risk.adsh.replaceAll("-","")+"/"+risk.adsh+"-index.htm";
  return <div className="ml-eventbox">
    <h4>Alertas independientes · {ml.riskDate} al {ml.riskEnd}</h4>
    {risk.reported?<p className="ml-caution">Se registró un 8-K con apartado 1.03 el {risk.reported}. Revisa el hecho comunicado.</p>:<div className="ml-facts">
      <span>Primer 8-K concursal o intervención<b>{pct(risk.bankruptcy,2)}</b></span>
      <span>Acciones medias +20 % o más<b>{pct(risk.dilution,2)}</b></span>
    </div>}
    <p>Estimaciones fijadas al comienzo de este periodo anual. La segunda requiere un informe posterior comparable. Un aumento de acciones puede incluir adquisiciones. Fuente <a target="_blank" rel="noreferrer" href={url}>10-K del {risk.filed.slice(0,4)}-{risk.filed.slice(4,6)}-{risk.filed.slice(6)}</a>. El registro de 8-K llega al {ml.riskCoverage}.</p>
  </div>;
}
function DriverChart({D,i,ml,h,j}) {
  const {data,error}=useFile("/data/ml-model.json",ml.builtAt);
  const drivers=useMemo(()=>data?.version===ml.version?explain(data.models[h],withFiscal(D,ml.fiscal),i,j):null,[data,ml,h,j,D,i]);
  if(!drivers)return <p>{error?"No se pudo comprobar el modelo.":"Calculando la sensibilidad…"}</p>;
  const max=Math.max(.001,...drivers.map(a=>Math.abs(a.change)));
  return <div className="ml-drivers">
    {drivers.slice(0,6).map(({label,missing,change})=><div key={label}>
      <span>{label}{missing?" · ausente":""}</span>
      <div><i style={{width:Math.abs(change)/max*50+"%",background:change>=0?"var(--accent)":"var(--neg)",[change>=0?"left":"right"]:"50%"}}/></div>
      <b>{pts(change)}</b>
    </div>)}
    <p>Cambio en la probabilidad de {targets[j]}× frente a sustituir esa variable por su mediana de entrenamiento. Si falta, se mide el efecto de esa ausencia. Las barras no se suman ni prueban causalidad.</p>
  </div>;
}
function Excluded({D,i,ml}) {
  const data=withFiscal(D,ml.fiscal),c=companyInputs(data,i,0),f=DEFAULT_FILTERS;
  const reasons=reviewFlags(c);
  if(!D.common[i])reasons.push("Instrumento fuera de las acciones ordinarias.");
  if(!(c.mcap>=f.mcapMin))reasons.push("Capitalización inferior a 100 millones de USD o ausente.");
  if(!(c.liq_usd>=f.liqMin))reasons.push("Liquidez diaria inferior a 100.000 USD o ausente.");
  if(!(c.revenue>1e6))reasons.push("Ingresos de hasta 1 millón de USD o ausentes.");
  if(c.conf<f.confMin)reasons.push(...confidence(data,i).why);
  if(!reasons.length)reasons.push("Fuera de la población de análisis.");
  return <><h3>Sin pronóstico ML</h3><ul>{reasons.map(m=><li key={m}>{m}</li>)}</ul></>;
}
export default function MLDetail({D,meta,i,settings}) {
  const {ml,study,error}=useResearch(meta);
  const [h,setH]=useState(settings?.h??5),[j,setJ]=useState(settings?.j??0);
  const market=region(D,i);
  if(error||!ml||!study)return <div id="ml-detail" className="ml-panel">{error??"Cargando probabilidades…"}</div>;
  const value=unpackDetail(ml,i,h),historical=study.results[[market,"all",h].join("-")]?.reliability[j];
  const p=value?.p??[];
  const adj=value?calibrated(study,market,h,value.p):[];
  const bands=[p[4],p[3]-p[4],1-p[0]-p[3],p[0]-p[1],p[1]-p[2],p[2]];
  return <section id="ml-detail" className="ml-panel ml-detail">
    <div className="ml-cap">MODELO PROBABILÍSTICO EXPERIMENTAL · {originNames[market]}</div>
    {!!value?<>
      <div className="ml-row"><h3>Probabilidad de terminar en {targets[j]}× o más</h3>
        <Choice title="Objetivo de esta empresa" choices={targets.map((v,k)=>[k,v+"×"])} value={j} set={setJ}/>
      </div>
      <div className="ml-split">
        <div>
          <div className="ml-scroll"><table className="ml-table compact">
            <thead><tr><th>Plazo</th><th>≥2×</th><th>≥3×</th><th>≥5×</th><th>Pérdida</th><th>Perder &gt;50 %</th></tr></thead>
            <tbody>{horizons.map(y=>{
              const {p}=unpackDetail(ml,i,y);
              return <tr className={h===y?"active":""} key={y} onClick={()=>setH(y)}>
                <td><button className="ml-link" aria-pressed={h===y} onClick={()=>setH(y)}>{duration(y)}</button></td>
                {p.map((v,k)=><td key={k} className={k===j?"ml-good":k>=3?"ml-bad":""}>{pct(v,v<.01?2:1)}</td>)}
              </tr>
            })}</tbody>
          </table></div>
          <div className="ml-distribution" role="img" aria-label={bands.map((v,k)=>bandNames[k]+" "+pct(v)).join(", ")}>
            {bands.map((v,k)=><i className={"ml-band-"+k} key={k} style={{width:Math.max(0,v*100)+"%"}}/>)}
          </div>
          <div className="ml-labels">{bands.map((b,k)=><span key={k}><i className={"ml-band-"+k}/>{bandNames[k]} <b>{pct(Math.max(0,b))}</b></span>)}</div>
          <div className="ml-note"><b>Corregido con lo que ocurrió: {pct(adj[j])} para {targets[j]}× y {pct(adj[3])} de perder dinero.</b> La tabla muestra la salida directa del modelo ({pct(p[j])}), que en las pruebas resultó demasiado optimista en los valores altos.</div>
          <p>Distribución terminal en USD a {duration(h)}. Perder más del 50 % al vencimiento es una aproximación al daño de capital. La pérdida puede ser reversible.</p>
          {ml.fiscal[i]&&<p className="ml-caution">Se utilizó el flujo libre anual del ejercicio cerrado el {ml.fiscal[i][0]} por falta de la cifra móvil de doce meses.</p>}
        </div>
        <div>
          <h4>Variables que más influyen · {duration(h)}</h4>
          <DriverChart D={D} i={i} ml={ml} h={h} j={j}/>
          <p>Los dos clasificadores difieren en {pts(Math.abs(value.d[j])).replace("+","")} para {targets[j]}×. Esta diferencia mide desacuerdo, sin equivaler a un intervalo de confianza.</p>
        </div>
      </div>
      <div className="ml-note">{historical?
        <>Referencia del mercado para {duration(h)} · {num(historical.n)} observaciones fuera de muestra · pronóstico medio {pct(historical.forecast)} frente a {pct(historical.actual)} observado. {market==="US"?"La referencia es el S&P 500 histórico.":market==="IN"?"Panel limitado con supervivencia residual.":"Solo acciones A."} El resultado individual sigue siendo incierto.</>:
        <>Mercado sin prueba local. Esta estimación extrapola relaciones aprendidas en el S&P 500 y las acciones A de China.</>}</div>
    </>:<Excluded D={D} i={i} ml={ml}/>}
    <Events risk={ml.risk[i]} ml={ml}/>
  </section>;
}
