import React, { useEffect, useMemo, useState } from "react";
import "./home.css";
import { ensureMetrics } from "../data.js";
import { useWatch, toggleWatch, addWatch, createList, removeList, renameList, MAX_LISTS } from "../watch.js";
import { useFile, useResearch } from "../ml/research.js";
import { region, unpack } from "../ml/live.js";
import { adjusted, calibrator } from "../ml/calibrate.js";
import { priceHistory } from "../priceHistory.js";
import { fmtUsd, fmtX, money } from "../format.js";
import Vista, { Readouts } from "../vista/Vista.jsx";
import Refuge from "../sections/Refuge.jsx";
import { bookReadouts } from "../sections/Positions.jsx";
import { countryEs } from "../countries.js";
import { avColor } from "./Screener.jsx";
import { Choice } from "./MLStudy.jsx";
import TopSearch from "./TopSearch.jsx";
import { JournalCard, Backup } from "./Journal.jsx";

const ok = Number.isFinite, DAY = 864e5, H = 5;
const num = (x, d = 1) => Math.abs(x).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (x, d = 1) => (ok(x) ? (x > 0 ? "+" : x < 0 ? "−" : "") + num(x, Math.abs(x) >= 100 ? 0 : d) + " %" : "—");
const tone = (x) => (!ok(x) || x === 0 ? "" : x > 0 ? "good" : "bad");
const prob = (p) => (ok(p) ? Math.round(100 * p) + " %" : "—");
const PERIODS = [["perf_1m", "1M"], ["perf_6m", "6M"], ["perf_ytd", "Año"], ["perf_1y", "1A"], ["perf_3y", "3A"], ["perf_5y", "5A"]];
const RANKED = "ranking", ALL = "all", TOP = 50;

const Avatar = ({ D, i }) => <span className="av" style={{ background: avColor(D.ticker[i]) }}>{D.ticker[i].slice(0, 2)}</span>;
export function Heart({ on, onClick, label }) {
  return <button className={"heart" + (on ? " on" : "")} aria-pressed={on} aria-label={label} title={label} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-9.2-9A5.2 5.2 0 0 1 12 6.4 5.2 5.2 0 0 1 21.2 11C19.5 15.4 12 20 12 20Z" /></svg></button>;
}
function Company({ D, i, onOpen, sub }) {
  return <button className="hm-co" onClick={(e) => { e.stopPropagation(); onOpen(i); }}><Avatar D={D} i={i} /><span><b>{D.ticker[i]}</b><small>{sub ?? D.name[i]}</small></span></button>;
}
function Spark({ d }) {
  if (!d) return <span className="hm-none">sin serie</span>;
  const { pts, rough } = d, t0 = pts[0][0], span = pts.at(-1)[0] - t0, l = pts.map((p) => Math.log(p[1])), lo = Math.min(...l), hi = Math.max(...l), n = Math.round(span), total = 100 * (pts.at(-1)[1] / pts[0][1] - 1);
  return <svg className={"hm-spark " + (total >= 0 ? "up" : "down") + (rough ? " rough" : "")} viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={`${signed(total, 0)} en ${n} meses`}><title>{`${signed(total, 0)} en ${n} meses${rough ? " · línea aproximada" : ""}`}</title>
    <polyline points={l.map((v, k) => `${((100 * (pts[k][0] - t0)) / span).toFixed(1)},${(28 - (26 * (v - lo)) / (hi - lo || 1)).toFixed(1)}`).join(" ")} /></svg>;
}

