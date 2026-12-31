import React,{useMemo,useState} from "react";
import { experts,fitEvidence } from "../learning.js";
import history from "../expert-evidence.json";
import { PRESETS } from "../model.js";
import { references, azulSensitivity } from "../companyCheckpoints.js";
import { adaptiveEvaluation,reviewFlags } from "../adaptive.js";
import { companyInputs } from "../engine.js";
import { fmtX,fmtPct,fmtUsd } from "../format.js";

const documents = {
 "NASDAQ:KLIC":["Kulicke & Soffa · año fiscal 2026","https://www.sec.gov/Archives/edgar/data/56978/000005697826000038/ex991liveq42026.htm","Los ingresos pasaron de USD 654,1 a 1.182,9 millones. La ficha sectorial de maquinaria no recoge por completo el ciclo de equipos para chips. Frente al −4,86% anual de ventas a cinco años, exigiría que pedidos y caja sostengan el repunte."],
 "NYSE:RDDT":["Reddit · 3T 2026","https://www.sec.gov/Archives/edgar/data/1713445/000171344526000114/earningspressreleaseq326.htm","Los ingresos crecieron 53% interanual frente al 12% de usuarios activos diarios únicos. La tesis depende de elevar ingresos por usuario sin dañar la participación. Vigilar el tráfico y la remuneración en acciones."],
 "HKEX:9911":["Newborn Town · 9M 2026","https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1022/2026102200352_c.pdf","La compañía estimó crecimiento de ingresos entre 33,8% y 36,8% en nueve meses, aún sin auditar. Comprobar retención, coste de captar nuevos usuarios y caja por acción."],
 "HKEX:2142":["HBM Holdings · 19 nov 2026","https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1119/2026111900029.pdf","La aceptación de una solicitud de investigación de LET003 deja pendiente demostrar éxito clínico y comercial. El 47,18% de margen neto contrasta con el 3,66% de flujo libre. Separar licencias e hitos de cobros recurrentes antes de extrapolar."],
 "BMFBOVESPA:AZUL3":["Azul · 3T 2026","https://www.sec.gov/Archives/edgar/data/1432364/000143236426000046/a3q26earningsrelease-sec.htm","Ingresos −1,8% y EBITDA −39,4% interanual. La mejora frente al segundo trimestre convive con pagos de reestructuración. Conciliar arrendamientos, deuda, acciones diluidas y caja tras combustible antes de extrapolar el beneficio."],
 "NASDAQ:TBLA":["Taboola · 10-Q, 3T 2026","https://www.sec.gov/Archives/edgar/data/1840502/000184050226000018/tbla-20260930.htm","El flujo libre trimestral bajó de USD 46,3 a 20,4 millones, aunque en nueve meses subió de 116,5 a 128,0 millones. Evaluar el capital de trabajo y la evolución de la publicidad sin extrapolar el crecimiento de la base original."],
 "HKEX:6998":["Edding Genor · 1S 2026","https://www.hkexnews.hk/listedco/listconews/sehk/2026/0828/2026082802648.pdf","Contrastar las cifras consolidadas del semestre con una base comparable. Separar la expansión orgánica del cambio de perímetro antes de asumir que se repite el crecimiento."],
 "IDX:HMSP":["Sampoerna · 9M 2026","https://www.sampoerna.com/en/media-center/sampoerna-maintains-market-leadership-amid-tobacco-industry-dynamics","La compañía declara un 30% de cuota. Contrastar volúmenes, impuestos al tabaco e ingresos netos de impuestos especiales antes de mezclar consenso y ventas."],
 "SZSE:003010":["Ruoyuchen · 3T 2026","https://static.cninfo.com.cn/finalpage/2026-10-28/1225631108.PDF","Ventas trimestrales +50,56% y beneficio atribuible +96,90% interanual. La tesis requiere sostener margen y conversión en caja a medida que se normaliza el crecimiento."],
 "ASX:RPL":["Regal Partners · 1S 2026","https://announcements.asx.com.au/asxpdf/20260824/pdf/07333jy7thtjcn.pdf","Los ingresos dependen de los activos gestionados y del rendimiento de los fondos. Verificar qué parte de las comisiones es repetible antes de capitalizar las ganancias del semestre."],
};
function ExternalCheck({sym}) {
  const data=references[sym];
  const [scale,setScale]=useState(100);
  if(!data) return null;
  const azul=sym==="BMFBOVESPA:AZUL3";
  const values=[data.price,...data.values];
  const labels=["Cotización","Bajista","Base","Alcista"];
  return <details className="box external-check" open={azul}>
    <summary>Contraste con Alpha Spread · valor intrínseco a {data.date} · {data.currency}</summary>
    <div className="explain-grid"><div className="scenario-bars">
      {labels.map((label,j)=><div key={label}><span>{label}</span><div><i style={{width:values[j]?values[j]/Math.max(...values)*100+"%":"0",background:["var(--muted)","var(--bear)","var(--base)","var(--bull)"][j]}}/></div><strong>{values[j]?.toFixed(2)??"s/d"}</strong></div>)}
    </div><div><p>Estimación de valor actual por {({dcf:"flujos descontados",relative:"múltiplos comparables",blend:"flujos y comparables"})[data.method]}. Asymmetric estima el capital futuro con otro precio de partida. Las fechas difieren y esta referencia externa queda fuera del score.</p>
    <a href={data.link} target="_blank" rel="noreferrer">Consultar Alpha Spread ↗</a></div></div>
    {azul && <div className="shock"><label htmlFor="az-reinvest">Aporte positivo de inversión neta que se conserva <b>{scale}% · BRL {azulSensitivity(scale/100).toFixed(2)} por acción</b></label>
      <input id="az-reinvest" type="range" min="0" max="100" value={scale} onChange={e=>setScale(+e.target.value)}/>
      <p>En el <a href="https://www.alphaspread.com/security/bovespa/azul3/dcf-valuation" target="_blank" rel="noreferrer">DCF del 28/11/2026</a>, la partida net_capex suma BRL 33.016 millones en valor presente. Al ponerla a cero, manteniendo el resto fijo, el valor baja de 117,84 a 28,26 BRL. El cálculo contiene un tramo de 2025 e implica 368,6 millones de acciones frente a 400,8 millones en el corte local. Hay que conciliar calendario, arrendamientos, signo de la inversión y dilución. Esta sensibilidad no es un precio objetivo.</p></div>}
  </details>
}
export function Thesis({D,i,R,meta,ev,H,fiscal}) {
  const c=companyInputs(D,i,R.quality[i]), reasons=reviewFlags(c);
  // Única causa: falta la cifra móvil de caja, pero hay un ejercicio anual reciente que el modelo ML sí utiliza.
  const onlyFiscal=fiscal&&reasons.length===1&&reviewFlags({...c,fcf_m:c.fcf_m??fiscal[1],fcf_yield:c.fcf_yield??fiscal[2]}).length===0;
  const doc=documents[D.sym[i]];
  const debt=Number.isFinite(c.net_cash)? -c.net_cash/c.mcap : null;
  const annual=(Math.pow(2,1/H)-1)*100;
  const fmt=x=>Number.isFinite(x)?fmtPct(x):"sin dato";
  return <section id="summary" className="research-summary">
    {reasons.length>0 && <div className="warnbox"><b>{onlyFiscal?"Falta la caja de los últimos 12 meses":"En revisión · fuera del ranking por escenarios y de la cartera automática"}</b>
      {onlyFiscal?<p>El modelo de probabilidades la incluye usando el flujo de caja del ejercicio cerrado el {fiscal[0]}. El ranking por escenarios la deja fuera porque exige el dato de los últimos doce meses.</p>:<ul>{reasons.map(r=><li key={r}>{r}</li>)}</ul>}
      {ev && "Los escenarios se muestran solo para inspeccionar los supuestos."}</div>}
    <div className="overview-grid">
      <article className="box"><h4>01 · Modelo de negocio</h4>
        <strong>{meta.industryEs[D.industry[i]]}</strong>
        <p>{meta.industryModel[D.industry[i]] || "Sin descripción sectorial disponible."}</p>
        <div className="fact-pairs"><span>Ventas <b>{fmtUsd(c.revenue)}</b></span><span>Variación anual <b>{fmt(c.rev_g)}</b></span><span>Margen operativo <b>{fmt(c.om)}</b></span></div>
      </article>
      <article className="box"><h4>02 · Qué tendría que ocurrir</h4>
        <strong>{ev ? (ev.base>=2?"El caso base supera el doble":ev.bull>=2?"Solo el caso alcista alcanza 2×":"Ningún escenario alcanza 2×") : "Falta una valoración comparable"}</strong>
        <p>Duplicar en {H} años exige {fmt(annual)} anual compuesto. {ev && <>El caso base supone {fmt((ev.base**(1/H)-1)*100)} anual. </>}
        {c.cyc?"Comprobar la rentabilidad a precios de mitad del ciclo.":c.interm?"Revisar solvencia, calidad de activos y retorno sobre patrimonio.":c.fcf_m<0?"La tesis exige financiar la operación hasta generar caja.":"Comprobar si el crecimiento se traduce en caja por acción."}</p>
      </article>
      <article className="box"><h4>03 · Qué invalidaría la tesis</h4>
        <strong>{c.interm?"Deterioro del capital":debt>1?"Refinanciación costosa":c.buyback< -5?"Nueva dilución":c.cyc?"Caída de precios o demanda":"Deterioro del margen de caja"}</strong>
        <p>{c.interm?"Depósitos y deuda forman parte de la actividad financiera.":<>Margen de flujo libre de {fmt(c.fcf_m)}. {debt==null?"Falta conciliar caja y deuda.":debt>=0?"La deuda neta equivale a "+fmtX(debt)+" la capitalización.":"Caja neta de "+fmtUsd(c.net_cash)+"."} {c.buyback< -5?"Revisar la emisión neta y el número diluido de acciones.":"Vigilar deuda, reinversión y dilución en el próximo informe."}</>}</p>
      </article>
    </div>
    {doc && <div className="source-callout"><a href={doc[1]} target="_blank" rel="noreferrer">{doc[0]} ↗</a> {doc[2]}</div>}
    <ExternalCheck sym={D.sym[i]} />
  </section>;
}
export function AdaptivePanel({D,R,i,settings,ev}) {
  const [shock,setShock]=useState(0);
  const [iteration,resample]=useState(0);
  const [scenario,setScenario]=useState("base");
  const c=companyInputs(D,i,R.quality[i]);
  const p={...settings.params};
  if(shock!==0) {
    p.bearScale=Math.min(2,Math.max(.5,p.bearScale+shock/100));
    p.bullScale=Math.min(2,Math.max(.5,p.bullScale-shock/100));
    // El cambio de entorno altera la demanda y el apalancamiento relativo.
    for(const key of ["rev_g","rev_fwd_g","rev_g_q"]) if(Number.isFinite(c[key])) c[key]-=shock/5;
    if(Number.isFinite(c.fcf_m)) c.fcf_m-=shock/10;
  }
  const trial=shock===0?ev:adaptiveEvaluation(D,i,c,settings.horizon,p,R.ctx,true);
  const {explanations,profileName,fragile,crossed,evidence,h}=trial.adaptive;
  const selected=explanations[scenario];
  // Evaluate all 96 supported weights on entry. Additional draws use a new seed
  // without changing the ranking or the historical predictions.
  const sample=useMemo(()=>{
    const id=R.ctx.evidence.indexOf(evidence);
    const series=iteration ? fitEvidence(history.byHorizon[h],iteration)[id].samples : evidence.samples;
    const draws=series.map(mean=>{
      const groups=R.ctx.evidence.slice();
      groups[id]={...evidence,mean};
      return adaptiveEvaluation(D,i,c,settings.horizon,p,{...R.ctx,evidence:groups});
    });
    const band=key=>{
      const values=draws.map(d=>d[key]).sort((a,b)=>a-b);
      return [values[Math.floor(.1*values.length)],values[Math.floor(.9*values.length)]];
    };
    return {E:band("E"),score:band("score")};
  },[D,i,R,settings.horizon,settings.params,shock,iteration]);
  return <section className="box adapt-panel" id="engine">
    <p className="small">Modelo experimental. La prueba con miembros históricos del S&P 500 no demuestra una mejora frente a pesos fijos. El ranking global conserva el ajuste anterior con sesgo de supervivencia. Consulta «¿Habría funcionado?» para ver el contraste independiente.</p>
    <div className="panel-title"><div><h4>05 · Cómo se forma el score</h4>
      <h3>{profileName} · {evidence.label}</h3></div>
      <div className="choice">{[["bear","Bajista"],["base","Base"],["bull","Alcista"]].map(([id,l])=><button className={scenario===id?"on":""} key={id} aria-pressed={scenario===id} onClick={()=>setScenario(id)}>{l}</button>)}</div>
    </div>
    <div className="explain-grid">
      <div>
        {experts.map((id,j)=><div className="expert-weight" key={id}>
          <span>{PRESETS[id].short}</span><div><i style={{width:selected.weights[j]*100+"%"}}/><b style={{left:selected.ranges[j][0]*100+"%",width:(selected.ranges[j][1]-selected.ranges[j][0])*100+"%"}}/></div>
          <strong>{(100*selected.weights[j]).toFixed(1)}%</strong>
          <small>{selected.ranges[j].map(v=>(v*100).toFixed(0)).join("–")}%</small>
        </div>)}
        <p className="sub">Barra de peso y banda central del 80% al remuestrear {evidence.cohorts} cohortes de EE. UU. a {h} años ({evidence.observations.toLocaleString("es")} observaciones). Mide sensibilidad del peso. Las cohortes se solapan.</p>
      </div>
      <div className="shock">
        <label htmlFor="stress">Prueba de demanda <b>{shock===0?"Sin cambios":shock>0?"Contracción":"Expansión"}</b></label>
        <input aria-label="Cambio de demanda" type="range" id="stress" min="-50" max="50" step="5" value={shock} onChange={e=>setShock(+e.target.value)}/>
        <div className="sub">Crecimiento {(-shock/5).toFixed(1)} pp · margen de caja {(-shock/10).toFixed(1)} pp · severidad bajista {p.bearScale.toFixed(2)}×</div>
        <div className="trial-facts"><span>Score <b>{Math.round(100*trial.score)}/100</b></span><span>Promedio <b>{fmtX(trial.E)}</b></span><span>Escenario <b>{fmtX(trial[scenario])}</b></span></div>
        <button className="btn small" disabled={!shock} onClick={()=>setShock(0)}>Restablecer prueba</button> <small>Solo en esta ficha</small>
      </div>
    </div>
    <div className="resample">
      <button className="btn" onClick={()=>resample(crypto.getRandomValues(new Uint32Array(1))[0]||1)}>Remuestrear 96 combinaciones</button>
      <span aria-live="polite">Banda central del 80% · múltiplo medio <b>{sample.E.map(x=>fmtX(x,3)).join(" – ")}</b> · score <b>{sample.score.map(x=>(100*x).toFixed(2)).join(" – ")}</b></span>
    </div>
    <p className="sub">Se vuelve a sortear la importancia de cada año y a valorar la empresa. El intervalo mide únicamente la sensibilidad al historial usado para los pesos. Excluye la incertidumbre de negocio y precio. El ranking mantiene una semilla común para que sea reproducible.</p>
    <p>El historial ajusta la importancia de cada teoría. El ciclo, la cobertura, la rentabilidad y la tensión financiera ({Math.round(fragile*100)}/100) cambian su peso por escenario. El modelo usa esos pesos para combinar supuestos y calcula el score después de valorar la acción. {crossed?"Se limitaron cruces de escenarios al caso base.":""}</p>
    <details><summary>Supuestos ponderados y fórmula</summary>
      <p>Persistencia inicial {Math.round(selected.params.persistBase*100)}% · P/E máximo {selected.params.peCap.toFixed(1)}× antes de ajustes del escenario · crecimiento terminal {selected.params.gT.toFixed(1)}%. El score usa 70% del promedio de logaritmos de los múltiplos y 30% del logaritmo del promedio, anualizados. Se resta la referencia del 3% en logaritmos, 6 puntos por unidad de tensión y 12 por unidad de datos faltantes o anómalos. La función logística convierte el resultado a 0–100. Un 90 no significa 90% de probabilidad.</p>
      <p>La prueba altera las tasas de ventas disponibles, el margen de flujo libre y la intensidad de las ramas alcista y bajista. Mantiene fijo el grupo histórico y los percentiles de partida. Los pesos y probabilidades son experimentales.</p>
    </details>
  </section>;
}
