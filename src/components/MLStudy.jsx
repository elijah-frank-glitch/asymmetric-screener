import React from "react";
import {targets} from "../ml/features.js";
import {pct,pts,num,dec,duration,marketNames,methods,universeNames,github} from "../ml/research.js";

export function Choice({title,choices,value,set}) {
  return <div className="ml-choice" role="group" aria-label={title}>
    {choices.map(([key,label])=><button type="button" key={key} aria-pressed={value===key} onClick={()=>set(key)}>{label}</button>)}
  </div>;
}
export function Picker({label,value,options,set}) {
  return <label className="ml-select"><span>{label}</span><select value={value} onChange={e=>set(e.target.value)}>
    {Object.entries(options).map(([k,l])=><option key={k} value={k}>{l}</option>)}
  </select></label>;
}
export function MLReturns({result,method,compact=false}) {
  const s=result.scores,keys=[method,"fixed","dynamic","spy",...(compact?[]:["equal"])];
  const values=keys.map(k=>s[k].annual),lo=Math.min(0,...values),hi=Math.max(.005,...values),span=hi-lo;
  return <div className="ml-bars" aria-label="Rendimiento anualizado neto en dólares">
    {keys.map(k=><div key={k} className={k===method?"chosen":k==="spy"?"reference":""}>
      <span>{methods[k]}</span>
      <div><i style={{width:100*Math.abs(s[k].annual)/span+"%",left:100*(Math.min(0,s[k].annual)-lo)/span+"%",...(s[k].annual<0?{background:"var(--neg)"}:{})}}/></div>
      <b>{pct(s[k].annual,2)}</b>
    </div>)}
  </div>;
}
function Reliability({r,label}) {
  const bins=r.bins,limit=Math.max(.01,...bins.flatMap(b=>[b.forecast,b.actual]));
  return <section className="ml-panel">
    <div className="ml-cap">CALIBRACIÓN · {label}</div>
    <h3>¿Con qué frecuencia ocurrió?</h3>
    <div className="ml-legend"><span>Pronóstico {pct(r.forecast)}</span><span>Real {pct(r.actual)}</span></div>
    <div className="ml-bins">
      {bins.map(b=><div key={b.lo} title={num(b.n)+" observaciones"}>
        <span>{pct(b.lo,b.lo===.025?1:0).replace(" %","")}–{pct(b.hi,b.hi===.025?1:0)}</span>
        <div><i style={{width:100*b.forecast/limit+"%"}}/><i style={{width:100*b.actual/limit+"%"}}/></div>
        <b>{pct(b.forecast)} / {pct(b.actual)}</b><small>n = {num(b.n)}</small>
      </div>)}
    </div>
    <p>Cada fila agrupa acciones por pronóstico. Si las dos barras son parecidas, el porcentaje estimado se acercó al real. Las bandas con pocos casos son inestables.</p>
  </section>;
}
function Scores({r}) {
  const items=[["brier","ML"],["base","Frecuencia histórica local"],["fixed","Escenarios fijos"],["dynamic","Escenarios dinámicos"]];
  const best=Math.min(...items.map(([k])=>r[k]));
  return <section className="ml-panel">
    <div className="ml-cap">ERROR DE BRIER · MENOR ES MEJOR</div>
    <h3>{r.brier<r.base?"ML mejora la frecuencia histórica":"La frecuencia histórica iguala o mejora al ML"}</h3>
    <div className="ml-facts">
      {items.map(([k,label])=><span key={k}>{label}<b className={best===r[k]?"ml-good":""}>{dec(r[k],5)}</b></span>)}
    </div>
    <p>El error mide la distancia cuadrática entre el pronóstico y el resultado de cada acción. La frecuencia local usa solo plazos ya vencidos. Fijo y dinámico aportan las probabilidades de sus escenarios.</p>
    <p>Se observaron <b>{num(r.positives)} éxitos</b> de {num(r.n)} casos. El error medio absoluto entre las barras de calibración, ponderado por casos, fue {pct(r.ece,2)}.</p>
  </section>;
}
function RiskStudy({risk}) {
  return <details className="ml-panel">
    <summary>Riesgo de insolvencia y dilución en EE. UU. · validación anual</summary>
    <div className="ml-split">
      {[["bankruptcy","Primer 8-K con apartado 1.03"],["dilution","Acciones medias +20 % o más"]].map(([k,name])=>{
        const r=risk[k];return <div key={k}><h3>{name}</h3>
          <div className="ml-facts">
            <span>Casos observados<b>{num(r.events)} / {num(r.n)}</b></span>
            <span>Pronóstico medio · real<b>{pct(r.forecast,2)} · {pct(r.observed,2)}</b></span>
            <span>Brier ML · histórico<b>{dec(r.brier,5)} · {dec(r.base,5)}</b></span>
            <span>Área ROC · orden de riesgo<b>{dec(r.auc,3)}</b></span>
            <span>Incidencia en el 10 % de mayor riesgo<b>{pct(r.topDecile,2)}</b></span>
            {r.censored>0&&<span>Sin informe anual comparable<b>{num(r.censored)}</b></span>}
          </div>
        </div>})}
    </div>
    <p>Pruebas con entradas en abril de 2014–2025. El primer evento comunicado a la SEC aproxima un proceso concursal o intervención. La segunda estimación se condiciona a otro informe comparable. Se usan acciones medias diluidas o básicas del mismo documento, que pueden cambiar por adquisiciones. La supervivencia bursátil y la pérdida patrimonial son fenómenos distintos.</p>
  </details>;
}
export default function MLStudy({study,state,patch}) {
  const {h,j,market,studySize,method}=state;
  const goal=targets[j],key=method==="target"?"ml"+goal:method;
  const v=study.results[[market,studySize,h].join("-")];
  const s=v?.scores[key],d=s?.versus.spy,first=v?.periods[0],last=v?.periods.at(-1);
  const isMain=market==="US"&&studySize==="all"&&h===5&&key==="ml2";
  return <div className="ml-stack">
    <div className="ml-tools">
      <Picker label="Muestra histórica" value={market} set={market=>patch({market})} options={marketNames}/>
      <Picker label="Capitalización al comprar · USD" value={studySize} set={studySize=>patch({studySize})} options={universeNames}/>
      <Picker label="Selección" value={method} set={method=>patch({method})} options={{target:"20 por probabilidad de "+goal+"×",robust:"Robusta sobre el top de 2×",balanced:"Con penalización por pérdida"}}/>
      {!isMain&&<button className="btn" onClick={()=>patch({h:5,j:0,market:"US",studySize:"all",method:"target"})}>Prueba principal</button>}
    </div>
    <div className="ml-note">{({
      US:"S&P 500 de cada fecha con 10-K publicados y salidas anticipadas. La elegibilidad depende de la cobertura contable y de precios.",
      USX:"Muestra externa de cotizadas estadounidenses fuera del S&P 500 de cada fecha. La lista de símbolos actual introduce sesgo de supervivencia.",
      CN:"Acciones A con indicadores fechados. Se excluyen empresas en tratamiento especial al entrar. Una suspensión sin cierre cercano se trata como pérdida total y se muestra otra hipótesis.",
      IN:"Muestra externa de India. El panel tiene cobertura parcial, posible sesgo de supervivencia y un retraso supuesto de siete meses para publicar las cuentas. Sin industrias desagregadas, el límite sectorial aumenta el efectivo."
    })[market]}</div>
    {!v?<div className="ml-panel">Ninguna cohorte contó con 20 acciones elegibles para este corte. Prueba un universo más amplio.</div>:<>
      <div className="ml-split">
        <section className="ml-panel">
          <div className="ml-cap">{isMain?"PRUEBA PRINCIPAL":"PRUEBA SECUNDARIA"} · {first.year}–{last.year+h} · USD</div>
          <h3>Rentabilidad anual neta</h3>
          <MLReturns result={v} method={key}/>
          <p className="ml-emphasis">{d.diff>0?"Por encima de SPY":"Sin ventaja frente a SPY"} · {pts(d.diff)} al año · {d.wins} de {v.periods.length} ventanas ganadas.</p>
          <p>Media geométrica anual de las ventanas de {duration(h)}. Compra y venta cuestan un 0,25 % cada una, también en SPY. Se excluyen impuestos e impacto de mercado. Las ventanas pueden solaparse.</p>
        </section>
        <section className="ml-panel">
          <div className="ml-cap">DIFERENCIAS NETAS · {num(v.issuers)} EMISORES</div>
          <h3>¿Cuánta evidencia hay?</h3>
          <div className="ml-facts">
            {["spy","fixed","dynamic","equal"].map(k=>{
              const x=s.versus[k];return <span key={k}>Frente a {methods[k]}<b>{pts(x.diff)}{x.ci?" · ["+x.ci.map(pts).join(", ")+"]":""}</b></span>
            })}
            <span>Ventanas · casos · omitidas<b>{v.periods.length} · {num(v.n)} · {v.skipped}</b></span>
          </div>
          <p>{!d.ci?"No se informa un IC del 95 %. Hacen falta al menos "+3*d.block+" ventanas para formar tres bloques de "+d.block+" años.":"Los corchetes indican el intervalo exploratorio del 95 % mediante remuestreo pareado de bloques de "+d.block+" años. No está ajustado por pruebas múltiples."} Ningún intervalo garantiza un resultado individual.</p>
        </section>
      </div>
      <section className="ml-panel">
        <div className="ml-cap">SELECCIONES DE 20 ACCIONES</div>
        <h3>De cada 100 posiciones, ¿cuántas alcanzaron el objetivo?</h3>
        <div className="ml-scroll"><table className="ml-table compact"><thead><tr><th>Estrategia</th><th>Retorno anual</th><th>≥ 2×</th><th>≥ 3×</th><th>≥ 5×</th><th>Pérdida</th><th>Pierde más de 50 %</th></tr></thead>
          <tbody>{["ml2","ml3","ml5","fixed","dynamic","balanced","robust"].map(k=><tr key={k} className={key===k?"active":""}>
            <td>{methods[k]}</td><td>{pct(v.scores[k].annual,2)}</td>{v.scores[k].hits.map((n,j)=><td key={j}>{pct(n,1)}</td>)}
          </tr>)}</tbody></table></div>
        <p>Las frecuencias corresponden al múltiplo final bruto en USD por acción. En la cartera robusta se ponderan por el capital invertido. El efectivo, {pct(v.scores.robust.cash)} en promedio, obtiene 0 %. El selector de objetivo cambia el ranking por probabilidad. La cartera robusta histórica siempre usa el top de 2×.</p>
      </section>
      <div className="ml-split"><Reliability r={v.reliability[j]} label={"≥ "+goal+"×"}/><Scores r={v.reliability[j]}/></div>
      <details className="ml-panel">
        <summary>Resultados por fecha, salidas y pruebas de estrés</summary>
        <div className="ml-scroll"><table className="ml-table compact">
          <thead><tr><th>Compra</th><th>Entrenado hasta</th><th>Elegibles</th><th>{methods[key]}</th><th>Fijo</th><th>Dinámico</th><th>SPY</th><th>Salidas</th><th>Sin cierre</th></tr></thead>
          <tbody>{v.periods.map(p=><tr key={p.year}><td>{p.entry}</td><td>{p.last}</td><td>{num(p.n)}</td>{[key,"fixed","dynamic","spy"].map(k=><td key={k}>{dec(p[k],2)}×</td>)}<td>{p.early}</td><td>{p.missing}</td></tr>)}</tbody>
        </table></div>
        <p>Por ventana se presenta la riqueza neta por dólar. Entre las posiciones elegidas hubo {s.early} salidas anticipadas y {s.missing} cierres ausentes. En el S&P se conserva la última cotización disponible para una salida, con efectivo sin interés. Los cierres ausentes del resto se valoran en cero.</p>
        <div className="ml-facts"><span>Antes de costes<b>{pct(s.gross,2)}</b></span><span>Salidas anticipadas a cero<b>{pct(s.stress,2)}</b></span>
        <span>Cierres ausentes a 1×<b>{pct(s.recovery,2)}</b></span><span>Mejor aportación sustituida por 1×<b>{pct(s.noBest,2)}</b></span></div>
      </details>
    </>}
    <RiskStudy risk={study.risk}/>
    <p className="ml-source">Entrenamiento cronológico en EE. UU. y China con cohortes ya vencidas. India y la muestra ampliada estadounidense quedaron fuera del ajuste del ML. <a href={github+"docs/PROTOCOLO-ML.md"} target="_blank" rel="noreferrer">Protocolo</a> · <a href={github+"docs/ML.md"} target="_blank" rel="noreferrer">Fuentes y límites</a> · <a href="/ml-study.json" download>Descargar resultados</a></p>
  </div>;
}
