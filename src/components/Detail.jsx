import React, { useEffect, useMemo, useState } from "react";
import MLDetail from "./MLDetail.jsx";
import { countryEs } from "../countries.js";
import QuickLook from "./QuickLook.jsx";
import { useResearch } from "../ml/research.js";
import { Thesis, AdaptivePanel } from "./Thesis.jsx";
import {SectorCard} from "./PitResearch.jsx";
import Benchmark from "./Benchmark.jsx";
import { loadCompany } from "../data.js";
import { detail, confidence, getRank } from "../engine.js";
import { fmtUsd, fmtPct, fmtX, fmtMetric, cagrClass } from "../format.js";
import PathChart from "./PathChart.jsx";
import Overview, { Quote, Follow } from "./Overview.jsx";
import CompanyWorld, { useReveal } from "./CompanyWorld.jsx";
import { identityOf } from "../world/identity.js";
import { useCalibration, theoryOf, calKelly } from "../calibration.js";
import CalibratedBox from "./CalibratedBox.jsx";
import Dossier, { useDossier } from "./Dossier.jsx";

// Retorno esperado del modelo vs. lo que históricamente realizaron (mediana) las acciones de EE.UU. con un esperado similar
export function CalibratedNote({ cagr, settings, label = "esta empresa" }) {
  const C = useCalibration(theoryOf(settings));
  if (!C || !Number.isFinite(cagr)) return null;
  const real = C.cal.map(cagr);
  const flat = cagr >= C.cal.plateauFrom;
  return (
    <div className="box" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ minWidth: 150 }}>
        <div className="small">Retorno calibrado con la prueba histórica de EE.UU.</div>
        <b className={cagrClass(real)} style={{ fontSize: 20, fontFamily: "var(--mono)" }}>{fmtPct(real * 100)}</b>
        <span className="small"> anual · modelo: {fmtPct(cagr * 100)}</span>
      </div>
      <div className="small" style={{ flex: 1, minWidth: 220 }}>
        Es el retorno anual mediano a {C.H} años que realizaron en la prueba histórica las acciones a las que el modelo les daba un retorno esperado parecido al de {label}
        {flat ? <> (por encima de ~{fmtPct(C.cal.plateauFrom * 100)} esperado, el realizado histórico ya no subía)</> : null}.
        {" "}Ojo: se calibró solo con empresas de NYSE/Nasdaq que siguen cotizando hoy (sesgo de supervivencia){settings.horizon !== C.H ? <>, a {C.H} años aunque tu horizonte es {settings.horizon}</> : null}; en otros mercados puede no aplicar. No cambia el ranking.
      </div>
    </div>
  );
}

// ── Señales cualitativas (Yahoo: insiders, institucionales, short, fundador, revisiones; SEC: dilución EE.UU.) ──
const okN = (x) => typeof x === "number" && Number.isFinite(x);
const pctP = (x, d = 1) => `${x.toFixed(Math.abs(x) >= 100 ? 0 : d)}%`;
const YAHOO_IDS = ["insider_pct", "inst_pct", "short_pct", "founder", "eps_rev30", "eps_rev90", "rev_breadth"];

function revCell(x) {
  if (!okN(x)) return { v: "—" };
  if (Math.abs(x) < 0.05) return { v: "= 0.0%", cls: "neu" };
  return x > 0 ? { v: `↑ ${fmtPct(x)}`, cls: "pos2" } : { v: `↓ ${fmtPct(x)}`, cls: "neg" };
}
function dilCell(x) {
  if (!okN(x)) return { v: "—" };
  if (x <= -0.5) return { v: fmtPct(x), cls: "pos2", hint: "recompras" };
  if (x >= 5) return { v: fmtPct(x), cls: "neg", hint: "dilución alta" };
  if (x >= 2) return { v: fmtPct(x), cls: "neu", hint: "diluye" };
  return { v: fmtPct(x), cls: "neu", hint: "estable" };
}

