import React, { useEffect, useMemo, useRef, useState } from "react";
import { loadYears } from "../data.js";
import { timeline } from "../annual.js";
import { identityOf } from "../world/identity.js";
import { Stamp } from "../world/World.jsx";
import { conceptById } from "../search/concepts.js";
import { conceptOf, industryMedian } from "../search/run.js";
import { criterionLabel, conditionLabel } from "../search/parse.js";
import { fmtUsd, fmtMetric } from "../format.js";
import "./ideas.css";
import { countryEs } from "../countries.js";

const ok = Number.isFinite, num = (x) => x.toLocaleString("es", { useGrouping: "always" });

// ---------- concepto abstracto: qué se prueba, cuánto se exige y qué se escapa
export function ConceptPanel({ c, D, hits, onNeed, onClose }) {
  const x = conceptById[c.id], share = useMemo(() => x.tests.map((t) => { let k = 0; for (const i of hits.slice(0, 400)) if (conceptOf(D, c.id, i).res[t.k] === true) k++; return hits.length ? k / Math.min(400, hits.length) : 0; }), [x, hits, D]);
  return (
    <section className="concept" aria-label={"Cómo compruebo: " + x.label}>
      <header><div><h3>{x.label}</h3><p>{x.why}</p></div><button className="idea-x" onClick={onClose} aria-label="Cerrar explicación">✕</button></header>
      <ol>{x.tests.map((t) => <li key={t.k}><span className="concept-dot" style={{ "--p": share[t.k] }} /><div>{t.say}<small>{hits.length ? `la cumple ${Math.round(100 * share[t.k])} % de tus resultados` : ""}</small></div></li>)}</ol>
      <div className="concept-need"><span>Exijo que pase</span><input type="range" min={1} max={x.tests.length} step={1} value={c.need} aria-label="Pruebas mínimas" onChange={(e) => onNeed(+e.target.value)} /><b>{c.need} de {x.tests.length}</b></div>
      <p className="concept-miss"><b>Qué se le escapa:</b> {x.miss} No es un dato publicado: es una regla que puedes discutir y cambiar.</p>
    </section>
  );
}

// ---------- ventas por año, en miniatura
export function MiniYears({ i, D }) {
  const [rows, setRows] = useState(undefined), ref = useRef(null);
  useEffect(() => {
    let on = true; const see = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; see.disconnect(); loadYears(i).then((r) => on && setRows(r ? timeline(r).filter((x) => ok(x.rev) && x.rev > 0).slice(-7) : null)).catch(() => on && setRows(null)); }, { rootMargin: "200px" }); see.observe(ref.current);
    return () => { on = false; see.disconnect(); };
  }, [i]);
  const top = rows?.length ? Math.max(...rows.map((r) => r.rev)) : 1;
  return <div className="mini-years" ref={ref} role="img" aria-label={rows?.length ? `Ventas de ${rows[0].year} a ${rows.at(-1).year}: ${rows.filter((r) => ok(r.g)).map((r) => `${r.year}, ${r.g > 0 ? "+" : ""}${Math.round(r.g)} %`).join("; ")}` : "Sin historia anual"}>
    {rows?.map((r, k) => <span key={r.year} title={`${r.year}: ventas ${ok(r.g) ? (r.g > 0 ? "+" : "") + Math.round(r.g) + " % frente al año anterior" : "primer año disponible"}`}><i className={r.g < 0 ? "down" : ""} style={{ height: Math.max(4, (100 * r.rev) / top) + "%", animationDelay: k * 45 + "ms" }} /><small>{String(r.year).slice(2)}</small></span>)}{rows === null && <em>Sin historia anual en la fuente</em>}</div>;
}

const proof = (c, D, i, cat) => {
  if (c.neg) return null;
  if (c.kind === "concept") { const r = conceptOf(D, c.id, i); return { k: c.label, v: `${r.pass} de ${r.res.length}`, dots: r.res, id: c.id }; }
  if (c.kind === "metric" && c.id !== "mcap") return { k: conditionLabel(c), v: fmtMetric(D.cols[c.id]?.[i], c.id, cat[c.id]?.unit) };
  if (c.kind === "rel") return { k: conditionLabel(c), v: `${fmtMetric(D.cols[c.id]?.[i], c.id, cat[c.id]?.unit)}, típico ${fmtMetric(industryMedian(D, c.id, D.industry[i]), c.id, cat[c.id]?.unit)}` };
  if (c.kind === "any") { const hit = c.parts.find((p) => p.kind === "metric" && ok(D.cols[p.id]?.[i]) && (p.op === ">=" ? D.cols[p.id][i] >= p.a : D.cols[p.id][i] <= p.a)); return hit ? { k: conditionLabel(hit), v: fmtMetric(D.cols[hit.id][i], hit.id, cat[hit.id]?.unit) } : null; }
  return null;
};

