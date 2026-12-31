import { ChanceGuide } from "../guide/Guide.jsx";
import React,{useMemo,useState} from "react";
import {fmtUsd} from "../format.js";
import {useResearch,duration,num,pct,originNames,universeNames} from "../ml/research.js";
import {liveRows,order,sizeMatch} from "../ml/live.js";
import {horizons,targets} from "../ml/features.js";
import {countryEs} from "../countries.js";
import {adjusted} from "../ml/calibrate.js";
import {riskScore} from "../ml/robust.js";
import Vista from "../vista/Vista.jsx";
import Peaks from "../sections/Peaks.jsx";
import "../sections/sections.css";
import MLStudy,{Choice,Picker,MLReturns} from "./MLStudy.jsx";
import {MLPortfolio,MLTrack} from "./MLPortfolio.jsx";

const tabs=[["list","Explorador"],["study","Prueba histórica"],["portfolio","Cartera robusta"],["track","Seguimiento"]];
const covers={"":"Todas las coberturas",known:"Mercados con prueba",US:"EE. UU.",CN:"Acciones A",IN:"India · NSE",other:"Extrapolación"};
function Gauge({p,type}) {
  return <div className={"ml-gauge "+type}><div><i style={{width:Math.max(.4,p*100)+"%"}}/></div><b>{pct(p,p<.01?2:1)}</b></div>;
}
function Ranking({D,ml,raw,setRaw,rows,meta,setSel,state,sort,setSort,query,cmpSet,toggleCmp,full}) {
  const [limit,setLimit]=useState(50);
  const {j}=state;
  const grouped=useMemo(()=>[...new Set(rows.filter(r=>r.same[j]).map(r=>originNames[r.market]))],[rows,j]);
  const extras=useMemo(()=>{
    if(query.length<2||rows.length>8)return [];
    const ids=new Set(ml.rows.map(r=>r[0])),q=query.toLowerCase();
    const result=[];
    for(let i=0;i<D.n&&result.length<6;i++)if(!ids.has(i)&&(D.sym[i].toLowerCase().includes(q)||D.name[i].toLowerCase().includes(q)))result.push(i);
    return result;
  },[query,D,rows.length,ml]);
  return <>
    {!!extras.length&&<div className="ml-note">También hay empresas sin pronóstico. Abre su ficha para ver el motivo. {extras.map(i=><button key={i} className="ml-link" onClick={()=>setSel(i)}>{D.sym[i]}</button>)}</div>}
    {!rows.length?<div className="ml-panel">No hay pronósticos que coincidan con estos filtros.</div>:<>
      <div className="ml-listbox">
        <div className="ml-row ml-count">
          <span><b>{num(rows.length)} empresas</b> · {num(rows.filter(r=>r.market==="other").length)} en mercados sin prueba local</span>
          <Choice title="Tipo de probabilidad" choices={[[false,"Ajustada a lo ocurrido"],[true,"Directa del modelo"]]} value={raw} set={setRaw}/>
          <label className="ml-select"><span>Orden</span><select value={sort} onChange={e=>setSort(e.target.value)}>
            <option value="goal">Mayor probabilidad de {targets[j]}×</option><option value="balanced">Retorno y riesgo</option>
            <option value="loss">Menor riesgo de pérdida</option><option value="uncertainty">Menor desacuerdo</option>
            <option value="cap">Mayor capitalización</option></select></label>
        </div>
        {!raw&&sort==="goal"&&rows.some(r=>r.same[j])&&<p className="ml-note">{rows.every(r=>r.same[j])?"En ninguno de estos mercados el modelo":grouped.join(", ")+": el modelo no"} <b>distingue</b> qué empresa llegará a {targets[j]}× en {duration(state.h)}. En las pruebas, la diferencia entre la peor y la mejor fue de menos de un punto o venía de mezclar países. Por eso se muestra la tasa del grupo y se ordena por tamaño. No es un ranking.</p>}
        <div className="ml-scroll">
          <table className="ml-table ml-stocks">
            <thead><tr><th>Empresa</th><th>País · referencia</th><th>Tamaño USD</th>
              {targets.map((t,k)=><th key={k} className={k===j?"ml-good":""}>≥ {t}×</th>)}
              <th>Perder dinero</th><th title="Probabilidad de terminar con menos de la mitad">Perder &gt;50 %</th>
              <th title="Diferencia entre los dos clasificadores en puntos porcentuales">Desacuerdo</th><th>Comparar</th></tr></thead>
            <tbody>{rows.slice(0,limit).map(({i,p,adj,same,d,sym,country,market,size},k)=>{
              const active=cmpSet.has(sym),show=raw?p:adj;
              return <tr key={sym} onClick={()=>setSel(i)}>
                <td><button className="ml-stock" title={D.name[i]} onClick={()=>setSel(i)}><span>{k+1}</span>
                  <span><strong>{D.ticker[i]}</strong> <em>{D.exchanges[D.exchange[i]]}</em><small>{D.name[i]}</small></span>
                </button></td>
                <td><span>{countryEs(country)}</span><small className={market==="other"?"ml-caution":""}>{originNames[market]}{ml.fiscal[i]?" · FY":""}</small></td>
                <td>{fmtUsd(D.cols.mcap[i])}<small>{{micro:"Micro",small:"Small",mid:"Mid",large:"Grande"}[size]}</small></td>
                {show.map((v,t)=><td key={t} title={raw?undefined:(same[t]?"Tasa de todo el grupo. El modelo no distingue entre estas empresas para esta meta. ":"")+"Salida directa del modelo: "+pct(p[t])} className={j===t?"ml-active":""}><Gauge p={v} type={t>2?"loss":t===j?"goal":""}/>{!raw&&same[t]&&t===j&&<small className="ml-caution">igual para el grupo</small>}</td>)}
                <td><span title="Diferencia absoluta, en puntos porcentuales">{(100*d[j]).toFixed(1).replace(".",",")} pp</span></td>
                <td><button className="ml-add" aria-label={(active?"Quitar ":"Comparar ")+sym} aria-pressed={active} disabled={!active&&full} onClick={e=>{e.stopPropagation();toggleCmp(sym)}}>{active?"✓":"+"}</button></td>
              </tr>
            })}</tbody>
          </table>
        </div>
        {limit<rows.length&&<button className="ml-more" onClick={()=>setLimit(limit+50)}>Mostrar 50 más · {limit} de {num(rows.length)}</button>}
      </div>
      <p className="ml-source"><b>Ajustada a lo ocurrido</b> corrige el exceso de optimismo con las pruebas fuera de muestra: conserva el orden dentro de cada mercado y cambia el nivel. Donde no hay diferencias reales entre empresas, muestra una sola cifra para todo el grupo. {state.h===5&&"A cinco años casi todas quedan cerca de la tasa base para 2×, porque ahí el modelo apenas distingue. El riesgo de pérdida sí muestra diferencias. "}«Extrapolación» señala mercados sin prueba local. FY identifica el uso del flujo anual cuando falta la cifra móvil. El desacuerdo mide la diferencia entre regresión logística y árboles en puntos porcentuales. Los intervalos de tamaño están en millones de USD. Puedes abrir una empresa para ver qué datos influyen más.</p>
    </>}
  </>;
}
export default function MLResearch({D,meta,state,patch,setSel,cmpSet,toggleCmp,full}) {
  const {ml,study,error}=useResearch(meta);
  const [filterOpen,setFilterOpen]=useState(false);
  const [q,setQ]=useState(""),[sort,setSort]=useState("goal"),[raw,setRaw]=useState(false);
  const {view,h,j,country,size,coverage}=state;
  const list=useMemo(()=>ml&&ml.rows.every(r=>D.sym[r[0]]===r[1])?liveRows(D,ml,h).map(r=>({...r,...(study?adjusted(study,r.market,h,r.p):{adj:r.p,same:[]})})):[],[ml,study,D,h]);
  const countries=useMemo(()=>({"":"Todos los países",...Object.fromEntries([...new Set(list.map(r=>r.country))].sort((a,b)=>countryEs(a).localeCompare(countryEs(b),"es")).map(c=>[c,countryEs(c)]))}),[list]);
  const rows=useMemo(()=>{
    const query=view==="list"?q.trim().toLowerCase():"";
    const a=list.filter(r=>(!country||country===r.country)&&sizeMatch(r.size,size)&&(!coverage||
      (coverage==="known"?r.market!=="other":r.market===coverage))&&(!query||
      (r.sym+" "+D.name[r.i]+" "+meta.industryEs[r.sector]).toLowerCase().includes(query)));
    const by=r=>raw?r.p:r.adj;
    const score=r=>sort==="goal"?by(r)[j]:sort==="loss"?-by(r)[3]:sort==="uncertainty"?-r.d[j]:sort==="balanced"?riskScore(by(r)):D.cols.mcap[r.i];
    return a.sort((x,y)=>(view!=="list"?0:score(y)-score(x)||(raw?0:D.cols.mcap[y.i]-D.cols.mcap[x.i]))||order(x,y,j));
  },[list,D,meta,q,sort,size,country,coverage,j,view,raw]);
  if(error||!ml||!study||!list.length)return <div className="ml-loader">{error||(!ml||!study?"Cargando pronósticos y validación…":"Los cortes de datos han cambiado. Recarga la web.")}</div>;
  const goal=targets[j],test=study.results["US-all-"+h],metric="ml"+goal,summary=test.scores[metric];
  const changeGoal=j=>{setSort("goal");patch({j})};
  const reset=()=>{setQ("");setSort("goal");patch({country:"",size:"all",coverage:""})};
  return <main className="main ml-main">
      <Vista id="ml" title="Qué puede pasar" lead={<><b>Probabilidad de {goal}× en {duration(h)}.</b> Es la probabilidad estimada de convertir 1 USD en al menos {goal} USD al finalizar el plazo. Modelo experimental, {num(list.length)} empresas de {ml.countries} países.</>}
        short={<span>Meta <b>{goal}×</b> en <b>{duration(h)}</b></span>}
        tools={<>
            <Choice title="Múltiplo objetivo" choices={targets.map((t,k)=>[k,t+"×"])} value={j} set={changeGoal}/>
            <Choice title="Plazo en años" choices={horizons.map(y=>[y,duration(y)])} value={h} set={h=>patch({h})}/>
        </>}
        deck={<section className="ml-summary">
          <div className="ml-row"><span>S&amp;P 500 histórico · retorno anual neto</span>
            <button className="ml-link" onClick={()=>patch({view:"study",market:"US",studySize:"all",method:"target"})}>Ver prueba ↗</button>
          </div>
          <MLReturns result={test} method={metric} compact/>
          <p>Top 20 · {test.periods.length} ventanas · {pct(summary.expected[j])} previsto y <b>{pct(summary.hits[j])} observado</b> para {goal}×.</p>
        </section>}>
        <Peaks rows={rows} j={j} h={h} onPick={changeGoal}/>
      </Vista>
      <ChanceGuide study={study} h={h} j={j} goal={goal} dur={duration(h)} />
    <div className={"ml-wrap ml-view-"+view}>
      <nav className="ml-nav" aria-label="Investigación ML">
        {tabs.map(([id,label])=><button key={id} aria-pressed={id===view} onClick={()=>patch({view:id})}>{label}</button>)}
      </nav>
      {(view==="list"||view==="portfolio")&&<>
        <div className={"ml-tools ml-filters"+(filterOpen?" expanded":"")}>
          {view==="list"&&<label className="ml-select ml-search"><span>Buscar</span><input type="search" value={q} placeholder="Empresa, símbolo o industria" onChange={e=>setQ(e.target.value)} /></label>}
          <button className="btn ml-filter-button" aria-expanded={filterOpen} onClick={()=>setFilterOpen(v=>!v)}>{filterOpen?"Cerrar filtros":"Filtros"} {[country,coverage,size!=="all"].filter(Boolean).length||""}</button>
          <Picker label="Tamaño · millones USD" value={size} options={universeNames} set={size=>patch({size})}/>
          <Picker label="País" value={country} options={countries} set={country=>patch({country})}/>
          <Picker label="Evidencia disponible" value={coverage} options={covers} set={coverage=>patch({coverage})}/>
          <button className="btn" onClick={reset}>Restablecer</button>
        </div>
        {view==="list"&&<div className="ml-hint">
          <button aria-pressed={size==="small"} onClick={()=>patch({size:size==="small"?"all":"small"})}><b>{num(ml.counts.small)}</b> small caps</button>
          <button aria-pressed={size==="mid"} onClick={()=>patch({size:size==="mid"?"all":"mid"})}><b>{num(ml.counts.mid)}</b> mid caps</button>
          <span>Las probabilidades son experimentales. El modelo principal no superó a SPY, a los pesos fijos ni al dinámico a cinco años.</span>
        </div>}
      </>}
      {view==="list"&&<Ranking {...{D,ml,raw,setRaw,meta,rows,state,setSel,sort,setSort,cmpSet,toggleCmp,full}} query={q.trim()}/>}
      {view==="study"&&<MLStudy {...{study,state,patch}}/>}
      {view==="portfolio"&&<MLPortfolio {...{D,meta,rows,setSel,state}}/>}
      {view==="track"&&<MLTrack {...{D,meta,state,setSel}}/>}
    </div>
  </main>;
}
