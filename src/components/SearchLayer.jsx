import React, { useEffect, useMemo, useRef, useState } from "react";
import "./searchlayer.css";
import { parseIdea, criterionLabel, findCompany, MAX_QUERY } from "../search/parse.js";
import { PARTS } from "../search/parts.js";
import { useWatch } from "../watch.js";

// Buscador a pantalla completa. Se despliega desde el botón de la portada y muestra, mientras escribes, qué está entendiendo.
export default function SearchLayer({ D, meta, from, text, setText, submit, busy, examples, close, open }) {
  const ref = useRef(null), input = useRef(null), watch = useWatch(), [slow, setSlow] = useState(text), [out, setOut] = useState(false);
  useEffect(() => { const d = ref.current; d.showModal(); if (matchMedia("(pointer: fine)").matches) input.current.focus(); return () => d.close(); }, []);
  useEffect(() => { const t = setTimeout(() => setSlow(text), 160); return () => clearTimeout(t); }, [text]);
  const got = useMemo(() => { const q = slow.trim(); if (q.length < 3) return null; try { const p = parseIdea(q, D, meta), who = q.split(/\s+/).length <= 4 ? findCompany(D, q, false) : null; return { chips: [...new Set(p.criteria.map(criterionLabel))], similar: p.similar, unknown: p.unknown, who }; } catch { return null; } }, [slow, D, meta]);
  const leave = () => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return close(); setOut(true); setTimeout(close, 320); };
  const add = (x) => { const has = text.toLowerCase().includes(x.toLowerCase()), next = has ? text.replace(new RegExp(",?\\s*" + x.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), "i"), "").replace(/^,\s*/, "") : text.trim() ? text.trim().replace(/,$/, "") + ", " + x[0].toLowerCase() + x.slice(1) : x; setText(next.slice(0, MAX_QUERY)); };
  const recent = watch.recent.map((s) => D.sym.indexOf(s)).filter((k) => k >= 0).slice(0, 5);
  return <dialog ref={ref} className={"sl" + (out ? " out" : "")} style={{ "--ox": from.x + "px", "--oy": from.y + "px" }} aria-label="Buscador" onCancel={(e) => { e.preventDefault(); leave(); }}>
    <div className="sl-in">
      <button className="sl-x" onClick={leave}>Cerrar</button>
      <h2>¿Qué tipo de empresa estás buscando?</h2>
      <form role="search" onSubmit={(e) => { e.preventDefault(); if (text.trim()) submit(text); }}>
        <textarea ref={input} rows={2} value={text} maxLength={MAX_QUERY} onChange={(e) => setText(e.target.value.replace(/\n/g, " "))} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) submit(text); } }} aria-label="Describe la empresa que buscas" placeholder="Descríbela con tus palabras, o escribe su nombre" />
        <button type="submit" disabled={busy || !text.trim()}>{busy ? "Buscando…" : "Buscar"}</button>
      </form>
      <div className={"sl-got" + (got ? " on" : "")} aria-live="polite">{got && <>
        {got.who != null && <button className="sl-who" onClick={() => open(got.who)}>Ir directo a <b>{D.name[got.who]}</b></button>}
        {(got.chips.length > 0 || got.similar != null) && <p><span>Así lo entiendo</span>{got.similar != null && <i>Parecidas a {D.name[got.similar]}</i>}{got.chips.map((c) => <i key={c}>{c}</i>)}</p>}
        {!got.chips.length && got.similar == null && got.who == null && <p><span>Aún no reconozco una condición. Al buscar reviso también las descripciones de las empresas.</span></p>}</>}</div>
      <div className="sl-parts">{PARTS.map(([t, xs], k) => <section key={t} style={{ "--n": k }}><h3>{t}</h3>{xs.map((x) => { const on = text.toLowerCase().includes(x.toLowerCase()); return <button key={x} aria-pressed={on} onClick={() => add(x)}>{x}</button>; })}</section>)}
        <section style={{ "--n": 5 }}><h3>{recent.length ? "Vistas hace poco" : "Pruébalo ya"}</h3>{recent.length ? recent.map((i) => <button key={i} onClick={() => open(i)}>{D.name[i]}</button>) : examples.slice(5, 7).map((x) => <button key={x} onClick={() => submit(x)}>{x}</button>)}</section></div>
      <div className="sl-ex"><h3>O empieza con una búsqueda completa</h3>{examples.slice(0, 5).map((x) => <button key={x} onClick={() => submit(x)}>{x}</button>)}</div>
      <p className="sl-note">Todo ocurre en tu navegador: lo que escribes no se envía a ningún servidor.</p>
    </div>
  </dialog>;
}