export function signalRows(vals, isUS) {
  const g = (id) => (vals ? vals[id] : undefined);
  const ins = g("insider_pct"), inst = g("inst_pct"), sh = g("short_pct"), fo = g("founder");
  const br = g("rev_breadth"), up = g("rev_up30"), dn = g("rev_down30");
  let brCell = { v: "—" };
  if (okN(up) && okN(dn) && up + dn > 0) brCell = { v: `${up} suben · ${dn} baja${dn === 1 ? "" : "n"}`, cls: up > dn ? "pos2" : up < dn ? "neg" : "neu" };
  else if (okN(br)) brCell = { v: `${br > 0 ? "+" : br < 0 ? "−" : ""}${Math.abs(br).toFixed(2)}`, cls: br > 0.2 ? "pos2" : br < -0.2 ? "neg" : "neu", hint: `≈${Math.round(((1 + br) / 2) * 100)}% suben` };
  const usOnly = { v: "solo EE.UU.", cls: "neu" };
  return [
    { k: "insider_pct", l: "Insiders", tip: "Porcentaje de las acciones en manos de directivos, consejeros y fundadores. ≥10% = «piel en el juego»: sus incentivos se alinean con los del accionista.",
      ...(okN(ins) ? { v: pctP(ins), cls: ins >= 10 ? "pos2" : "", hint: ins >= 10 ? "piel en el juego" : "" } : { v: "—" }) },
    { k: "founder", l: "Dirigida por fundador", tip: "Sí si algún directivo listado tiene «founder»/«fundador» en su cargo. Las empresas dirigidas por su fundador suelen pensar más a largo plazo.",
      ...(okN(fo) ? { v: fo >= 0.5 ? "Sí" : "No", cls: fo >= 0.5 ? "pos2" : "neu" } : { v: "—" }) },
    { k: "inst_pct", l: "Institucionales", tip: "Porcentaje en manos de fondos e instituciones. Bajo = poco descubierta (margen para que la descubran); muy alto = consenso.",
      ...(okN(inst) ? { v: pctP(inst), cls: "", hint: inst < 15 ? "poco descubierta" : inst > 85 ? "muy institucional" : "" } : { v: "—" }) },
    { k: "short_pct", l: "Short interest", tip: "Porcentaje del float vendido en corto. ≥10% = escepticismo alto del mercado (riesgo, pero también posible short squeeze).",
      ...(okN(sh) ? { v: pctP(sh), cls: sh >= 10 ? "neg" : "", hint: sh >= 10 ? "escepticismo alto" : "" } : { v: "—" }) },
    { k: "eps_rev30", l: "Revisión EPS 30d", tip: "Cambio % del EPS estimado por los analistas para el año fiscal en curso respecto a hace 30 días. Subidas sostenidas suelen anticipar sorpresas positivas.", ...revCell(g("eps_rev30")) },
    { k: "eps_rev90", l: "Revisión EPS 90d", tip: "Cambio % del EPS estimado para el año fiscal en curso respecto a hace 90 días.", ...revCell(g("eps_rev90")) },
    { k: "rev_breadth", l: "Amplitud de revisiones", tip: "De los analistas que cambiaron su estimado en 30 días, cuántos subieron vs. bajaron: (suben − bajan)/(suben + bajan), de −1 a +1.", ...brCell },
    { k: "shares_g1", l: "Dilución 1 año", tip: "Cambio % del número de acciones en el último año (SEC, solo EE.UU.). Negativo = recompras; positivo alto = te diluyen.", ...(isUS ? dilCell(g("shares_g1")) : usOnly) },
    { k: "shares_g3", l: "Dilución anual 3 años", tip: "Cambio anual compuesto del número de acciones en 3 años (SEC, solo EE.UU.). Negativo = recompras sostenidas.", ...(isUS ? dilCell(g("shares_g3")) : usOnly) },
  ];
}

