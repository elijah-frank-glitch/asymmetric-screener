import React,{useEffect,useState} from "react";
import {sectorCase,sectorInput,sectorLabels} from "../sector.js";
import "./pit.css";
import "../sections/sections.css";
import { Panel } from "../vista/Vista.jsx";
import Strata from "../sections/Strata.jsx";
const fmt=(x,n=2)=>Number.isFinite(x)?x.toLocaleString("es-ES",{minimumFractionDigits:n,maximumFractionDigits:n}):"—";
const pct=x=>fmt(100*x)+"%";
const pp=x=>(x>0?"+":"")+fmt(100*x)+" pp";
// Barras que se comparan entre sí: al tocar una, las demás muestran cuánto le ganan o le pierden
function Bars({series,format=pct}){
 const [at,setAt]=useState(null), base=at!=null?series[at]?.[1]:null, gap=v=>{const d=v-base;return format===pct?pp(d):(d>0?"+":"")+format(d)};
 const max=Math.max(.00001,...series.map(s=>Math.abs(s[1])));
 return <><div className={"pit-bars"+(base!=null?" pick":"")} role="group" aria-label="Toca una barra para comparar las demás con ella" onPointerLeave={e=>e.pointerType!=="touch"&&setAt(null)}>{series.map(([label,value,color],k)=><button type="button" key={label} className={at===k?"on":""} aria-pressed={at===k} onClick={()=>setAt(at===k?null:k)}>
   <span>{label}</span><span><i style={{width:(100*Math.abs(value)/max)+"%","--late":k*.06+"s",background:value<0?"var(--neg)":color||"var(--base)"}}/>{base!=null&&at!==k&&<u style={{left:(100*Math.abs(base)/max)+"%"}}/>}</span><b>{base!=null&&at!==k?gap(value):format(value)}</b>
 </button>)}</div><p className="pit-tip" aria-live="polite">{base!=null?`Diferencia de cada una frente a ${series[at][0]} (${format(base)}).`:"Toca una barra para comparar las demás con ella."}</p></>;
}
export function SectorCard({D,i,H}){
 const s=sectorCase(sectorInput(D,i),H);
 if(!s)return null;
 return <section className="box pit">
   <h4>{s.title} · contraste a {fmt(H,H%1?1:0)} años</h4>
   {s.values&&<Bars format={v=>fmt(v)+"×"} series={[["Bajista",s.values[0],"var(--bear)"],["Central",s.values[1]],["Alcista",s.values[2],"var(--bull)"]]}/>}
   {s.required!=null&&<strong>USD {fmt(s.required/1e6,1)} millones para alcanzar 2×</strong>}
   <p>{s.note}</p>
   <small>Modelo sectorial experimental. No cambia el ranking ni autoriza una compra. Los escenarios son supuestos independientes.</small>
 </section>;
}
export default function PitResearch(){
 const [data,set]=useState(null);
 useEffect(()=>{let active=true;fetch("/pit-study.json",{cache:"no-cache"}).then(r=>r.json()).then(d=>{if(active)set(d)}).catch(()=>{if(active)set(false)});return()=>{active=false}},[]);
 return data?<Study data={data}/>:<div className="box">{data===false?"No se pudo abrir el estudio de miembros históricos.":"Cargando las carteras históricas…"}</div>;
}
const names={fixed:"Pesos fijos",rules:"Reglas de negocio",learned:"Adaptativo",sector:"Adaptativo + sector",adn:"ADN"};
export function Study({data}){
 const [h,choose]=useState(5),[event,select]=useState("double"),[scope,group]=useState("top");
 const {periods,summary,spy,calibration,sectors,survivors,noBest,equal}=data.byHorizon[h];
 const a=summary.learned,b=summary.fixed.comparison,r=summary.rules.comparison,c=calibration[event][scope];
 const dates=periods.length;
 const selectGroup=(items,v,fn)=><div className="chips">{items.map(([i,label])=><button key={i} className={i===v?"chip on":"chip"} aria-pressed={i===v} onClick={()=>fn(i)}>{label}</button>)}</div>;
 return <div className="pit">
   <Panel id="pit.strata" title="Estratos: cada abril, una capa" note={h===1?"A 1 año":"A "+h+" años"}><Strata key={h} periods={periods} h={h}/></Panel>
   <section className="box proof">
    <div className="proof-head"><h3>¿Mejora el modelo al adaptar los pesos?</h3>{selectGroup([[1,"1 año"],[3,"3 años"],[5,"5 años"]],h,choose)}</div>
    <p>Miembros del S&P 500 de cada abril · {periods[0].year}–{periods.at(-1).year} · {dates} carteras de 20 acciones a partes iguales.</p>
    <div className="proof-rates">
     <div className="proof-rate">Retorno anualizado<b>{pct(a.annual)}</b><small>{a.doubles} de {dates} carteras duplicaron el capital</small></div>
     <div className="proof-rate">Frente a pesos fijos<b>{pp(b.diff)}</b><small>Ganó en {b.wins} · Empató en {b.ties} · Perdió en {dates-b.ties-b.wins}</small></div>
     <div className="proof-rate">Aporte del aprendizaje<b>{pp(r.diff)}</b><small>Coinciden {fmt(summary.rules.common,1)} de 20 acciones con las reglas, en promedio</small></div>
    </div>
    <p><b>Sin evidencia suficiente de mejora.</b> {b.ci?"Intervalo exploratorio del 95% frente a pesos fijos de "+pp(b.ci[0])+" a "+pp(b.ci[1])+". Remuestreo de bloques de "+b.block+" años.":"Las ventanas se solapan y no alcanzan tres bloques completos para estimar un intervalo fiable."}</p>
    <Bars series={[["SPY",spy,"var(--muted)"],["Todas las elegibles",equal,"var(--muted)"],...Object.entries(names).map(([k,v])=>[v,summary[k].annual,k==="learned"?"var(--accent)":null])]}/>
    <p className="small">La media geométrica anualizada resume compras en fechas distintas. Se reinvierten dividendos hasta la venta. Se omiten costes e impuestos. SPY sirve de referencia externa. Las elegibles comparten filtros y política de salida.</p>
    <details><summary>¿Cambió el aprendizaje las posiciones?</summary>
      <p>Los pesos iniciales aprendidos se separaron hasta {fmt(100*Math.max(...periods.map(p=>p.weightChange)))} puntos porcentuales del 20% uniforme. El cambio absoluto medio en el score fue de {fmt(periods.reduce((t,p)=>t+p.deltaScore,0)/dates,3)} puntos sobre 100, promediando cada fecha por igual.</p>
      <div className="pit-table"><table className="simple"><thead><tr><th>Modelo</th><th>5 acciones</th><th>10 acciones</th><th>20 acciones</th></tr></thead><tbody>
       {["fixed","rules","learned"].map(k=><tr key={k}><td>{names[k]}</td><td>{pct(summary[k].five)}</td><td>{pct(summary[k].ten)}</td><td>{pct(summary[k].annual)}</td></tr>)}
      </tbody></table></div>
      <p>Rendimiento anualizado con ponderación igual. Las tres concentraciones son pruebas de sensibilidad y comparten las fechas de evaluación.</p>
    </details>
    <details><summary>Ver controles y selecciones por fecha</summary>
      <p>Pesos fijos asigna un 20% a cada modelo. Reglas de negocio aplica los ajustes de escenario y cobertura. Adaptativo añade el aprendizaje con cohortes vencidas antes de comprar. ADN usa su criterio de crecimiento logarítmico sobre las mismas candidatas.</p>
      <div className="pit-table"><table className="simple"><thead><tr><th>Entrada</th>{Object.values(names).map(n=><th key={n}>{n}</th>)}<th>SPY</th></tr></thead><tbody>{periods.map(p=><tr key={p.year}><td>{p.year}</td>{Object.keys(names).map(k=><td key={k}>{fmt(p[k].m)}×</td>)}<td>{fmt(p.spy)}×</td></tr>)}</tbody></table></div>
      {periods.map(p=><details key={p.year}><summary>{p.year} · {p.eligible} elegibles · {p.learned.early} salidas anticipadas</summary><p>Entrenado con entradas de {p.training.join(", ")}. Cambios de orden frente a las reglas entre las 20 posiciones · {p.changedOrder}.</p>{Object.entries(names).map(([k,n])=><p key={k}><b>{n}</b> · {p[k].tickers.join(", ")}</p>)}</details>)}
    </details>
   </section>
   <section className="box proof">
    <h3>¿Qué ocurre al eliminar las salidas?</h3>
    <Bars series={[["Universo de la fecha",a.annual,"var(--accent)"],["Solo miembros de 2026",survivors,"var(--warn)"],["Sin la mejor acción",noBest],["Salidas con pérdida total",a.stress,"var(--bear)"]]}/>
    <p>El estudio conserva {a.exits} salidas anticipadas entre {dates*20} posiciones. Al salir del índice se vende al último cierre disponible y se conserva efectivo sin rendimiento. Cierres anteriores al previsto · {a.gaps}.</p>
    <p className="small">La segunda barra introduce deliberadamente información futura al filtrar por miembros de abril de 2026. La última simula una pérdida total en cada salida. Una exclusión puede deberse a una adquisición.</p>
   </section>
   <section className="box proof">
    <div className="proof-head"><h3>Probabilidades frente a resultados</h3>{selectGroup([["double","Duplicar"],["loss","Perder"]],event,select)}</div>
    {selectGroup([["top","Top 20"],["all","Todas las elegibles"]],scope,group)}
    <Bars series={[["Estimada",c.raw],["Recalibrada",c.cal,"var(--warn)"],["Observada",c.observed,"var(--accent)"]]}/>
    <p>{Math.round(c.observed*c.n)} de {c.n} selecciones {event==="double"?"alcanzaron al menos 2×":"terminaron en pérdida"}. Una empresa puede repetirse entre fechas.</p>
    <h4>Error de Brier · menor es mejor</h4>
    <Bars format={v=>fmt(v,4)} series={[["Frecuencia previa",c.scores.base,"var(--muted)"],["Pesos fijos",c.fixed],["Adaptativo",c.scores.raw],["Recalibrado",c.scores.cal,"var(--warn)"]]}/>
    <p>El error es la media de la diferencia al cuadrado entre cada probabilidad y el resultado, que vale 0 o 1. Se recalibra con todas las elegibles de cohortes vencidas, agrupadas por probabilidad original.</p>
    <div className="pit-table"><table className="simple"><thead><tr><th>Rango original</th><th>Casos</th><th>Media original</th><th>Recalibrada</th><th>Observada</th></tr></thead><tbody>
    {c.bins.filter(b=>b.n).map(b=><tr key={b.i}><td>{b.i*20}–{(b.i+1)*20}%</td><td>{b.n}</td><td>{pct(b.raw)}</td><td>{pct(b.cal)}</td><td>{pct(b.observed)}</td></tr>)}</tbody></table></div>
    <small>Cada evento se contrasta por separado. Las tasas recalibradas son diagnósticas y no intervienen en la cartera.</small>
   </section>
   <section className="box proof">
    <h3>¿Aporta valor especializar por industria?</h3>
    <p>Se compara el error absoluto medio del logaritmo del múltiplo central frente al observado. Menor es mejor. El mínimo para tomar logaritmos es 0,02×.</p>
    <div className="pit-table"><table className="simple"><thead><tr><th>Modelo</th><th>Casos</th><th>Referencia</th><th>Sectorial</th></tr></thead><tbody>
     {Object.entries(sectors).map(([k,s])=><tr key={k}><td>{sectorLabels[k]}</td><td>{s.n}</td><td>{fmt(s.base,3)}</td><td>{fmt(s.sector,3)}</td></tr>)}
    </tbody></table></div>
    <small>Se usa el escenario central adaptativo como referencia. En banca, excluida del ranking, se usa 1×. El contraste sectorial modifica la puntuación experimental según la diferencia entre múltiplos centrales. Biotecnología requiere datos por proyecto.</small>
   </section>
   <section className="box proof">
    <details><summary>Ver fuentes, cobertura y limitaciones</summary>
    <p><a href="https://github.com/Johnbrick123/sp500-data/releases/tag/snapshot-2026-12">Precios y composición histórica</a> · <a href="https://www.sec.gov/dera/data/financial-statement-data-sets.html">Estados financieros SEC</a> · <a href="/pit-study.json" download>Descargar estudio</a></p>
    <p>Se calcula la señal en la penúltima sesión de abril y se simula la compra al cierre de la siguiente. Solo se utilizan informes anuales publicados antes de abril. Se conserva una clase por emisor. Algunas acciones se infieren de utilidad y beneficio por acción. Hay pérdidas de cobertura por CIK, campos ausentes y filtros. Es una reconstrucción parcial de empresas grandes estadounidenses, sin validación global ni prospectiva. A diez años falta historial de entrenamiento.</p>
    <div className="pit-table"><table className="simple"><thead><tr><th>Abril</th><th>Miembros</th><th>CIK</th><th>10-K</th><th>Valoradas</th><th>Elegibles</th></tr></thead><tbody>{data.coverage.map(r=><tr key={r.year}>{[r.year,r.members,r.linked,r.filings,r.valued,r.eligible].map((x,j)=><td key={j}>{x}</td>)}</tr>)}</tbody></table></div>
    </details>
   </section>
 </div>;
}
