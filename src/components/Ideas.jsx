import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./ideas.css";
import "./journal.css";
import { ensureMetrics } from "../data.js";
import { companyInputs } from "../engine.js";
import { reviewFlags } from "../adaptive.js";
import { fmtUsd, fmtMetric } from "../format.js";
import { useResearch, useFile, originNames, num } from "../ml/research.js";
import { liveRows } from "../ml/live.js";
import { adjusted } from "../ml/calibrate.js";
import { riskScore } from "../ml/robust.js";
import { targets, horizons } from "../ml/features.js";
import { parseIdea, conditionLabel, criterionLabel, METRICS, MAX_QUERY } from "../search/parse.js";
import { resolveIdea, baseMask } from "../search/resolve.js";
import { IDENTITY_IDS } from "../world/identity.js";
import { conceptById } from "../search/concepts.js";
import { ConceptPanel, Worlds, NearMisses } from "./IdeaWorlds.jsx";
import { refine } from "../search/refine.js";
import { runIdea, relevance, themesOf, similarTo, metricIds } from "../search/run.js";
import { loadHistory, historyMask, evaluate, inHistory } from "../search/history.js";
import { generateTheses, hash } from "../search/generate.js";
import { countryEs } from "../countries.js";
import { Choice } from "./MLStudy.jsx";
import Cover from "./Cover.jsx";
import SearchLayer from "./SearchLayer.jsx";
import { avColor } from "./Screener.jsx";

const EXAMPLES = [
  "Tecnológicas resistentes a la IA, que generen caja y crezcan más de 20% cada año",
  "Negocios aburridos con poder de precios y más baratos que su industria",
  "Small caps de robótica en Japón sin deuda",
  "Software en Europa creciendo más de 20% y rentable",
  "Dirigidas por su fundador, con recompras y P/E menor a 15",
  "Parecidas a Nvidia pero más pequeñas y baratas",
  "Que resistan una recesión y suban su dividendo",
];
const pc = (x, d = 0) => (Number.isFinite(x) ? (100 * x).toFixed(x > 0 && x < 0.1 ? 1 : d).replace(".", ",") + "%" : "—");
const pp = (x) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + (100 * x).toFixed(1).replace(".", ",") + " pp" : "—");
function useThemes(meta) {
  const { data, error } = useFile("/data/search/themes.json", meta.builtAt);
  return data?.builtAt === meta.builtAt ? { themes: data } : { error: error || (data ? "versión" : null) };
}
// ---------- criterios como fichas editables
const unitOf = Object.fromEntries(METRICS.map((m) => [m.id, m.unit]));
function Chip({ c, onRemove, onEdit, onWhy, why }) {
  const [edit, setEdit] = useState(false);
  const input = useRef(null);
  useEffect(() => { if (edit) input.current?.select(); }, [edit]);
  const numeric = c.kind === "metric" && c.op !== "between" && c.id !== "founder" && unitOf[c.id] !== "$";
  const text = criterionLabel(c);
  const kind = { metric: "Dato", theme: "Tema", industry: "Industria", place: "Lugar", exchange: "Bolsa", text: "Texto", any: "Cualquiera", concept: "Idea", rel: "Frente a rivales" }[c.kind];
  const commit = (v) => { const x = Number(String(v).replace(",", ".")); if (v !== "" && Number.isFinite(x)) onEdit(x); setEdit(false); };
  return (
    <span className={`idea-chip k-${c.kind} ${c.neg ? "neg" : ""}`} title={c.src ? `Leído de: “${c.src}”` : ""}>
      <small>{c.neg ? "Excluir" : kind}</small>
      {edit ? <label>{text.replace(/[≥≤].*$/, c.op === ">=" ? "≥ " : "≤ ")}<input ref={input} type="number" step="any" defaultValue={c.a} aria-label={"Umbral de " + text}
        onKeyDown={(e) => { if (e.key === "Enter") commit(e.currentTarget.value); if (e.key === "Escape") setEdit(false); }} onBlur={(e) => commit(e.currentTarget.value)} /></label>
        : numeric ? <button className="idea-edit" onClick={() => setEdit(true)} title="Cambiar el umbral">{text}</button> : c.kind === "concept" ? <button className="idea-edit" aria-expanded={why} onClick={onWhy} title="Ver y cambiar cómo se comprueba">{text} <small>{c.need} de {conceptById[c.id].tests.length}</small></button> : <span>{text}</span>}
      <button className="idea-x" aria-label={"Quitar " + text} onClick={onRemove}>✕</button>
    </span>
  );
}