export function signalChips(vals, isUS) {
  if (!vals) return [];
  const g = (id) => vals[id];
  const out = [];
  if (okN(g("founder")) && g("founder") >= 0.5) out.push({ t: "Fundador al mando", c: "good", tip: "Algún directivo es fundador de la empresa." });
  if (okN(g("insider_pct")) && g("insider_pct") >= 10) out.push({ t: `Insiders ${Math.round(g("insider_pct"))}%`, c: "good", tip: "Los directivos tienen ≥10% de las acciones: piel en el juego." });
  const r30 = g("eps_rev30"), r90 = g("eps_rev90"), br = g("rev_breadth");
  const up = (okN(r30) && r30 >= 2) || (okN(r90) && r90 >= 5);
  const dn = (okN(r30) && r30 <= -2) || (okN(r90) && r90 <= -5);
  if (up && !dn && !(okN(br) && br < 0)) out.push({ t: "Analistas subiendo estimados", c: "good", tip: "El EPS estimado del año subió en los últimos 30/90 días." });
  else if (dn && !up && !(okN(br) && br > 0)) out.push({ t: "Analistas recortando estimados", c: "bad", tip: "El EPS estimado del año bajó en los últimos 30/90 días." });
  const g1 = isUS ? g("shares_g1") : undefined, g3 = isUS ? g("shares_g3") : undefined;
  if ((okN(g1) && g1 <= -1) || (okN(g3) && g3 <= -1)) out.push({ t: "Recompra acciones", c: "good", tip: "El número de acciones viene bajando (SEC)." });
  else if (okN(g3) && g3 >= 5) out.push({ t: `Diluye ${Math.round(g3)}%/año`, c: "bad", tip: "El número de acciones creció ≥5% anual en 3 años (SEC)." });
  else if (okN(g1) && g1 >= 8) out.push({ t: `Diluye ${Math.round(g1)}% (1a)`, c: "bad", tip: "El número de acciones creció ≥8% en el último año (SEC)." });
  if (okN(g("short_pct")) && g("short_pct") >= 10) out.push({ t: `Short ${Math.round(g("short_pct"))}%`, c: "bad", tip: "≥10% del float vendido en corto: escepticismo alto." });
  return out;
}

function SignalsBox({ co, isUS }) {
  if (co == null) return <div className="box"><h4>Señales cualitativas</h4><span className="small">Cargando…</span></div>;
  const rows = signalRows(co.vals, isUS);
  const noYahoo = YAHOO_IDS.every((id) => !okN(co.vals?.[id]));
  return (
    <div className="box">
      <h4>Señales cualitativas</h4>
      <div className="siggrid">
        {rows.map((r) => (
          <div className="sigrow" key={r.k} title={r.tip}>
            <span>{r.l}</span>
            <b className={r.cls || ""}>{r.v}{r.hint ? <em className={r.cls === "neg" ? "neg" : r.cls === "pos2" ? "pos2" : "neu"}>{r.hint}</em> : null}</b>
          </div>
        ))}
      </div>
      {noYahoo && <div className="small" style={{ marginTop: 6 }}>Sin datos para esta empresa (Yahoo no la cubre).</div>}
    </div>
  );
}