function Card({ D, meta, cat, i, f, j, goal, idea, big, open, travel, active, toggle, full, held, ready, note }) {
  const [hot, setHot] = useState(false), id = useMemo(() => identityOf(D, i, null, idea.criteria.flatMap((c) => (c.id === "rev_min5" || c.id === "rev_min3" ? ["rev_min5", "rev_streak"] : c.kind === "metric" ? [c.id] : []))), [D, i, idea, ready]), list = idea.criteria.map((c) => proof(c, D, i, cat)).filter(Boolean).slice(0, big ? 6 : 4), shown = list.length ? list : ["rev_g", "gm", "fcf_m", "roic"].filter((m) => ok(D.cols[m]?.[i])).map((m) => ({ k: cat[m].label, v: fmtMetric(D.cols[m][i], m, cat[m].unit) })), base = useRef(null);
  const tilt = (e) => { if (e.pointerType === "touch" || matchMedia("(prefers-reduced-motion: reduce)").matches) return; const r = base.current.getBoundingClientRect(); base.current.style.setProperty("--rx", ((0.5 - (e.clientY - r.top) / r.height) * 5).toFixed(2) + "deg"); base.current.style.setProperty("--ry", (((e.clientX - r.left) / r.width - 0.5) * 7).toFixed(2) + "deg"); };
  return (
    <article ref={base} className={"iw-card" + (big ? " big" : "")} style={id.css} onPointerMove={tilt} onPointerEnter={() => setHot(true)} onPointerLeave={() => { setHot(false); base.current.style.setProperty("--rx", "0deg"); base.current.style.setProperty("--ry", "0deg"); }}>
      <Stamp look={id.look} size={Math.round((big ? 300 : 172) * (id.look.ring ? 1.45 : 1))} fill={id.look.ring ? 0.214 : 0.31} live={hot || big} />
      <div className="iw-in">
        <header><b>{D.ticker[i]}</b><span>{D.name[i]}</span></header>
        <h3><button onClick={() => open(i)}>{id.catch.title}</button></h3>
        <p className="iw-who">{meta.industryEs[D.industry[i]]}, {countryEs(meta.countries[D.country[i]])}. Vale {fmtUsd(D.cols.mcap[i])}.{held && <> <b>En revisión:</b> algún dato no cuadra.</>}</p>
        {shown.length > 0 && <ul>{shown.map((p) => <li key={p.k}><span>{p.k}</span><b>{p.v}</b>{p.dots && <i aria-hidden="true">{p.dots.map((d, n) => <u key={n} className={d === true ? "y" : d === null ? "q" : ""} title={conceptById[p.id].tests[n].say + (d === null ? " (sin dato)" : d ? "" : " (no)")} />)}</i>}</li>)}</ul>}
        <MiniYears i={i} D={D} />
        <footer>{f ? <span title="Probabilidad ajustada con lo que ocurrió en las pruebas históricas">{goal}× o más: <b>{Math.round(100 * f.adj[j])} %</b>, perder: <b>{Math.round(100 * f.adj[3])} %</b></span> : <span>{note ? note(i) : "Sin pronóstico para este negocio"}</span>}{travel && <button onClick={() => travel(i)}>Viajar</button>}<button aria-pressed={active} disabled={!active && full} onClick={() => toggle(D.sym[i])}>{active ? "Comparando" : "Comparar"}</button></footer>
      </div>
    </article>
  );
}
export function Worlds({ rows, limit, ...rest }) {
  const { D, R, cmpSet } = rest;
  return <div className="iw-grid">{rows.slice(0, limit).map(({ i, f }, k) => <Card key={D.sym[i]} {...rest} i={i} f={f} big={k === 0} held={!!R?.flagged?.[i]} active={cmpSet.has(D.sym[i])} toggle={rest.toggleCmp} />)}</div>;
}

// ---------- casi cumplen: fallan una sola condición, y se dice cuál y por cuánto
export function NearMisses({ D, meta, cat, idea, near, score, open }) {
  const [only, setOnly] = useState(-1), count = useMemo(() => { const m = new Map(); for (const [, c] of near) m.set(c, (m.get(c) || 0) + 1); return [...m].sort((a, b) => a[1] - b[1]); }, [near]);
  useEffect(() => setOnly(-1), [near]);
  const list = useMemo(() => { const gap = ([i, k]) => { const c = idea.criteria[k]; if (c.kind === "concept") { const r = conceptOf(D, c.id, i); return r.blocked ? 9 : (c.need - r.pass) / r.res.length; } const x = D.cols[c.id]?.[i]; if (c.kind !== "metric" || !ok(x)) return 5; const lim = c.op === "between" ? (x < c.a ? c.a : c.b) : c.a; return Math.abs(x - lim) / Math.max(5, Math.abs(lim)); }; return near.filter((x) => (only < 0 || x[1] === only) && ok(D.cols.mcap[x[0]])).map((x) => ({ i: x[0], k: x[1], g: gap(x) })).filter((x) => x.g < 3 || only >= 0).sort((a, b) => a.g - b.g || score(b.i) - score(a.i)).slice(0, 9); }, [near, only, idea, D]);
  if (!near.length || idea.criteria.length < 2) return null;
  return (
    <section className="near"><h3>Casi cumplen</h3><p>Fallan una sola de tus condiciones. A veces la que buscas está aquí por muy poco.</p>
      <div className="near-tabs" role="group" aria-label="Condición que falla"><button aria-pressed={only < 0} onClick={() => setOnly(-1)}>Las más cercanas</button>{count.slice(0, 5).map(([k, n]) => <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>{criterionLabel(idea.criteria[k])} <small>{num(n)}</small></button>)}</div>
      <ul>{list.map(({ i, k }) => { const c = idea.criteria[k], r = c.kind === "concept" ? conceptOf(D, c.id, i) : null; return <li key={i}><button onClick={() => open(i)}><b>{D.ticker[i]}</b><span>{D.name[i]}<small>{meta.industryEs[D.industry[i]]}</small></span><em>{r ? (r.blocked ? "Su actividad queda fuera" : `Pasa ${r.pass} y pides ${c.need}`) : c.kind === "metric" ? ok(D.cols[c.id]?.[i]) ? `Tiene ${fmtMetric(D.cols[c.id][i], c.id, cat[c.id]?.unit)}` : "Sin ese dato" : "No es de " + c.label}<small>{criterionLabel(c)}</small></em></button></li>; })}</ul>
    </section>
  );
}
