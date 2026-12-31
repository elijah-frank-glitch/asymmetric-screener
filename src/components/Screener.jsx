import React, { useMemo, useRef, useState, useEffect } from "react";
import Vista from "../vista/Vista.jsx";
import Ridges from "../sections/Ridges.jsx";
import "../sections/sections.css";
import { SieveGuide } from "../guide/Guide.jsx";
import { countryEs } from "../countries.js";
import { useWatch, toggleWatch } from "../watch.js";
import { fmtUsd, fmtPct, fmtX, fmtMetric, cagrClass } from "../format.js";

import { Worlds } from "./IdeaWorlds.jsx";
import { IDENTITY_IDS } from "../world/identity.js";
import { ensureMetrics } from "../data.js";

const PLAIN = { criteria: [] };
const ROW = 49;
function Range({bear,base,bull}) {
  const pos=v=>Math.max(0,Math.min(100,(Math.log2(Math.max(.01,v))+2)*100/6));
  return <div className="price-band" title={"Bajista "+fmtX(bear)+" · base "+fmtX(base)+" · alcista "+fmtX(bull)}>
    <span>{fmtX(bear,1)}</span><div><i style={{left:pos(bear)+"%",width:Math.max(0,pos(bull)-pos(bear))+"%"}}/><b style={{left:pos(base)+"%"}}/></div><span>{fmtX(bull,1)}</span>
  </div>;
}
const COLORS = ["#34d399", "#22d3ee", "#60a5fa", "#a78bfa", "#f472b6", "#fbbf24", "#fb923c", "#4ade80"];
export const avColor = (s) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