export default function Detail({ D, mlState, meta, R, i, settings, rank, total, onClose, onOpen, openTab, inPortfolio, update, inCompare, cmpFull, onCompare, onShare, cal }) {
  const [co, setCo] = useState(null);
  const panel=React.useRef(null), headRef=React.useRef(null), navRef=React.useRef(null);
  const [stuck,setStuck]=useState(false), [here,setHere]=useState("world");
  // al bajar, la cabecera se recoge y la navegación marca la sección que se está leyendo
  useEffect(()=>{
    const box=panel.current, head=headRef.current, nav=navRef.current; let raf=0;
    const read=()=>{
      raf=0; const top=box.getBoundingClientRect().top+nav.offsetHeight+70; let now="world", y=-Infinity;
      for(const b of nav.children){ const t=document.getElementById(b.dataset.to)?.getBoundingClientRect().top; if(t<=top&&t>=y){y=t;now=b.dataset.to;} }
      if(box.scrollTop+box.clientHeight>=box.scrollHeight-4) now=nav.lastElementChild.dataset.to;
      setHere(now); setStuck(box.scrollTop>head.offsetHeight-6);
    };
    const on=()=>{ if(!raf) raf=requestAnimationFrame(read); };
    const size=new ResizeObserver(()=>{ box.style.setProperty("--head-h",head.offsetHeight); on(); });
    size.observe(head); box.addEventListener("scroll",on,{passive:true});
    return ()=>{ size.disconnect(); cancelAnimationFrame(raf); box.removeEventListener("scroll",on); };
  },[]);
  useEffect(()=>{ const nav=navRef.current, b=nav.querySelector("[aria-current]"); if(b) nav.scrollTo({left:b.offsetLeft-nav.offsetLeft-nav.clientWidth/2+b.offsetWidth/2}); },[here]);
  useEffect(() => {
    let active=true;
    loadCompany(i).then(x=>{if(active)setCo(x);}).catch(()=>{if(active)setCo({vals:{},desc:"Error de carga. Reabre la ficha para reintentar."});});
    const previous=document.activeElement;
    const dialog=panel.current;
    dialog.showModal(); dialog.focus({preventScroll:true});
    return ()=>{active=false;dialog.close(); previous?.focus?.({preventScroll:true});};
  },[i]);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const ev = useMemo(() => detail(D, i, settings, R), [D, i, settings, R]);
  const { ml } = useResearch(meta);
  const conf = useMemo(() => confidence(D, i), [D, i]);
  const cd = useMemo(() => (cal ? cal.distOf(i) : null), [cal, i]);
  const cat = useMemo(() => Object.fromEntries(meta.catalog.map((m) => [m.id, m])), [meta]);
  const H = settings.horizon;
  const ind = D.industry[i];
  const excluded = settings.excluded.includes(D.sym[i]);

  const factors = Object.entries(settings.weights).filter(([k, w]) => w > 0 && D.cols[k]).sort((a, b) => b[1] - a[1]).map(([k, w]) => {
    const r = getRank(D, k)[i];
    return { k, w, r, v: D.cols[k][i] };
  });
  const wTot = factors.reduce((s, f) => s + f.w, 0) || 1;

  const isUS = /^(NASDAQ|NYSE|AMEX|NYSEARCA|BATS):/i.test(D.sym[i]);
  const id = useMemo(() => identityOf(D, i, co?.vals), [D, i, co]);
  useReveal(panel);
  // expediente: null cerrado, {id, more} abierto en esa pieza
  const K = useDossier({ D, meta, i, co }), [deep, setDeep] = useState(null), dig = React.useCallback((id, more) => setDeep({ id, more }), []);
  const chips = co ? signalChips(co.vals, isUS) : [];
  const tv = `https://www.tradingview.com/symbols/${D.sym[i].replace(":", "-")}/`;
  return (
    <dialog ref={panel} tabIndex={-1} className="drawer research alive" style={id.css} aria-label={D.name[i]}>
      <div className={"dh"+(stuck?" stuck":"")}><div className="research-head" ref={headRef}>
          <div className="rh-co"><h2><b>{D.ticker[i]}</b> {D.name[i]}</h2><p>{meta.industryEs[ind]}, {countryEs(meta.countries[D.country[i]])}. {meta.exchanges[D.exchange[i]]}{D.isin[i] ? <span className="rh-isin">, ISIN {D.isin[i]}</span> : null}</p></div>
          <div className="rh-do">{onShare && <button className="btn small" onClick={onShare} title="Copiar un enlace que abre esta ficha">Compartir</button>}{onCompare && <button className={`btn small ${inCompare ? "on" : ""}`} onClick={onCompare} disabled={!inCompare && cmpFull} title={!inCompare && cmpFull ? "Ya hay 4 empresas en la comparación" : ""}>{inCompare ? "En comparación" : "Comparar"}</button>}<button className="btn small close" onClick={onClose}>Volver</button></div>
        </div>
        <div className="rn-row"><div className="rn-co"><b>{D.ticker[i]}</b><span>{co?.vals?.price!=null&&`${co.vals.price.toLocaleString("es",{maximumFractionDigits:2})} ${D.cur[i]||""}`}</span></div><nav className="research-nav" ref={navRef} aria-label="Secciones de la ficha">{[["world","Su mundo"],["dossier","A fondo"],["overview","Resumen"],["quick","Vista rápida"],["ql-builder","Tu escenario"],["ml-detail","Probabilidades"],["summary","Tesis"],...(ev?[["valuation","Valoración"]]:[]),...(ev?.adaptive?[["engine","Pesos y sensibilidad"]]:[]),["business","Negocio y señales"],["bench-metrics",meta.catalog.length+" métricas"],["bench-competition","Competencia y moat"]].map(([id,label])=><button key={id} data-to={id} aria-current={here===id||undefined} onClick={()=>document.getElementById(id)?.scrollIntoView({block:"start"})}>{label}</button>)}</nav><button className="btn small rn-close" onClick={onClose}>← Volver</button></div>
      </div>
      <CompanyWorld D={D} meta={meta} i={i} co={co} ev={ev} H={H} id={id} onOpen={onOpen} quote={<Quote D={D} meta={meta} i={i} co={co} />} actions={<Follow sym={D.sym[i]} />}
        chips={chips.length > 0 && <div className="sigchips" aria-label="Señales">{chips.map((c) => <span key={c.t} className={`sigchip ${c.c}`} title={c.tip}>{c.t}</span>)}</div>} />
      <div className="db">
        <Dossier K={K} D={D} i={i} open={deep} onOpen={dig} close={() => setDeep(null)} openCo={onOpen} css={id.css} scrollTo={(to) => requestAnimationFrame(() => document.getElementById(to)?.scrollIntoView({ block: "start" }))} />
        <Overview dig={K ? dig : null} D={D} meta={meta} i={i} co={co} ev={ev} H={H} onOpen={onOpen} openTab={openTab} lens={id.catch.lens} />
        <div className="ql-divider">Vista rápida</div>
        <QuickLook D={D} meta={meta} i={i} co={co} onOpen={onOpen} h={mlState?.h} />
        <div className="ql-divider">Análisis en profundidad</div>
        <MLDetail D={D} i={i} meta={meta} settings={mlState}/>
        <Thesis D={D} i={i} R={R} meta={meta} ev={ev} H={H} fiscal={ml?.fiscal?.[i]} />
          <SectorCard D={D} i={i} H={H} />
        {!ev ? (
          <div className="warnbox">Sin una proyección defendible con los datos y el modelo actual. Puedes examinar sus estados, métricas y competidores.</div>
        ) : (
          <>
            <div className="cards">
              <div className="card"><small>{R.ctx ? "Score adaptativo · de 100" : "Score de factores"}</small><b>{Math.round(R.score[i] * 100)}</b><em>{rank >= 0 ? `#${rank + 1} de ${total.toLocaleString("es")}` : "fuera del filtro"}</em></div>
              <div className="card"><small>Integridad de datos</small><b className={conf.conf < 0.6 ? "neg" : ""}>{Math.round(conf.conf * 100)}</b><em>{R.flagged[i] ? "Revisar la tesis" : conf.why.length ? `${conf.why.length} alerta${conf.why.length > 1 ? "s" : ""}` : "sin alertas"}</em></div>
              <div className="card"><small>Retorno anual del promedio</small><b className={cagrClass(ev.cagr)}>{fmtPct(ev.cagr * 100)}</b><em>{fmtX(ev.E)} a {H}a · sin calibrar</em></div>
              <div className="card"><small>Kelly individual teórico</small><b>{Math.round(ev.kelly * 100)}%</b><em>{cd ? "ver el calibrado abajo" : "sin calibrar"}</em></div>
            </div>

            {cd && <CalibratedBox dist={cd} pct={cal.pct[i]} H={H} kelly={calKelly(cd, H)} modelCagr={ev.cagr} capital={settings.capital} />}
            <div className="valuation-grid" id="valuation">
            <div className="box">
              <h4>04 · Valor de cada dólar en {H} años</h4>
              <div className="scenario-bars">
              {[["Alcista",ev.bull,"var(--bull)"],["Base",ev.base,"var(--base)"],["Bajista",ev.bear,"var(--bear)"],["Ruina",.1,"var(--muted)"]].map(([name,x,color])=>{
                const max=Math.max(2,ev.bull,ev.base,ev.bear);
                return <div key={name}><span>{name}</span><div><i style={{width:x/max*100+"%",background:color}}/><b style={{left:100/max+"%"}}/></div><strong>{fmtX(x)}</strong></div>
              })}</div>
              <p className="sub">La marca vertical indica el capital inicial (1×). Probabilidades supuestas, sin calibración.</p>
              <table className="simple">
                <thead><tr><th>Escenario</th><th>Probabilidad</th><th>Múltiplo</th><th>Retorno anual</th><th>${settings.capital.toLocaleString("es")} se vuelven</th></tr></thead>
                <tbody>
                  {[["Alcista — la tesis funciona", ev.probs.bull, ev.bull, "var(--bull)"], ["Base — fundamentales actuales con reversión a la media", ev.probs.base, ev.base, "var(--base)"], ["Bajista — el crecimiento se frena y el múltiplo se comprime", ev.probs.bear, ev.bear, "var(--bear)"], ["Ruina — quiebra, fraude o dilución masiva (−90%)", ev.probs.ruin, 0.1, "#94a3b8"]].map(([n, p, m, c]) => (
                    <tr key={n}><td style={{ color: c, fontFamily: "var(--sans)" }}>{n}</td><td>{Math.round(p * 100)}%</td><td>{fmtX(m)}</td><td>{fmtPct((Math.pow(m, 1 / H) - 1) * 100)}</td><td>${Math.round(settings.capital * m).toLocaleString("es")}</td></tr>
                  ))}
                  <tr className="tot"><td style={{ fontFamily: "var(--sans)", color: "var(--exp)" }}>Valor esperado (ponderado)</td><td>100%</td><td>{fmtX(ev.E)}</td><td>{fmtPct(ev.cagr * 100)}</td><td>${Math.round(settings.capital * ev.E).toLocaleString("es")}</td></tr>
                </tbody>
              </table>
            </div>

            <div className="box">
              <h4>Trayectorias del capital · escala logarítmica</h4>
              <PathChart H={H} capital={settings.capital} series={[
                { name: "Alcista", color: "var(--bull)", data: ev.paths.bull, dash: "4 3" },
                { name: "Base", color: "var(--base)", data: ev.paths.base, dash: "4 3" },
                { name: "Bajista", color: "var(--bear)", data: ev.paths.bear, dash: "4 3" },
                { name: "Esperado", color: "var(--exp)", data: ev.paths.exp, bold: true },
              ]} />
              <table className="simple" style={{ marginTop: 8 }}>
                <thead><tr><th>Año</th>{ev.paths.exp.map((_, t) => <th key={t}>{t + 1 > H ? H : t + 1}</th>)}</tr></thead>
                <tbody>
                  <tr><td>Múltiplo esperado</td>{ev.paths.exp.map((v, t) => <td key={t}>{fmtX(v)}</td>)}</tr>
                  <tr><td>Retorno de ese año</td>{ev.paths.exp.map((v, t) => <td key={t} className={cagrClass(v / (t ? ev.paths.exp[t - 1] : 1) - 1)}>{fmtPct((v / (t ? ev.paths.exp[t - 1] : 1) - 1) * 100, 0)}</td>)}</tr>
                </tbody>
              </table>
            </div>
            </div>
          </>
        )}

        {ev?.adaptive && <AdaptivePanel D={D} R={R} i={i} settings={settings} ev={ev} />}
        <details className="box" id="business" open><summary>Descripción de la empresa · Yahoo Finance</summary>
          <div className="prose">{co == null ? "Cargando…" : co.desc || "Sin descripción en la fuente."}</div>
        </details>
        <SignalsBox co={co} isUS={isUS} />

        {factors.length > 0 && (
          <div className="box">
            <h4>Por qué tiene este score (percentil vs. {D.n.toLocaleString("es")} acciones)</h4>
            {factors.map((f) => (
              <div className="factor" key={f.k} title={cat[f.k]?.desc}>
                <span>{cat[f.k]?.label} <span className="small">· {Math.round((f.w / wTot) * 100)}%</span></span>
                <span className="fb"><i style={{ width: `${Number.isNaN(f.r) ? 0 : f.r * 100}%`, background: Number.isNaN(f.r) ? "transparent" : f.r > 0.66 ? "var(--accent)" : f.r > 0.33 ? "var(--warn)" : "var(--neg)" }} /></span>
                <b style={{ fontFamily: "var(--mono)", fontSize: 11, textAlign: "right" }}>{Number.isNaN(f.r) ? "n/d" : Math.round(f.r * 100)}</b>
              </div>
            ))}
          </div>
        )}

        {conf.why.length > 0 && (
          <div className="box">
            <h4>Alertas de integridad de datos</h4>
            {conf.why.map((w) => <span key={w} className="tag">{w}</span>)}
          </div>
        )}

        <Benchmark D={D} meta={meta} R={R} i={i} settings={settings} onOpen={onOpen} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn" disabled={!!R.flagged[i] && !excluded} onClick={() => update((s) => ({ excluded: excluded ? s.excluded.filter((x) => x !== D.sym[i]) : [...s.excluded, D.sym[i]] }))}>
            {excluded ? "↺ Volver a permitir en la cartera" : R.flagged[i] ? "En revisión · fuera de la cartera" : inPortfolio ? "✕ Sacar de la cartera" : "✕ Excluir de la cartera"}
          </button>
          <a className="btn" href={tv} target="_blank" rel="noreferrer">Ver en TradingView ↗</a>
        </div>
      </div>
    </dialog>
  );
}