// ---------- evidencia histórica: una barra por año frente a la tasa base de ese año
function YearBars({ rows }) {
  const used = rows.filter((r) => r.N), max = Math.max(0.05, ...used.flatMap((r) => [r.p ?? 0, r.base]));
  return (
    <div className="year-bars" role="img" aria-label={used.map((r) => `${r.year}: ${pc(r.p)} frente a ${pc(r.base)}`).join("; ")}>
      {used.map((r) => (
        <div key={r.year} title={`Compra en abril de ${r.year}\n${r.n} acciones con estas condiciones: ${pc(r.p)} alcanzó la meta\nTodo el mercado: ${pc(r.base)}`} className={r.n < 5 ? "few" : ""}>
          <span><i className={r.p > r.base ? "up" : "down"} style={{ height: `${(100 * (r.p ?? 0)) / max}%` }} /><b style={{ bottom: `${(100 * r.base) / max}%` }} /></span>
          <small>{String(r.year).slice(2)}</small>
        </div>
      ))}
    </div>
  );
}
function Evidence({ H, conds, skipped, h, goal, error }) {
  const e = useMemo(() => (H && conds.length ? evaluate(H, historyMask(H, conds), h, goal) : null), [H, conds, h, goal]);
  if (error) return <section className="idea-evidence"><p>No se pudo cargar el historial para comprobar esta idea.</p></section>;
  if (!conds.length) return <section className="idea-evidence muted"><h3>¿Funcionó antes?</h3><p>Agrega una condición numérica (crecimiento, margen, precio, deuda…) para comprobar la idea con el historial de EE. UU. Un tema o un país no se pueden probar hacia atrás con estos datos.</p></section>;
  if (!e) return <section className="idea-evidence"><p>Comprobando con el historial…</p></section>;
  const thin = e.n < 40 || e.issuers < 20, edge = e.hit - e.base, risk = e.loss - e.baseLoss;
  return (
    <section className="idea-evidence">
      <div>
        <h3>¿Funcionó antes?</h3>
        {thin ? <p><b>Muestra insuficiente.</b> Solo {num(e.n)} casos de {num(e.issuers)} empresas cumplían estas condiciones. No alcanza para sacar conclusiones.</p> : <>
          <p className="idea-say">En EE. UU., <b>{pc(e.hit)}</b> de las acciones con estas condiciones llegó a <b>{goal}×</b> en {h} {h === 1 ? "año" : "años"}. Comprando cualquiera de ese año habría sido <b>{pc(e.base)}</b>.</p>
          <div className="idea-kpis">
            <span className={edge > 0.01 ? "good" : edge < -0.01 ? "bad" : ""}><small>Ventaja en aciertos</small><b>{pp(edge)}</b></span>
            <span className={risk < -0.01 ? "good" : risk > 0.01 ? "bad" : ""}><small>Terminó en pérdida</small><b>{pc(e.loss)}</b><em>mercado {pc(e.baseLoss)}</em></span>
            <span><small>Ganó al mercado en</small><b>{e.wins} de {e.measured}</b><em>años de compra</em></span>
            <span><small>Casos</small><b>{num(e.n)}</b><em>{num(e.issuers)} empresas</em></span>
          </div>
        </>}
        <p className="idea-fine">Sin costos. Solo incluye empresas que aún cotizan, así que <b>ambas cifras son más altas que la realidad</b>: fíjate en la diferencia, no en el nivel. {h > 1 && "Los años se solapan y no son pruebas independientes. "}{skipped.length > 0 && <>No se pudo probar: {skipped.join(", ")}.</>}</p>
      </div>
      {!thin && <figure><YearBars rows={e.years} /><figcaption><i className="up" /> tu idea · <i className="line" /> todo el mercado, por año de compra</figcaption></figure>}
    </section>
  );
}

