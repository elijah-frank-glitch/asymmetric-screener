import React,{useState,useEffect,useMemo} from "react";
import {monthlySeries,correlationMatrix} from "../correlations.js";
import CorrelationMatrix,{loadReturns} from "./CorrelationMatrix.jsx";
import {robustWeights,limits} from "../ml/robust.js";
import {targets} from "../ml/features.js";
import {duration,pct,github,num,useFile,methods} from "../ml/research.js";
import {fmtMoney} from "../format.js";
import {Choice} from "./MLStudy.jsx";

export function MLPortfolio({D,meta,rows,setSel,state}) {
  const [data,setData]=useState(null),[useHistory,setHistory]=useState(false);
  const [capital,setCapital]=useState(10000);
  const picks=useMemo(()=>rows.slice(0,20),[rows]);
  useEffect(()=>{let active=true;loadReturns().then(x=>active&&setData(x)).catch(()=>active&&setData(false));return ()=>{active=false}},[]);
  const observed=useMemo(()=>correlationMatrix(picks.map(p=>data?monthlySeries(data,p.sym,D.isin[p.i],60):null)).pairs,[data,D,picks]);
  const result=useMemo(()=>robustWeights(picks,useHistory?observed:[]),[picks,observed,useHistory]);
  const {weights,cash,shockLoss}=result;
  const {h,j}=state;
  const industries=new Set(picks.filter((_,i)=>weights[i]>.000001).map(r=>r.sector));
  if(!rows.length)return <div className="ml-panel">No hay candidatas con estos filtros.</div>;
  return <div className="ml-stack">
    <section className="ml-panel">
      <div className="ml-row"><div><div className="ml-cap">SIMULACIÓN DE PESOS · {duration(h)}</div>
        <h3>Distribución sobre las {picks.length} primeras por {targets[j]}×</h3></div>
        <label className="ml-select"><span>Capital de referencia · USD</span>
          <input type="number" value={capital} min={0} max={1e12} onChange={e=>setCapital(Math.max(0,Math.min(1e12,+e.target.value)))}/>
        </label>
      </div>
      <div className="ml-distribution ml-weight">
        {weights.map((w,k)=><i key={picks[k].sym} title={picks[k].sym+" · "+pct(w)} style={{width:w*100+"%",background:"hsl("+(153+k%6*12)+" 65% "+(45+5*(k%3))+"%)"}}/>)}
        <i title={"Efectivo · "+pct(cash)} style={{width:cash*100+"%",background:"#526785"}}/>
      </div>
      <div className="ml-facts">
        <span>Acciones · {industries.size} industrias<b>{fmtMoney((1-cash)*capital)} · {pct(1-cash)}</b></span>
        <span>Efectivo<b>{fmtMoney(cash*capital)} · {pct(cash)}</b></span>
        <span>Caída conjunta hipotética<b className="ml-bad">−{pct(shockLoss)} · {fmtMoney(-capital*shockLoss)}</b></span>
      </div>
      <p>Tope por empresa de {pct(limits.issuer)} y por industria de {pct(limits.industry)}. Se reserva al menos un 10 % en efectivo. Cada posición se penaliza por desacuerdo entre modelos, riesgo de pérdida y caídas simultáneas. Un peso cero significa que quedó fuera de la asignación.</p>
      <label className="ml-toggle"><input type="checkbox" checked={useHistory} disabled={!observed.length} onChange={e=>setHistory(e.target.checked)}/> Penalizar además las correlaciones observadas a 60 meses · {data===null?"consultando":observed.length+" pares"}</label>
      <p>La prueba histórica usa el ranking por 2×, sin la corrección opcional de correlaciones actuales. El choque supone que caen todas las acciones a la vez entre 50 % y 100 % según el riesgo estimado. No es una pérdida máxima ni un pronóstico.</p>
    </section>
    <div className="ml-listbox ml-scroll"><table className="ml-table compact">
      <thead><tr><th>Empresa</th><th>Industria</th><th>{targets[j]}×</th><th>Pérdida</th><th>Igual peso</th><th>Peso robusto</th><th>Asignación</th></tr></thead>
      <tbody>{picks.map((r,k)=><tr key={r.sym} onClick={()=>setSel(r.i)}>
        <td><button className="ml-link" onClick={()=>setSel(r.i)}>{r.sym}</button></td>
        <td>{meta.industryEs[r.sector]}</td><td>{pct(r.p[j])}</td><td>{pct(r.p[3])}</td><td>{pct(1/picks.length)}</td>
        <td className="ml-good">{pct(weights[k],2)}</td><td>{fmtMoney(weights[k]*capital)}</td>
      </tr>)}</tbody>
    </table></div>
    <CorrelationMatrix D={D} picks={picks} historicalOnly historicalPenalty={useHistory} />
  </div>;
}
export function MLTrack({meta,state,D,setSel}) {
  const {data,error}=useFile("/data/ml-track.json",meta.builtAt);
  const [group,setGroup]=useState("all"),[date,setDate]=useState("");
  const {h,j}=state;
  if(!data)return <div className="ml-panel">{error?"No se pudo cargar el archivo.":"Abriendo el registro…"}</div>;
  if(!data.length)return <div className="ml-panel">Aún no hay cohortes cerradas.</div>;
  const entry=data.find(r=>r.date===date)??data[0],record=entry.cohorts[h][group],result=record.resolved;
  const list=record.top[j];
  const avg=list.reduce((s,r)=>s+r[1],0)/list.length;
  return <div className="ml-stack">
    <div className="ml-row">
      <Choice title="Universo congelado" value={group} set={setGroup} choices={[["all","Global"],["smid","Small + mid caps"]]}/>
      <label className="ml-select"><span>Fecha del registro</span>
        <select value={entry.date} onChange={e=>setDate(e.target.value)}>{data.map(r=><option key={r.date}>{r.date}</option>)}</select>
      </label>
    </div>
    <section className="ml-panel">
      <div className="ml-cap">SEGUIMIENTO PROSPECTIVO · {entry.version}</div>
      <h3>{result?"Cohorte conciliada":"Pendiente de evaluación"} · {record.matures}</h3>
      <div className="ml-facts">
        <span>Empresas elegibles<b>{num(record.n)}</b></span>
        <span>P({targets[j]}×) media del top 20<b>{pct(avg,2)}</b></span>
        <span>Objetivo alcanzado<b>{result?pct(result.events[j].actual):"Pendiente"}</b></span>
        <span>Pronósticos registrados<b>{entry.createdAt.replace("T"," ").slice(0,16)} UTC</b></span>
      </div>
      {result&&<div className="ml-facts">{["ml"+targets[j],"fixed","dynamic","spy","robust"].map(k=><span key={k}>{methods[k]}<b>{result[k].toFixed(2)}×</b></span>)}</div>}
      <p>La cohorte guarda las selecciones de los tres objetivos, las dos estrategias de referencia, los pesos y los precios indicativos al registrar. Una fecha vencida sin retornos reconciliados sigue pendiente. Se requieren dividendos, cambios de acciones, divisas y bajas. El registro no representa operaciones ejecutadas.</p>
      <a href={github+"data/predictions/ml/"+entry.date+".json"} target="_blank" rel="noreferrer">Consultar registro en GitHub ↗</a>
      <p className="ml-code">SHA-256 · {entry.sha256}</p>
    </section>
    <section className="ml-panel"><h3>Las 20 seleccionadas · {targets[j]}× en {duration(h)}</h3>
      <div className="ml-frozen">{list.map(([sym,p],k)=>{
        const i=D.sym.indexOf(sym);
        return <button key={sym} disabled={i<0} title={i<0?"Ya no figura con este símbolo":"Abrir ficha actual"} onClick={()=>setSel(i)}><span>{k+1}</span>{sym}<b>{pct(p,2)}</b></button>
      })}</div>
      <p>Los porcentajes son los originales. Las fichas se abren con la información actual.</p>
    </section>
  </div>;
}