// ---------- Qué mirar: solo cruces de datos que ya tenemos, sin noticias ni juicios
const KINDS = [["move", "Precio"], ["est", "Analistas"], ["earn", "Reportes"], ["data", "Datos"]];
function eventsOf(D, R, list, now) {
  const out = [], c = D.cols;
  for (const i of list) {
    const m = c.perf_1m?.[i], e = c.eps_rev30[i], t = c.next_earn?.[i], days = Math.ceil((t * 1000 - now) / DAY);
    if (Math.abs(m) >= 10) out.push({ i, kind: "move", w: Math.abs(m), t: `${m > 0 ? "Subió" : "Cayó"} ${num(m)} % en un mes`, d: `En seis meses: ${signed(c.perf_6m?.[i])}. En un año: ${signed(c.perf_1y?.[i])}. El cambio está en ${D.cur[i] || "moneda local"} y no incluye dividendos. No tenemos la causa: búscala antes de decidir.`, tone: tone(m) });
    if (Math.abs(e) >= 5) out.push({ i, kind: "est", w: Math.abs(e), t: `Analistas ${e > 0 ? "suben" : "recortan"} ${num(e)} % su beneficio estimado`, d: `Es el cambio en 30 días del beneficio por acción que esperan para el ejercicio en curso. Cuando el beneficio es cercano a cero, un cambio pequeño produce un porcentaje enorme.`, tone: tone(e) });
    if (days >= 0 && days <= 30) out.push({ i, kind: "earn", w: 100 - days, t: days === 0 ? "Presenta resultados hoy" : `Presenta resultados en ${days} ${days === 1 ? "día" : "días"}`, d: `Fecha prevista: ${new Date(t * 1000).toLocaleDateString("es", { day: "numeric", month: "long" })}. La empresa puede cambiarla; confírmala en su web de inversionistas.`, tone: "" });
    if (R.flagged[i] || R.conf[i] < 0.6) out.push({ i, kind: "data", w: 100 - 100 * R.conf[i], t: `Datos por revisar · integridad ${Math.round(100 * R.conf[i])} de 100`, d: `El modelo encontró cifras atípicas o incompletas${R.flagged[i] ? " y la deja fuera del portafolio" : ""}. El motivo está en la ficha.`, tone: "warn" });
  }
  const seen = {};
  // intercala los tipos para que uno solo no tape a los demás
  return out.sort((a, b) => b.w - a.w).map((x) => ({ ...x, n: (seen[x.kind] = (seen[x.kind] ?? 0) + 1) })).sort((a, b) => a.n - b.n);
}
function Watchful({ D, R, list, ready, onOpen }) {
  const [kind, setKind] = useState("all"), [open, setOpen] = useState(null), [n, setN] = useState(6);
  const all = useMemo(() => (ready ? eventsOf(D, R, list, Date.now()) : []), [D, R, list, ready]);
  useEffect(() => { setN(6); setOpen(null); }, [list, kind]);
  const rows = kind === "all" ? all : all.filter((x) => x.kind === kind);
  return (
    <section className="hm-card hm-what"><h3>Qué mirar</h3>
      <div className="hm-chips">{[["all", "Todo"], ...KINDS].map(([k, l]) => { const c = k === "all" ? all.length : all.filter((x) => x.kind === k).length; return <button key={k} aria-pressed={kind === k} disabled={!c && k !== "all"} onClick={() => setKind(k)}>{l} <b>{c}</b></button>; })}</div>
      {!ready ? <p className="hm-empty">Cargando precios y fechas…</p> : !rows.length ? <p className="hm-empty">Nada destacado en esta lista.</p> :
        <ul>{rows.slice(0, n).map((x) => { const id = x.i + x.kind; return (
          <li key={id} className={open === id ? "open" : ""}>
            <button className="hm-line" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}><Avatar D={D} i={x.i} /><b>{D.ticker[x.i]}</b><span className={x.tone}>{x.t}</span></button>
            {open === id && <div className="hm-more"><p><b>{D.name[x.i]}</b>. {x.d}</p><button className="btn small" onClick={() => onOpen(x.i)}>Abrir ficha</button></div>}
          </li>); })}</ul>}
      {rows.length > n && <button className="hm-show" onClick={() => setN(n + 10)}>Mostrar más ({rows.length - n})</button>}
    </section>
  );
}
function Upcoming({ D, list, ready, onOpen }) {
  const rows = useMemo(() => { const now = Date.now(); return !ready ? [] : list.filter((i) => D.cols.next_earn[i] * 1000 > now - DAY).sort((a, b) => D.cols.next_earn[a] - D.cols.next_earn[b]).slice(0, 7); }, [D, list, ready]);
  return <section className="hm-card"><h3>Próximos reportes</h3>
    {rows.length ? <ul className="hm-dates">{rows.map((i) => { const d = new Date(D.cols.next_earn[i] * 1000); return <li key={i}><time dateTime={d.toISOString().slice(0, 10)}><b>{d.getDate()}</b>{d.toLocaleDateString("es", { month: "short" })}</time><Company D={D} i={i} onOpen={onOpen} /></li>; })}</ul> : <p className="hm-empty">{ready ? "Sin fechas futuras en los datos de esta lista." : "Cargando fechas…"}</p>}
  </section>;
}
function Movers({ D, R, list, scope, onOpen }) {
  const [p, setP] = useState("perf_1m"), [ready, setReady] = useState("");
  useEffect(() => { let on = true; ensureMetrics(D, [p]).then(() => on && setReady(p)).catch(() => {}); return () => { on = false; }; }, [D, p]);
  const rows = useMemo(() => (ready !== p ? null : list.filter((i) => ok(D.cols[p][i]) && !(R.conf[i] < 0.75)).sort((a, b) => D.cols[p][b] - D.cols[p][a])), [ready, p, list, D, R]);
  const up = rows?.filter((i) => D.cols[p][i] > 0).slice(0, 5) ?? [], down = rows?.filter((i) => D.cols[p][i] < 0).slice(-5).reverse() ?? [];
  const col = (title, a, cls) => { const max = Math.max(...a.map((i) => Math.abs(D.cols[p][i])), 1); return <div><h4>{title}</h4>{a.length ? a.map((i) => <div className="hm-move" key={i}><Company D={D} i={i} onOpen={onOpen} /><div><i className={cls} style={{ width: (100 * Math.abs(D.cols[p][i])) / max + "%" }} /></div><b className={cls}>{signed(D.cols[p][i])}</b></div>) : <p className="hm-empty">{rows ? "Ninguna en este plazo." : "Cargando…"}</p>}</div>; };
  return <section className="hm-card"><div className="hm-head"><h3>Mayores movimientos</h3><Choice title="Plazo" choices={PERIODS} value={p} set={setP} /></div>
    <div className="hm-two">{col("Más suben", up, "good")}{col("Más caen", down, "bad")}</div>
    <p className="hm-fine">{scope} Cambio de precio en moneda local, sin dividendos. Se omiten las empresas con integridad de datos menor a 75.</p></section>;
}
function ModelPicks({ list, odds, usRate, D, onOpen, openTab }) {
  const have = list.filter((i) => odds?.has(i));
  const col = (title, note, a, k) => <div><h4>{title}</h4>{a.map((i) => <div className="hm-pick" key={i}><Company D={D} i={i} onOpen={onOpen} /><b className={k ? "" : "good"}>{prob(odds.get(i).p[k])}</b></div>)}<p className="hm-fine">{note}</p></div>;
  // solo se ordena por una meta cuando el modelo distingue empresas; si no, se dice
  const by = (j, dir) => have.filter((i) => !odds.get(i).same[j]).sort((a, b) => dir * (odds.get(a).p[j] - odds.get(b).p[j]) || dir * (odds.get(a).raw[j] - odds.get(b).raw[j])).slice(0, 5);
  return <section className="hm-card"><div className="hm-head"><h3>Según el modelo, a {H} años</h3><button className="hm-link" onClick={() => openTab("ml")}>Ver probabilidades →</button></div>
    {have.length ? <div className="hm-two">{by(0, -1).length ? col("Más opciones de duplicar", "Probabilidad de 2× o más.", by(0, -1), 0) : <div><h4>Más opciones de duplicar</h4><p className="hm-empty">A {H} años el modelo no distingue qué empresa se duplicará, así que no hay un orden que mostrar. En EE. UU. lo logró cerca de {prob(usRate)} de las empresas de la prueba.</p></div>}{col("Menos riesgo de perder", "Probabilidad de terminar con pérdida.", by(3, 1), 3)}</div> : <p className="hm-empty">{odds ? "El modelo no emite pronóstico para las empresas de esta lista." : "Cargando…"}</p>}
    <p className="hm-fine">Probabilidades corregidas con las pruebas históricas. Fuera de EE. UU., China e India se extrapolan, porque no hay prueba propia. No son una recomendación.</p></section>;
}