export default function Screener({ D, meta, R, ranked: input, held, universe, total, outside = 0, rankPos, settings, update, sel, setSel, sort, setSort, rankVal, pickSet, busy, dataVer, cmpSet, toggleCmp, cmpFull, cal, openGalaxy }) {
  const cat = useMemo(() => Object.fromEntries(meta.catalog.map((m) => [m.id, m])), [meta]);
  const [q, setQ] = useState(settings.filters.search || "");
  const [showAdd, setShowAdd] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => update((s) => ({ filters: { ...s.filters, search: q } })), 200);
    return () => clearTimeout(t);
  }, [q]);

  const H = settings.horizon;
  const [view,setView]=useState("all");
  const watch=useWatch();
  const saved=useMemo(()=>new Set(watch.lists[0].syms),[watch]);
  const toggleSaved=(s)=>toggleWatch(s);
  const savedRows=useMemo(()=>D.sym.map((s,i)=>saved.has(s)?i:-1).filter(i=>i>=0),[saved,D]);
  const doubles=useMemo(()=>R?universe.filter(i=>R.base[i]>=2):[],[universe,R]);
  const ranked=useMemo(()=>{
    if(view==="all")return input;
    const source=view==="saved"?savedRows:view==="held"?held:doubles;
    const query=(settings.filters.search||"").trim().toLowerCase();
    return query?source.filter(i=>D.ticker[i].toLowerCase().includes(query)||D.name[i].toLowerCase().includes(query)):source;
  },[view,savedRows,held,doubles,input,D,settings.filters.search]);
  const bins=useMemo(()=>{
    const counts=[0,0,0,0];
    if(R) for(const i of universe) counts[R.base[i]<1?0:R.base[i]<2?1:R.base[i]<3?2:3]++;
    return counts;
  },[R,universe]);
  // puesto real en el ranking completo (no en la lista filtrada por el buscador); -1 = no pasa tus filtros
  const posOf = useMemo(() => ({ get: (i) => (rankPos ? rankPos[i] : ranked.indexOf(i)) }), [rankPos, ranked]);
  const cols = useMemo(() => {
    const base = [
      {k:"star",l:"☆",w:"34px",nosort:true},
      ...(toggleCmp ? [{ k: "cmp", l: "⚖", w: "34px", nosort: true }] : []),
      { k: "rank", l: "#", w: "54px", num: true, v: (i) => { const p = posOf.get(i); return p >= 0 ? p + 1 : Infinity; } },
      { k: "name", l: "Empresa", w: "224px", v: (i) => D.name[i] },
      { k: "country", l: "País", w: "120px", v: (i) => countryEs(meta.countries[D.country[i]]) },
      { k: "industry", l: "Industria", w: "170px", v: (i) => meta.industryEs[D.industry[i]] },
      { k: "mcap", l: "Cap. mercado", w: "100px", num: true, v: (i) => D.cols.mcap[i], f: fmtUsd },
      ...(cal ? [
        { k: "calm", l: "Ret. calibrado", w: "112px", num: true, v: (i) => cal.med[i], tip: `Mediana anual estimada con la prueba histórica de EE.UU. (bajas simuladas) para las acciones en el mismo percentil del ranking, a ${H} años.` },
        { k: "p2x", l: `P(≥2x) ${H}a`, w: "90px", num: true, v: (i) => cal.p2x[i], tip: `Frecuencia estimada de duplicación a ${H} años para ese percentil de EE. UU. con bajas simuladas.` },
        { k: "ploss", l: "P(pérdida)", w: "90px", num: true, v: (i) => cal.pLoss[i], tip: `Probabilidad histórica de terminar con menos dinero del invertido a ${H} años.` },
      ] : []),
      { k: "cagr", l: `Ret. modelo`, w: "112px", num: true, v: (i) => R.cagr[i], tip: "Retorno anual esperado por la proyección de escenarios del modelo. NO calibrado: en la prueba histórica el decil superior del modelo esperaba mucho más de lo que realizó." },
      { k: "E", l: `Múltiplo ${H}a`, w: "100px", num: true, v: (i) => R.E[i], tip: "Múltiplo esperado por el modelo (no calibrado)." },
      { k: "scen", l: "Baja · Base · Alza", w: "220px", num: true, v: (i) => R.base[i], tip: "Escenarios del modelo (no calibrados)." },
      { k: "score", l: "Score", w: "102px", num: true, v: (i) => R.score[i] },
      { k: "conf", l: "Integridad", w: "102px", num: true, v: (i) => R.conf[i], tip: "Integridad de datos: puntaje heurístico (no una probabilidad) que baja con patrones típicos de datos erróneos o no recurrentes." },
      { k: "kelly", l: cal ? "Kelly cal." : "Kelly f*", w: "80px", num: true, v: (i) => (cal ? cal.kelly[i] : R.kelly[i]), tip: cal ? "Fracción Kelly individual (contra efectivo al 3%) con la distribución histórica calibrada." : "Fracción Kelly individual con los escenarios del modelo." },
    ];
    const extra = settings.columns.filter((id) => cat[id]).map((id) => ({ k: id, l: cat[id].label, w: "120px", num: true, v: (i) => D.cols[id]?.[i], f: (x) => fmtMetric(x, id, cat[id].unit), metric: true }));
    const order=["star","cmp","rank","name","score","E","scen","cagr","conf","industry","country","mcap"];
    const key=c=>order.includes(c.k)?order.indexOf(c.k):order.length;
    return [...base.sort((a,b)=>key(a)-key(b)),...extra.filter(c=>!base.some(b=>b.k===c.k))];
  }, [D, R, meta, settings.columns, cat, H, dataVer, toggleCmp, cal, posOf]);

  const rows = useMemo(() => {
    if (!R || sort.key === "rank") return sort.dir === -1 ? ranked : [...ranked].reverse();
    // (ranked ya viene en orden de puesto, con las de "fuera" al final)
    const c = cols.find((c) => c.k === sort.key);
    if (!c) return ranked;
    const arr = [...ranked];
    const val = (i) => c.v(i);
    arr.sort((a, b) => {
      const va = val(a), vb = val(b);
      const na = va == null || Number.isNaN(va), nb = vb == null || Number.isNaN(vb);
      if (na !== nb) return na ? 1 : -1;
      if (typeof va === "string") return sort.dir * va.localeCompare(vb);
      return sort.dir * (va - vb);
    });
    return arr;
  }, [ranked, sort, cols]);

  // virtualización
  const wrap = useRef(null), [mode, setMode] = useState("table"), [many, setMany] = useState(13), [faces, setFaces] = useState(false);
  useEffect(() => { if (mode === "worlds" && !faces) ensureMetrics(D, IDENTITY_IDS).then(() => setFaces(true)).catch(() => {}); }, [mode, faces, D]);
  useEffect(() => setMany(13), [view, settings.filters, sort, mode]);
  const [scroll, setScroll] = useState({ top: 0, h: 800 });
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const on = () => setScroll({ top: el.scrollTop, h: el.clientHeight });
    on(); el.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { el.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);
  useEffect(()=>{if(wrap.current) wrap.current.scrollTop=0;},[view,settings.filters,sort,H]);
  const start = Math.max(0, Math.floor(scroll.top / ROW) - 15);
  const end = Math.min(rows.length, Math.ceil((scroll.top + scroll.h) / ROW) + 15);
  const tpl = cols.map(c=>c.k==="name"?"var(--co-width,224px)":c.k==="score"?"var(--score-width,102px)":c.w).join(" ");

  const clickHead = (k) => k !== "cmp" && k !== "star" && setSort((s) => (s.key === k ? { key: k, dir: -s.dir } : { key: k, dir: k === "name" || k === "country" || k === "industry" ? 1 : -1 }));

  const cell = (c, i) => {
    const pos = posOf.get(i) ?? -1;
    switch (c.k) {
      case "star": return <button className={"save-star "+(saved.has(D.sym[i])?"active":"")} aria-label={"Seguir "+D.ticker[i]} aria-pressed={saved.has(D.sym[i])} onClick={e=>{e.stopPropagation();toggleSaved(D.sym[i]);}}>{saved.has(D.sym[i])?"★":"☆"}</button>;
      case "cmp": {
        const on = cmpSet?.has(D.sym[i]);
        return (
          <input type="checkbox" className="cmpbox" checked={!!on} disabled={!on && cmpFull}
            title={on ? "Quitar de la comparación" : cmpFull ? "Máximo 4 empresas" : "Agregar a la comparación"}
            aria-label={`Comparar ${D.ticker[i]}`}
            onClick={(e) => e.stopPropagation()} onChange={() => toggleCmp(D.sym[i])} />
        );
      }
      case "rank": return pos >= 0 ? <span title={`Puesto ${pos + 1} de ${(total ?? ranked.length).toLocaleString("es")} con tus filtros`}>{pos + 1}</span> : <span className={R.flagged[i]?"review-tag":"neu"} title="Fuera del ranking. Consulta la ficha">{R.flagged[i]?"Rev.":"fuera"}</span>;
      case "name": return (
        <div className="co" role="button" tabIndex={0} aria-label={"Abrir "+D.name[i]} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setSel(i);}}}>
          <div className="av" style={{ background: avColor(D.ticker[i]) }}>{D.ticker[i].slice(0, 2)}</div>
          <div className="nm"><b>{D.ticker[i]} <span className="small" style={{ fontWeight: 400 }}>{meta.exchanges[D.exchange[i]]}</span></b><span title={D.name[i]}>{D.name[i]}</span></div>
        </div>
      );
      case "country": return <span className="neu">{countryEs(meta.countries[D.country[i]])}</span>;
      case "industry": return <span className="neu" title={meta.industries[D.industry[i]]}>{meta.industryEs[D.industry[i]]}</span>;
      case "cagr": return <span className={cagrClass(R.cagr[i])}>{Number.isNaN(R.cagr[i]) ? "—" : fmtPct(R.cagr[i] * 100)}</span>;
      case "E": return <span className={cagrClass(R.cagr[i])}>{fmtX(R.E[i])}</span>;
      case "scen": return Number.isNaN(R.base[i]) ? "—" : <Range bear={R.bear[i]} base={R.base[i]} bull={R.bull[i]}/>;
      case "score": return !Number.isFinite(R.score[i])?"—":<span style={{ display: "flex", gap: 6, alignItems: "center" }}><span className="bar"><i style={{ width: `${R.score[i] * 100}%` }} /></span>{Math.round(R.score[i] * 100)}</span>;
      case "conf": { const c2 = R.conf[i]; return <span className={`conf ${c2 >= 0.75 ? "h" : c2 >= 0.5 ? "m" : "l"}`}>{Math.round(c2 * 100)}%</span>; }
      case "kelly": { const k = c.v(i); return Number.isNaN(k) ? "—" : `${Math.round(k * 100)}%`; }
      case "calm": { const x = cal.med[i]; return Number.isNaN(x) ? "—" : <span className={cagrClass(x)}>{fmtPct(x * 100)}</span>; }
      case "p2x": case "ploss": { const x = c.v(i); return Number.isNaN(x) ? "—" : `${Math.round(x * 100)}%`; }
      default: { const v = c.v(i); return c.f ? c.f(v) : v; }
    }
  };

  const addable = meta.catalog.filter((m) => !settings.columns.includes(m.id));
  const ranges = settings.filters.ranges;

  return (
    <>
      <Vista id="screener" title="Filtrar" scroller={wrap} lead={<><b>Oportunidades asimétricas, {settings.preset==="adaptive"?"modelo adaptativo":"modelo de factores"} a {H} {H===1?"año":"años"}.</b> Proyecciones sin calibrar: el score no es una probabilidad.</>}
        short={<><span>Base ≥ 2× <b>{total?((doubles.length/total)*100).toFixed(1).replace(".",","):"—"} %</b></span><span>Empresas <b>{total.toLocaleString("es")}</b></span></>}
        tools={<div className="universe-band">
          <div className="band-label"><span>Caso base · múltiplo final</span><strong>{total?((doubles.length/total)*100).toFixed(1):"—"}% ≥ 2×</strong></div>
          <div className="band-track">{bins.map((n,j)=><i key={j} className={"bin-"+j} style={{width:(total?100*n/total:0)+"%"}}/>)}</div>
          <div className="band-caption">{["<1×","1–2×","2–3×","≥3×"].map((t,j)=><span key={t}><i className={"bin-"+j}/>{t} <b>{bins[j].toLocaleString("es")}</b></span>)}</div>
        </div>}>
        {R && <Ridges D={D} R={R} meta={meta} universe={universe} chosen={settings.filters.sectors} onPick={(s) => update((x) => ({ filters: { ...x.filters, sectors: x.filters.sectors.includes(s) ? x.filters.sectors.filter((y) => y !== s) : [...x.filters.sectors, s] } }))} />}
      </Vista>
      {R && <SieveGuide D={D} />}
      <div className="watch-tabs">{[["all","Ranking",total],["double","Base ≥ 2×",doubles.length],["held","En revisión",held.length],["saved","★ Seguimiento",savedRows.length]].map(([k,l,n])=>
        <button key={k} className={view===k?"on":""} aria-pressed={view===k} onClick={()=>setView(k)}>{l} <b>{n.toLocaleString("es")}</b></button>)}</div>
      <div className="toolbar">
        <input className="search" placeholder="Buscar ticker o empresa…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="info">{view==="held"?"Fuera de cartera por riesgo o datos insuficientes":view==="saved"?"Lista local, independiente de los filtros":view==="all"&&outside?outside+" coincidencias fuera del ranking":"◆ Caso base · línea vertical en 1×"}</span>
        {busy && <span className="calc">recalculando…</span>}
        <span style={{ flex: 1 }} />
        <div className="iw-view" role="group" aria-label="Cómo ver la lista"><button aria-pressed={mode === "table"} onClick={() => setMode("table")}>Tabla</button><button aria-pressed={mode === "worlds"} onClick={() => setMode("worlds")}>Mundos</button><button onClick={() => openGalaxy({ ids: rows.slice(0, 1500), title: "Tu filtro" })}>En la galaxia</button></div>
        <button className="btn small" onClick={() => { setShowFilter((x) => !x); setShowAdd(false); }}>⧩ Filtro por métrica {ranges.length ? `(${ranges.length})` : ""}</button>
        <button className="btn small" onClick={() => { setShowAdd((x) => !x); setShowFilter(false); }}>＋ Columna</button>
      </div>
      {(showAdd || showFilter || ranges.length > 0 || settings.columns.length > 0) && (
        <div className="toolbar" style={{ paddingTop: 6, paddingBottom: 8, gap: 6 }}>
          {showAdd && (
            <MetricPicker meta={meta} options={addable} placeholder="Agregar columna…" onPick={(id) => update((s) => ({ columns: [...s.columns, id] }))} />
          )}
          {showFilter && (
            <MetricPicker meta={meta} options={meta.catalog} placeholder="Filtrar por métrica…" onPick={(id) => update((s) => ({ filters: { ...s.filters, ranges: [...s.filters.ranges, { id, min: "", max: "" }] } }))} />
          )}
          {settings.columns.map((id) => (
            <span key={id} className="tag">{cat[id]?.label} <a href="#" onClick={(e) => { e.preventDefault(); update((s) => ({ columns: s.columns.filter((x) => x !== id) })); }}>✕</a></span>
          ))}
          {ranges.map((r, k) => (
            <span key={k} className="tag" style={{ display: "inline-flex", gap: 4, alignItems: "center", color: "var(--text)" }}>
              {cat[r.id]?.label}
              <input style={{ width: 70 }} placeholder="mín" value={r.min} onChange={(e) => update((s) => ({ filters: { ...s.filters, ranges: s.filters.ranges.map((x, j) => (j === k ? { ...x, min: e.target.value } : x)) } }))} />
              <input style={{ width: 70 }} placeholder="máx" value={r.max} onChange={(e) => update((s) => ({ filters: { ...s.filters, ranges: s.filters.ranges.map((x, j) => (j === k ? { ...x, max: e.target.value } : x)) } }))} />
              <span className="small">{unitHint(cat[r.id]?.unit)}</span>
              <a href="#" onClick={(e) => { e.preventDefault(); update((s) => ({ filters: { ...s.filters, ranges: s.filters.ranges.filter((_, j) => j !== k) } })); }}>✕</a>
            </span>
          ))}
        </div>
      )}
      <div className="tablewrap" ref={wrap}>
        {R && !rows.length && <div className="loading">{view==="saved"&&!savedRows.length?"Pulsa ☆ junto al nombre de una empresa para seguirla.":"Sin coincidencias. Prueba otro nombre o ajusta tus filtros."}</div>}
        {!R ? <div className="loading">Calculando el modelo sobre {D.n.toLocaleString("es")} acciones…</div> : mode === "worlds" ? <div className="sc-worlds"><Worlds {...{ D, meta, R, cat, cmpSet, toggleCmp }} rows={rows.slice(0, many).map((i) => ({ i }))} limit={many} idea={PLAIN} full={cmpFull} ready={faces} open={setSel} travel={(i) => openGalaxy({ i })} note={(i) => rankPos[i] >= 0 ? `Puesto ${(rankPos[i] + 1).toLocaleString("es")} de ${total.toLocaleString("es")}` : "Fuera del ranking"} />{many < rows.length && <button className="ml-more" onClick={() => setMany(many + 12)}>Mostrar 12 más, van {many} de {rows.length.toLocaleString("es")}</button>}</div> : (
          <div className="tgrid" style={{ gridTemplateColumns: tpl }}>
            {cols.map((c) => (
              <div key={c.k} className={`th thead col-${c.k} ${c.num ? "num" : ""} ${c.k === "cmp" ? "cmpcol" : ""} ${sort.key === c.k ? "sorted" : ""}`} onClick={() => clickHead(c.k)} title={c.k === "cmp" ? "Seleccionar hasta 4 empresas para comparar" : c.k==="star"?"Guardar en seguimiento":c.tip || c.l}>
                {c.l}{sort.key === c.k ? (sort.dir === -1 ? " ↓" : " ↑") : ""}
              </div>
            ))}
            {start > 0 && <div style={{ gridColumn: "1 / -1", height: start * ROW }} />}
            {rows.slice(start, end).map((i) => (
              <div key={i} className={`trow ${sel === i ? "sel" : ""} ${pickSet.has(i) ? "pick" : ""}`} onClick={() => setSel(i)}>
                {cols.map((c) => <div key={c.k} className={`td col-${c.k} ${c.num ? "num" : ""} ${c.k === "cmp" ? "cmpcol" : ""}`} onClick={c.k === "cmp" ? (e) => { e.stopPropagation(); if (e.target === e.currentTarget && (cmpSet?.has(D.sym[i]) || !cmpFull)) toggleCmp(D.sym[i]); } : undefined}>{cell(c, i)}</div>)}
              </div>
            ))}
            {end < rows.length && <div style={{ gridColumn: "1 / -1", height: (rows.length - end) * ROW }} />}
          </div>
        )}
      </div>
    </>
  );
}

function unitHint(u) {
  return u === "pct" ? "%" : u === "usd" ? "USD" : u === "x" ? "x" : "";
}

export function MetricPicker({ meta, options, onPick, placeholder }) {
  const [v, setV] = useState("");
  return (
    <select value={v} onChange={(e) => { if (e.target.value) { onPick(e.target.value); setV(""); } }} style={{ maxWidth: 320 }}>
      <option value="">{placeholder}</option>
      {meta.categories.map((c) => (
        <optgroup key={c} label={c}>
          {options.filter((m) => m.cat === c).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