const verdicts = {
  held: ["Se sostuvo", "good", "Mantuvo ventaja en los años de examen."], flat: ["Sin ventaja clara", "mid", "En los años de examen rindió casi igual que el mercado."],
  failed: ["No se sostuvo", "bad", "En los años de examen le fue peor que al mercado."], thin: ["Pocos casos", "mid", "Muestra insuficiente en los años de examen."],
};
function Generator({ D, H, pool, fixed, fixedCriteria, h, goal, onUse, setSel, seedBase }) {
  const [result, setResult] = useState(null), [seed, setSeed] = useState(0), [busy, setBusy] = useState(false), [free, setFree] = useState(false);
  const { data: study } = useFile("/generator-study.json", "1");
  useEffect(() => { setResult(null); setSeed(0); }, [pool, fixed, h, goal]);
  const run = (s, open = free) => {
    setBusy(true); setSeed(s); setFree(open);
    setTimeout(() => { // deja pintar el estado "generando" antes del cálculo
      try { setResult(generateTheses(H, D, pool, open ? [] : fixed, { h, target: goal, seed: hash(seedBase + "|" + h + goal) + s, minLive: Math.min(4, Math.max(1, Math.floor(pool.length / 40))) })); }
      finally { setBusy(false); }
    }, 30);
  };
  const row = study?.rows.find((r) => r.h === h && r.target === goal) ?? study?.rows.find((r) => r.h === h);
  return (
    <section className="idea-gen">
      <div className="idea-gen-head">
        <div><h3>Generar tesis a partir de tu idea</h3>
          <p>Un algoritmo evolutivo combina condiciones entre {num(pool.length)} empresas candidatas{fixedCriteria.length > 0 && !free && <> respetando <b>{fixedCriteria.length === 1 ? "tu condición" : "tus condiciones"}</b></>}. Aprende con años antiguos y luego se <b>examina con años que no vio</b>.</p></div>
        <button className="btn primary" disabled={!H || busy || pool.length < 5} onClick={() => run(result ? seed + 1 : 0)}>{busy ? "Generando…" : result ? "Generar otras" : "✦ Generar tesis"}</button>
      </div>
      {pool.length < 5 && <p className="idea-fine">Hay muy pocas empresas candidatas para combinar. Quita alguna condición de lugar, tema o industria.</p>}
      {result && !result.theses.length && <p>No encontró combinaciones con ventaja y suficientes casos. Es un resultado válido: con estas restricciones no hay una señal que probar. {fixed.length > 0 && !free && <button className="btn small" onClick={() => run(0, true)}>Probar sin mis condiciones numéricas</button>}</p>}
      {result?.theses.length > 0 && <>
        <div className="thesis-grid">
          {result.theses.map((t, k) => {
            const [label, tone, tip] = verdicts[t.verdict], max = Math.max(t.learn.hit, t.learn.base, t.exam.hit ?? 0, t.exam.base ?? 0, 0.01);
            const bar = (name, v, cls) => <div className="tb"><span>{name}</span><div><i className={cls} style={{ width: `${(100 * (v || 0)) / max}%` }} /></div><b>{pc(v)}</b></div>;
            return (
              <article key={t.id} className="thesis">
                <header><span className={"verdict " + tone} title={tip}>{label}</span><small>{num(t.rows.length)} hoy</small></header>
                <h4>Empresas que {t.genes.map((g) => g.text).join(", ").replace(/, ([^,]*)$/, " y $1")}</h4>
                <div className="tb-group"><small>Al aprender · {result.train[0]}–{result.train.at(-1)}</small>{bar("Tesis", t.learn.hit, "dim")}{bar("Mercado", t.learn.base, "ref")}</div>
                <div className="tb-group"><small>En el examen · {result.test[0]}–{result.test.at(-1)}{t.exam.n ? ` · ${num(t.exam.n)} casos` : ""}</small>{bar("Tesis", t.exam.hit, tone)}{bar("Mercado", t.exam.base, "ref")}</div>
                <p>Pérdidas en el examen: <b>{pc(t.exam.loss)}</b> frente a {pc(t.exam.baseLoss)}.</p>
                <div className="thesis-foot">
                  <span>{t.rows.slice().sort((a, b) => D.cols.mcap[b] - D.cols.mcap[a]).slice(0, 4).map((i) => <button key={i} title={D.name[i]} onClick={() => setSel(i)}>{D.ticker[i]}</button>)}</span>
                  <button className="btn small" onClick={() => onUse(t)}>Explorar →</button>
                </div>
              </article>
            );
          })}
        </div>
        <p className="idea-fine">Se probaron {num(result.evaluated)} combinaciones; con tantas, alguna siempre parece buena por casualidad. {row && row.h === h && <><b>Qué tan confiable es este generador a {h} {h === 1 ? "año" : "años"}:</b> al medirlo {row.generated} veces, sus tesis ganaban por {pp(row.learnEdge / 100)} al aprender y por <b>{pp(row.examEdge / 100)}</b> en los años de examen (condiciones al azar: {pp(row.randomEdge / 100)}). {row.examEdge > row.randomEdge + 1 ? "Aporta algo, mucho menos de lo que promete al aprender." : "No supera de forma clara a elegir condiciones al azar en aciertos."} En pérdidas, {pp(row.examLoss / 100)} frente al mercado.</>}</p>
      </>}
    </section>
  );
}