// ---------- Tabla
function Rows({ D, meta, R, list, rankPos, odds, returns, ready, watch, listId, setSel, cmpSet, toggleCmp, full }) {
  const [sort, setSort] = useState({ k: null, dir: -1 }), [n, setN] = useState(10), [open, setOpen] = useState(null);
  useEffect(() => { setN(10); setOpen(null); }, [list]);
  const main = useMemo(() => new Set(watch.lists[0].syms), [watch]);
  const val = { name: (i) => D.ticker[i], month: (i) => D.cols.perf_1m?.[i], score: (i) => R.score[i], two: (i) => odds?.get(i)?.p[0], loss: (i) => odds?.get(i)?.p[3] };
  const rows = useMemo(() => {
    const f = val[sort.k]; if (!f) return list;
    return [...list].sort((a, b) => { const x = f(a), y = f(b), nx = x == null || x !== x, ny = y == null || y !== y; return nx !== ny ? (nx ? 1 : -1) : typeof x === "string" ? sort.dir * x.localeCompare(y) : sort.dir * ((x ?? 0) - (y ?? 0)); });
  }, [list, sort, odds, ready, R]);
  const th = (k, l, tip, cls) => <th className={cls} aria-sort={sort.k === k ? (sort.dir > 0 ? "ascending" : "descending") : "none"}><button title={tip} onClick={() => setSort((s) => (s.k === k ? { k, dir: -s.dir } : { k, dir: k === "name" || k === "loss" ? 1 : -1 }))}>{l}{sort.k === k ? (sort.dir > 0 ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <section className="hm-card hm-table"><div className="hm-scroll"><table>
      <thead><tr>{th("name", "Empresa")}<th className="hm-wide">Precio, 5 años</th><th className="hm-mid">Cotización</th>{th("month", "1 mes")}{th("score", "Score", "Puntaje del modelo activo, de 0 a 100")}{th("two", `2× en ${H}a`, "Probabilidad corregida de duplicar", "hm-two-x")}{th("loss", "Pérdida", `Probabilidad corregida de perder dinero a ${H} años`)}<th><span className="sr">Acciones</span></th></tr></thead>
      <tbody>{rows.slice(0, n).map((i) => { const o = odds?.get(i), on = open === i, r = rankPos[i]; return <React.Fragment key={i}>
        <tr className={on ? "open" : ""} onClick={() => setOpen(on ? null : i)}>
          <td><Company D={D} i={i} onOpen={setSel} /></td>
          <td className="hm-wide"><Spark d={ready ? priceHistory({ returns, sym: D.sym[i], isin: D.isin?.[i], price: D.cols.price[i], perf: (id) => D.cols[id]?.[i] ?? NaN, date: meta.fetchedAt }) : null} /></td>
          <td className="hm-mid">{ready ? money(D.cols.price[i], D.cur[i]) : "…"}</td>
          <td className={tone(D.cols.perf_1m?.[i])}>{signed(D.cols.perf_1m?.[i])}</td>
          <td><b>{ok(R.score[i]) ? Math.round(100 * R.score[i]) : "—"}</b><small>{r >= 0 ? "#" + (r + 1).toLocaleString("es") : "fuera"}</small></td>
          <td className="hm-two-x">{prob(o?.p[0])}{o?.other && <small title="Mercado sin prueba histórica propia">extrapolado</small>}</td>
          <td>{prob(o?.p[3])}</td>
          <td className="hm-acts"><Heart on={main.has(D.sym[i])} onClick={() => toggleWatch(D.sym[i])} label={(main.has(D.sym[i]) ? "Dejar de seguir " : "Seguir ") + D.ticker[i]} />
            <button className="hm-chev" aria-expanded={on} aria-label={"Detalle de " + D.ticker[i]} onClick={(e) => { e.stopPropagation(); setOpen(on ? null : i); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button></td>
        </tr>
        {on && <tr className="hm-detail"><td colSpan="8"><div>
          <p>{D.name[i]} · {meta.industryEs[D.industry[i]]} · {countryEs(meta.countries[D.country[i]])}</p>
          <dl>{[["Capitalización", fmtUsd(D.cols.mcap[i])], ["Ventas, un año", signed(D.cols.rev_g[i])], ["Margen neto", ok(D.cols.nm[i]) ? signed(D.cols.nm[i]) : "—"], ["P/E", D.cols.pe[i] > 0 ? num(D.cols.pe[i]) + "×" : "—"], [`Bajista · base · alcista`, ok(R.base[i]) ? [R.bear[i], R.base[i], R.bull[i]].map((x) => fmtX(x, 1)).join(" · ") : "sin proyección"], ["Integridad de datos", Math.round(100 * R.conf[i]) + " de 100"], [`2× en ${H}a`, prob(o?.p[0]) + (o?.other ? " · extrapolado" : ""), "hm-phone"]].map(([l, v, cls]) => <div key={l} className={cls}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
          <div className="hm-actions"><button className="btn small primary" onClick={() => setSel(i)}>Abrir ficha</button>
            <button className="btn small" disabled={!cmpSet.has(D.sym[i]) && full} onClick={() => toggleCmp(D.sym[i])}>{cmpSet.has(D.sym[i]) ? "✓ En comparación" : "Comparar"}</button>
            <button className={"btn small" + (main.has(D.sym[i]) ? " on" : "")} aria-pressed={main.has(D.sym[i])} onClick={() => toggleWatch(D.sym[i])}>{main.has(D.sym[i]) ? "♥ Siguiendo" : "♡ Seguir"}</button>
            {watch.lists.slice(1).map((l) => { const has = l.syms.includes(D.sym[i]); return <button key={l.id} className={"btn small" + (has ? " on" : "")} aria-pressed={has} onClick={() => toggleWatch(D.sym[i], l.id)}>{has ? "✓ " : "+ "}{l.name}</button>; })}</div>
        </div></td></tr>}
      </React.Fragment>; })}</tbody></table></div>
      {rows.length > n && <button className="hm-show" onClick={() => setN(n + 20)}>Mostrar más ({rows.length - n})</button>}
      <p className="hm-fine">Línea continua: precio mensual aproximado, ajustado por dividendos (EE. UU.). Línea punteada: une el precio de hasta seis fechas (resto del mundo). Escala logarítmica. Los escenarios bajista, base y alcista no están calibrados.</p>
    </section>
  );
}

// ---------- Listas
function ListBar({ D, meta, watch, id, setId }) {
  const [mode, setMode] = useState(""), [name, setName] = useState("");
  const current = watch.lists.find((l) => l.id === id), extra = current && id !== "main";
  useEffect(() => { setMode(""); }, [id]);
  const save = (e) => { e.preventDefault(); if (!name.trim()) return; if (mode === "new") { const k = createList(name); if (k) setId(k); } else renameList(id, name); setMode(""); setName(""); };
  const tab = (k, l, n) => <button key={k} aria-pressed={id === k} onClick={() => setId(k)}>{l}{n != null && <small>{n}</small>}</button>;
  return <>
    <div className="hm-lists" role="group" aria-label="Listas">
      {tab(RANKED, "Ranking actual")}{watch.lists.map((l) => tab(l.id, l.name, l.syms.length))}{watch.lists.length > 1 && tab(ALL, "Todas mis listas")}
      {watch.lists.length < MAX_LISTS && <button className="hm-new" onClick={() => { setMode("new"); setName(""); }}>+ Nueva lista</button>}
    </div>
    {(mode === "new" || mode === "rename") && <form className="hm-form" onSubmit={save}><input autoFocus maxLength={30} aria-label="Nombre de la lista" placeholder="Nombre de la lista" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn small primary" disabled={!name.trim()}>Guardar</button><button type="button" className="btn small" onClick={() => setMode("")}>Cancelar</button></form>}
    {current && mode !== "new" && mode !== "rename" && <div className="hm-form"><TopSearch key={id} id="list-hits" D={D} meta={meta} onOpen={(i) => addWatch(D.sym[i], id)} label={"Añadir empresa a " + current.name} placeholder={"Añadir empresa a " + current.name + "…"} />
      {extra && (mode === "delete" ? <><span>¿Borrar «{current.name}»?</span><button className="btn small" onClick={() => { removeList(id); setId("main"); }}>Sí, borrar</button><button className="btn small" onClick={() => setMode("")}>Cancelar</button></> : <><button className="btn small" onClick={() => { setMode("rename"); setName(current.name); }}>Renombrar</button><button className="btn small" onClick={() => setMode("delete")}>Borrar lista</button></>)}</div>}
  </>;
}

export default function Home({ D, meta, R, ranked, rankPos, setSel, openTab, cmpSet, toggleCmp, full, state, vigil }) {
  const watch = useWatch();
  const [chosen, setId] = useState(() => (watch.lists[0].syms.length ? "main" : RANKED)), [ready, setReady] = useState(false), [, setLong] = useState(false);
  const id = chosen === RANKED || chosen === ALL || watch.lists.some((l) => l.id === chosen) ? chosen : RANKED;
  useEffect(() => { let on = true; ensureMetrics(D, ["price", "perf_1m", "perf_6m", "perf_1y", "next_earn"]).then(() => on && setReady(true)).catch(() => {}); ensureMetrics(D, ["perf_3y", "perf_5y"]).then(() => on && setLong(true)).catch(() => {}); return () => { on = false; }; }, [D]);
  const bySym = useMemo(() => new Map(D.sym.map((s, i) => [s, i])), [D]);
  const pick = (syms) => syms.map((s) => bySym.get(s)).filter((i) => i != null);
  const list = useMemo(() => (id === RANKED ? ranked.slice(0, TOP) : pick(id === ALL ? [...new Set(watch.lists.flatMap((l) => l.syms))] : watch.lists.find((l) => l.id === id)?.syms ?? [])), [id, ranked, watch.lists, bySym]);
  const recent = useMemo(() => pick(watch.recent), [watch.recent, bySym]);
  const { ml, study } = useResearch(meta), { data: returns } = useFile("/returns-monthly.json", "2");
  const odds = useMemo(() => {
    if (!ml || !study) return null;
    const want = new Set(list), m = new Map();
    for (const r of ml.rows) if (want.has(r[0]) && D.sym[r[0]] === r[1]) { const raw = unpack(r[4]).p, k = region(D, r[0]); m.set(r[0], { raw, p: adjusted(study, k, H, raw).adj, same: adjusted(study, k, H, raw).same, other: k === "other" }); }
    return m;
  }, [ml, study, list, D]);
  if (!R) return <main className="main hm"><div className="loading">Calculando el ranking…</div></main>;
  const isRank = id === RANKED, personal = vigil.at.size > 0;
  return (
    <main className="main hm">
      <Vista id="home" title="Mi panel" lead={<>Lo que sigues, lo que tienes y lo que cambió desde la última vez. {vigil.hits > 0 ? <b>{vigil.hits === 1 ? "Un aviso se cumple" : `${vigil.hits} avisos se cumplen`} con este corte de datos.</b> : "Todo se guarda solo en este navegador."}</>}
        tools={<><button className="btn primary" onClick={() => openTab("portfolio")}>{state.book ? "Ver mis posiciones" : "Añadir mis posiciones"}</button><button className="btn" onClick={() => openTab("ideas")}>Buscar ideas</button></>} deck={state.book && <Readouts items={bookReadouts(state)} />} />
      <div className="hm-wrap">
      {personal && <Refuge D={D} meta={meta} vigil={vigil} book={state.book} setSel={setSel} />}
      {recent.length > 0 && <div className="hm-recent"><span>Vistas hace poco</span>{recent.map((i) => <button key={i} title={D.name[i]} onClick={() => setSel(i)}><Avatar D={D} i={i} />{D.ticker[i]}</button>)}</div>}
      <div className="hm-title"><h2>{isRank ? "Lo mejor del ranking" : "Mis acciones"}</h2><p>{isRank ? `Las ${Math.min(TOP, ranked.length)} primeras de ${ranked.length.toLocaleString("es")} que pasan tus filtros, según el modelo activo.` : "Tus listas se guardan solo en este navegador."}</p></div>
      <ListBar D={D} meta={meta} watch={watch} id={id} setId={setId} />
      <JournalCard D={D} ready={ready} bySym={bySym} onOpen={setSel} />
      {!list.length ? <section className="hm-card hm-start"><h3>Esta lista está vacía</h3><p>Escribe una empresa en el campo de arriba, o pulsa el corazón en cualquier ficha o tabla.</p><div><button className="btn primary" onClick={() => openTab("ideas")}>Buscar ideas</button><button className="btn" onClick={() => openTab("screener")}>Abrir el Screener</button></div></section> : <>
        <div className="hm-grid"><Watchful D={D} R={R} list={list} ready={ready} onOpen={setSel} /><Upcoming D={D} list={list} ready={ready} onOpen={setSel} /></div>
        <Rows {...{ D, meta, R, list, rankPos, odds, returns, ready, watch, setSel, cmpSet, toggleCmp, full }} />
        <div className="hm-grid even"><Movers D={D} R={R} list={isRank ? ranked : list} scope={isRank ? "Entre todas las que pasan tus filtros." : "Entre las de esta lista."} onOpen={setSel} /><ModelPicks usRate={study ? calibrator(study, "US", H, 0)?.base : null} list={list} odds={odds} D={D} onOpen={setSel} openTab={openTab} /></div>
      </>}
      {!personal && <Refuge D={D} meta={meta} vigil={vigil} book={state.book} setSel={setSel} />}
      <Backup />
      <p className="hm-fine">Datos al {new Date(meta.fetchedAt).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" })}; no son precios en vivo. Herramienta de investigación, no asesoría financiera.</p>
    </div></main>
  );
}