// ---------- barra fija para afinar la idea sin volver a escribirla
const REFINE = ["Solo con ROIC mayor a 15%", "Sin deuda neta", "Que sean rentables", "Más pequeñas que 2 mil millones"];
function RefineBar({ onRefine, onUndo, canUndo, count, busy }) {
  const [q, setQ] = useState(""), [say, setSay] = useState(null);
  const send = async (value) => { const v = value.trim(); if (!v || busy) return; const r = await onRefine(v); if (!r) return; setSay(r); if (r.ok) setQ(""); };
  return (
    <div className="refine" role="region" aria-label="Afinar la búsqueda">
      <form onSubmit={(e) => { e.preventDefault(); send(q); }}>
        <input type="text" value={q} maxLength={MAX_QUERY} onChange={(e) => { setQ(e.target.value); setSay(null); }} aria-label="Agregar o cambiar una condición" placeholder="Afina el resultado: solo con ROIC mayor a 15%" list="refine-ideas" />
        <datalist id="refine-ideas">{REFINE.map((x) => <option key={x} value={x} />)}</datalist>
        {canUndo && <button type="button" className="btn" onClick={() => { onUndo(); setSay(null); }}>Deshacer</button>}
        <button className="btn primary" disabled={busy || !q.trim()}>{busy ? "Aplicando…" : "Afinar"}</button>
      </form>
      <p role="status">{say ? <span className={say.ok ? "" : "idea-warn"}>{say.text}</span> : null}{say?.ok !== false && <b> {num(count)} {count === 1 ? "empresa" : "empresas"}</b>}</p>
    </div>
  );
}

export default function Ideas({ D, meta, R, ranked, query, setQuery, ask = 0, setSel, cmpSet, toggleCmp, full, openTab, openGalaxy }) {
  const [text, setText] = useState(query), [idea, setIdea] = useState(null), [revision, setRevision] = useState(0), [busy, setBusy] = useState(false);
  const [goal, setGoal] = useState(2), [h, setH] = useState(5), [sort, setSort] = useState("match"), [limit, setLimit] = useState(25);
  const { ml, study } = useResearch(meta), { themes, error: themeError } = useThemes(meta);
  const [H, setHist] = useState(null), [histError, setHistError] = useState(false);
  const input = useRef(null), job = useRef(0), [why, setWhy] = useState(null), [view, setView] = useState("worlds");

  const [layer, setLayer] = useState(null); // buscador desplegado: desde qué punto de la pantalla nace
  useEffect(() => { if (ask) { const t = setTimeout(() => setLayer({ x: innerWidth / 2, y: innerHeight * 0.7 }), 450); return () => clearTimeout(t); } }, [ask]);
  const [past, setPast] = useState([]); // versiones anteriores de la idea, para "Deshacer"

  const resolve = useCallback((q) => resolveIdea(D, meta, q), [D, meta]);
  const submit = useCallback(async (value) => {
    const q = value.trim().slice(0, MAX_QUERY), id = ++job.current;
    setText(q); setQuery(q); setLimit(13); setPast([]); setWhy(null);
    if (!q) { setIdea(null); setBusy(false); return; }
    setLayer(null); setBusy(true);
    const p = await resolve(q);
    if (id !== job.current) return;
    if (p.goal) setGoal(p.goal);
    if (p.horizon) setH(p.horizon);
    setIdea(p); setRevision((r) => r + 1); setBusy(false);
    setSort(p.criteria.some((c) => c.kind === "theme" || c.kind === "text" || c.kind === "concept") || p.similar != null ? "match" : "balance");
  }, [resolve, setQuery]);
  useEffect(() => { if (query) submit(query); else if (matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true }); }, []); // consulta que llega por link o desde la cabecera
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (query !== text) submit(query); }, [query]);
  useEffect(() => { if (idea && !H) loadHistory().then(setHist).catch(() => setHistError(true)); }, [idea, H]);

  const forecasts = useMemo(() => {
    if (!ml || !study) return null;
    const m = new Map();
    for (const r of liveRows(D, ml, h)) m.set(r.i, { ...r, ...adjusted(study, r.market, h, r.p) });
    return m;
  }, [D, ml, study, h]);
  const cap = idea?.criteria.find((c) => c.kind === "metric" && c.id === "mcap");
  const base = useMemo(() => baseMask(D, idea), [D, cap]);
  const alike = useMemo(() => (idea?.similar != null ? new Map(similarTo(D, idea.similar, base, themes, idea.criteria.length ? 400 : 40).map((r) => [r.i, r])) : null), [D, idea?.similar, base, themes, idea?.criteria.length]);
  const run = useMemo(() => (idea ? runIdea(D, meta, idea, base, themes) : null), [D, meta, idea, base, themes, revision]);
  const j = targets.indexOf(goal);
  const rows = useMemo(() => {
    if (!run) return [];
    const list = (alike ? run.hits.filter((i) => alike.has(i)) : run.hits).map((i) => ({ i, f: forecasts?.get(i), rel: alike ? alike.get(i).match : relevance(D, idea, i, themes) }));
    const key = {
      match: (r) => r.rel, balance: (r) => (r.f ? riskScore(r.f.adj) : -9), goal: (r) => r.f?.adj[j] ?? -1, loss: (r) => (r.f ? -r.f.adj[3] : -9), size: (r) => D.cols.mcap[r.i], small: (r) => -D.cols.mcap[r.i],
    }[sort];
    if (idea.order) { const col = D.cols[idea.order.id], v = (r) => { const x = col?.[r.i]; return !Number.isFinite(x) || (["ps", "pe"].includes(idea.order.id) && x <= 0) ? 1e15 : idea.order.dir * x; }; return list.sort((a, b) => v(a) - v(b)).slice(0, idea.order.n); }
    return list.sort((a, b) => key(b) - key(a) || (b.f ? 1 : 0) - (a.f ? 1 : 0) || D.cols.mcap[b.i] - D.cols.mcap[a.i]);
  }, [run, alike, forecasts, idea, themes, sort, j, D]);

  const heldBack = useMemo(() => rows.reduce((s, r) => s + (R?.flagged?.[r.i] ? 1 : 0), 0), [rows, R]);
  const conds = useMemo(() => (idea ? idea.criteria.filter((c) => c.kind === "metric" && inHistory(c.id)) : []), [idea]);
  const skipped = idea ? idea.criteria.filter((c) => !(c.kind === "metric" && inHistory(c.id))).map(criterionLabel) : [];
  // el generador parte de lo que no puede aprender (tema, lugar, industria…) y combina el resto
  const pool = useMemo(() => {
    if (!run) return [];
    const keep = idea.criteria.map((c, k) => (c.kind === "metric" && inHistory(c.id) ? null : run.masks[k])).filter(Boolean), out = [];
    for (let i = 0; i < D.n; i++) if (base[i] && (!alike || alike.has(i)) && keep.every((m) => m[i])) out.push(i);
    return out;
  }, [run, idea, base, alike, D]);
  const [faces, setFaces] = useState(false); // datos que dan a cada empresa su mundo y su titular
  useEffect(() => { if (idea && !faces) ensureMetrics(D, IDENTITY_IDS).then(() => setFaces(true)).catch(() => {}); }, [D, idea, faces]);
  const [genReady, setGenReady] = useState(false);
  useEffect(() => { if (idea) ensureMetrics(D, ["net_cash_pct"]).then(() => setGenReady(true)).catch(() => {}); }, [D, idea]);

  const keep = () => setPast((x) => [...x.slice(-19), { idea, query, goal, h }]);
  const undo = () => { const last = past.at(-1); if (!last) return; job.current++; setPast(past.slice(0, -1)); setIdea(last.idea); setGoal(last.goal); setH(last.h); setText(last.query); setQuery(last.query); setLimit(25); setBusy(false); };
  const refineWith = async (value) => {
    const q = value.slice(0, MAX_QUERY), id = ++job.current; setBusy(true);
    const extra = await resolve(q); if (id !== job.current) return null;
    setBusy(false);
    const { idea: next, added, replaced, changed } = refine(idea, extra), meant = extra.goal || extra.horizon, lost = extra.unknown.length ? ` No encontré cómo usar: ${extra.unknown.join(", ")}.` : "";
    if (!changed && !meant) return { ok: false, text: extra.criteria.length ? "Esa condición ya estaba." : lost.trim() || "No entendí ninguna condición nueva. Prueba con un dato, un país o un tema." };
    keep(); if (extra.goal) setGoal(extra.goal); if (extra.horizon) setH(extra.horizon);
    setIdea({ ...next, notes: [...new Set([...idea.notes, ...extra.notes])] }); setLimit(25);
    // si la frase completa dice lo mismo, pasa a ser la consulta: así sobrevive a cambiar de pestaña y a compartir
    const whole = query + ", " + q, plain = (x) => x.criteria.filter((c) => c.kind !== "text").map((c) => c.key).sort().join("|");
    if (whole.length <= MAX_QUERY && !replaced.length && plain(parseIdea(whole, D, meta)) === plain(next)) { setText(whole); setQuery(whole); }
    const name = criterionLabel;
    return { ok: true, text: [added.length ? `Agregué ${added.map(name).join(", ")}${replaced.length ? ` en lugar de ${replaced.map(name).join(", ")}` : ""}.` : "Actualicé la meta.", lost.trim()].filter(Boolean).join(" ") };
  };
  const change = async (criteria) => { keep(); await ensureMetrics(D, metricIds({ criteria })).catch(() => {}); setIdea((x) => ({ ...x, criteria })); setLimit(25); };
  const removeAt = (k) => change(idea.criteria.filter((_, n) => n !== k));
  const editAt = (k, a) => change(idea.criteria.map((c, n) => (n === k ? { ...c, a, label: null } : c)));
  const useThesis = (t) => { const ids = new Set(t.conds.map((c) => c.id)); change([...idea.criteria.filter((c) => !ids.has(c.id)), ...t.conds.map((c) => ({ kind: "metric", key: "g:" + c.id, ...c }))]); setSort("balance"); window.requestAnimationFrame(() => document.querySelector(".idea-results")?.scrollIntoView({ behavior: "smooth", block: "start" })); };

  const shown = idea?.criteria.filter((c) => c.kind === "metric" && c.id !== "mcap" && c.id !== "founder").slice(0, 4) ?? [];
  const cat = useMemo(() => Object.fromEntries(meta.catalog.map((m) => [m.id, m])), [meta]);
  const empty = idea && !idea.criteria.length && idea.similar == null;

  const form = (
          <form className="idea-form" role="search" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
            <textarea ref={input} rows={1} value={text} maxLength={MAX_QUERY} onChange={(e) => setText(e.target.value.replace(/\n/g, " "))} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(text); } }} aria-label="Describe la empresa que buscas" placeholder="Descríbela con tus palabras: resistentes a la IA, que generen caja y crezcan más de 20% cada año" />
            <button className="btn primary" type="submit" disabled={busy}>{busy ? "Buscando…" : "Buscar"}</button>
          </form>
  );
  if (!query) return <>
    <Cover D={D} meta={meta} R={R} ranked={ranked} setSel={setSel} openTab={openTab} openGalaxy={openGalaxy} hints={EXAMPLES} search={setLayer} />
    {layer && <SearchLayer D={D} meta={meta} from={layer} text={text} setText={setText} submit={submit} busy={busy} examples={EXAMPLES} close={() => setLayer(null)} open={(i) => { setLayer(null); setSel(i); }} />}
  </>;
  return (
    <main className="main ml-main ideas">
      <div className="ml-wrap has-idea">
        <section className="idea-hero">
          {form}
          {!idea && <p className="idea-fine" role="status">Buscando entre {num(D.n)} acciones…</p>}
        </section>

        {idea && <>
          <section className="idea-understood" aria-live="polite">
            <div className="idea-chips"><span className="idea-label">Así lo entendí</span>
              {idea.similar != null && <span className="idea-chip k-similar"><small>Parecidas a</small><button className="idea-edit" onClick={() => setSel(idea.similar)}>{D.name[idea.similar]}</button><button className="idea-x" aria-label="Quitar empresa de referencia" onClick={() => { keep(); setIdea({ ...idea, similar: null }); }}>✕</button></span>}
              {idea.criteria.map((c, k) => <Chip key={c.key + k} c={c} onRemove={() => removeAt(k)} onEdit={(a) => editAt(k, a)} why={why === k} onWhy={() => setWhy(why === k ? null : k)} />)}
              {empty && <span className="idea-fine">Ninguna condición. Se muestran todas las empresas con liquidez y datos suficientes.</span>}
            </div>
            {idea.unknown.length > 0 && <p className="idea-warn">No encontré cómo usar: {idea.unknown.map((w) => <b key={w}>{w}</b>)}. Prueba con otra palabra o con el nombre en inglés.</p>}
            {idea.order && <p className="idea-order">Muestro las {idea.order.n} {idea.order.label} entre las que cumplen.</p>}
            {idea.notes.map((x) => <p key={x} className="idea-warn">{x}</p>)}
            {themeError && idea.criteria.some((c) => c.kind === "theme") && <p className="idea-warn">No se pudo cargar el índice de temas. Recarga la página.</p>}
            <div className="idea-goal"><span>Meta</span><Choice title="Múltiplo objetivo" choices={targets.map((t) => [t, t + "×"])} value={goal} set={setGoal} /><span>en</span><Choice title="Plazo" choices={horizons.map((y) => [y, y + (y === 1 ? " año" : " años")])} value={h} set={setH} /></div>
          </section>

          {why != null && idea.criteria[why]?.kind === "concept" && <ConceptPanel c={idea.criteria[why]} D={D} hits={run.hits} onClose={() => setWhy(null)} onNeed={(need) => change(idea.criteria.map((c, n) => (n === why ? { ...c, need } : c)))} />}

          <section className="idea-results">
            <div className="idea-results-head"><h3>{num(rows.length)} {rows.length === 1 ? "empresa cumple" : "empresas cumplen"} todo</h3>
              <div className="iw-view" role="group" aria-label="Cómo ver los resultados"><button aria-pressed={view === "worlds"} onClick={() => setView("worlds")}>Mundos</button><button aria-pressed={view === "table"} onClick={() => setView("table")}>Tabla</button><button disabled={!rows.length} onClick={() => openGalaxy({ ids: rows.map((r) => r.i), title: query, idea })}>Ver en la galaxia</button></div>
              <label className="ml-select row"><span>Ordenar por</span><select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="match">{alike ? "Más parecidas" : "Mejor coincidencia"}</option><option value="balance">Equilibrio retorno y riesgo</option><option value="goal">Mayor probabilidad de {goal}×</option><option value="loss">Menor riesgo de pérdida</option><option value="size">Más grandes</option><option value="small">Más pequeñas</option></select></label></div>
            {rows.length < 8 && run.relax.length > 0 && <div className="idea-relax"><span>{rows.length ? "Pocas opciones." : "Ninguna cumple todo a la vez."} Si quitas una condición:</span>
              {run.relax.slice(0, 4).map(({ c, k, gain }) => <button key={k} onClick={() => removeAt(k)}><s>{criterionLabel(c)}</s> <b>+{num(gain)}</b></button>)}</div>}
            {heldBack > 0 && <p className="idea-fine"><b>{num(heldBack)} de {num(rows.length)}</b> {heldBack === 1 ? "está" : "están"} en revisión: algún dato no cuadra o el modelo no cubre su tipo de negocio. {heldBack === 1 ? "Sale" : "Salen"} aquí con el motivo, pero no {heldBack === 1 ? "entra" : "entran"} en el ranking ni en la cartera.</p>}
            {rows.length > 0 && view === "worlds" && <><Worlds rows={rows} limit={limit} {...{ D, meta, R, cat, j, goal, idea, cmpSet, toggleCmp, full }} ready={faces} open={setSel} travel={(i) => openGalaxy({ i, ids: rows.map((r) => r.i), title: query, idea })} />{limit < rows.length && <button className="ml-more" onClick={() => setLimit(limit + 12)}>Mostrar 12 más, van {num(limit)} de {num(rows.length)}</button>}</>}
            {rows.length > 0 && view === "table" && <div className="ml-listbox"><div className="ml-scroll"><table className="ml-table ml-stocks idea-table">
              <thead><tr><th>Empresa</th><th className="l">Por qué aparece</th><th>Tamaño</th>{shown.map((c) => <th key={c.key}>{cat[c.id]?.label.replace(/ \(.*\)/, "") ?? c.id}</th>)}
                <th title={`Probabilidad de terminar en ${goal}× o más a ${h} años, corregida con lo que ocurrió de verdad en las pruebas`}>≥ {goal}× ajustada</th><th title="Probabilidad ajustada de terminar con menos dinero">Perder dinero</th><th>Comparar</th></tr></thead>
              <tbody>{rows.slice(0, limit).map(({ i, f }, k) => {
                const tags = alike ? [...alike.get(i).shared] : idea.criteria.filter((c) => !c.neg && c.kind === "theme").map((c) => ({ id: c.id, label: c.label }));
                const more = themesOf(themes, i).filter((t) => !tags.some((x) => x.id === t.id)).slice(0, Math.max(0, 3 - tags.length)), active = cmpSet.has(D.sym[i]);
                const review = R?.flagged?.[i] ? reviewFlags(companyInputs(D, i, R.quality[i])) : [];
                return <tr key={D.sym[i]} onClick={() => setSel(i)}>
                  <td><button className="ml-stock" title={D.name[i]} onClick={(e) => { e.stopPropagation(); setSel(i); }}><span>{k + 1}</span><span className="av" style={{ background: avColor(D.ticker[i]) }}>{D.ticker[i].slice(0, 2)}</span><span><strong>{D.ticker[i]}</strong> <em>{D.exchanges[D.exchange[i]]}</em><small>{D.name[i]}</small></span></button></td>
                  <td className="l"><span>{meta.industryEs[D.industry[i]]} · {countryEs(meta.countries[D.country[i]])}</span><small>{tags.map((t) => <i key={t.id} className="tag-hit">{t.label}</i>)}{more.map((t) => <i key={t.id}>{t.label}</i>)}</small>{review.length > 0 && <small className="idea-review" title={review.join(".\n") + "."}><b>En revisión</b> {review[0].split(". ")[0]}{review.length > 1 && ` y ${review.length - 1} más`}</small>}</td>
                  <td>{fmtUsd(D.cols.mcap[i])}</td>
                  {shown.map((c) => <td key={c.key}>{fmtMetric(D.cols[c.id]?.[i], c.id, cat[c.id]?.unit)}</td>)}
                  {f ? <><td className="ml-good"><b>{pc(f.adj[j])}</b>{f.same[j] && <small className="ml-caution" title="El modelo no distingue entre las empresas de este mercado para esta meta y plazo. La cifra es la tasa de todo el grupo.">igual para el grupo</small>}{f.market === "other" && <small className="ml-caution" title="Mercado sin prueba histórica propia">extrapolada</small>}</td><td>{pc(f.adj[3])}</td></> : <td colSpan={2} className="ml-caution"><small title="Datos incompletos o tipo de negocio que el modelo no cubre (bancos, seguros). Abre la ficha para ver el motivo.">sin pronóstico</small></td>}
                  <td><button className="ml-add" aria-label={(active ? "Quitar " : "Comparar ") + D.sym[i]} aria-pressed={active} disabled={!active && full} onClick={(e) => { e.stopPropagation(); toggleCmp(D.sym[i]); }}>{active ? "✓" : "+"}</button></td>
                </tr>;
              })}</tbody></table></div>
              {limit < rows.length && <button className="ml-more" onClick={() => setLimit(limit + 25)}>Mostrar 25 más · {limit} de {num(rows.length)}</button>}
            </div>}
            {rows.length > 0 && <p className="idea-fine">Las probabilidades están <b>ajustadas a lo que ocurrió</b> en las pruebas históricas. A 5 años el modelo casi no distingue qué empresa duplicará, pero sí distingue mejor el riesgo de pérdida. {originNames.other}: mercados sin prueba propia.</p>}
          </section>

          <NearMisses D={D} meta={meta} cat={cat} idea={idea} near={run.near} score={(i) => D.cols.mcap[i]} open={setSel} />
          {run.blind.some((x) => x > 0) && <p className="idea-fine">Quedaron fuera por falta de dato, no por incumplir: {idea.criteria.map((c, k) => run.blind[k] > 0 && <span key={k}> {criterionLabel(c)}, <b>{num(run.blind[k])}</b>.</span>)}</p>}

          <RefineBar onRefine={refineWith} onUndo={undo} canUndo={past.length > 0} count={rows.length} busy={busy} />

          <Evidence H={H} conds={conds} skipped={skipped} h={h} goal={goal} error={histError} />

          <Generator key={revision} D={D} H={genReady ? H : null} pool={pool} fixed={conds} fixedCriteria={conds} h={h} goal={goal} onUse={useThesis} setSel={setSel} seedBase={idea.raw} />
        </>}
      </div>
    </main>
  );
}
