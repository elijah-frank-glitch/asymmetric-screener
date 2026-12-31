import React, { useEffect, useMemo, useRef, useState } from "react";
import { fold } from "../search/text.js";
import { avColor } from "./Screener.jsx";

// Búsqueda global de la cabecera: abre una empresa por nombre o símbolo, o manda la frase al buscador de ideas.
export default function TopSearch({ D, meta, onOpen, onIdea, sections, onSection, onLeave, id = "top-hits", label = "Buscar empresa o describir una idea", placeholder = matchMedia("(pointer: coarse)").matches ? "Empresa o idea…" : "Buscar…  Ctrl K", autoFocus = false }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [at, setAt] = useState(0), [menu, setMenu] = useState(false);
  const input = useRef(null), names = useRef(null);
  useEffect(() => {
    if (!onIdea) return; // los atajos "/" y Ctrl+K son solo de la cabecera
    const on = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); onLeave?.(); setMenu(true); setOpen(true); setTimeout(() => { input.current?.focus(); input.current?.select(); }, 40); return; } // espera a que se cierre la ficha
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, []);
  const hits = useMemo(() => {
    const t = fold(q).trim(); if (t.length < 2) return [];
    names.current ??= D.name.map(fold);
    const out = [];
    for (let i = 0; i < D.n; i++) {
      const s = D.ticker[i].toLowerCase(), n = names.current[i];
      const r = s === t ? 4 : n.startsWith(t) ? 3 : s.startsWith(t) ? 2 : n.includes(" " + t) ? 1 : 0;
      if (r) out.push([i, r + Math.log10((D.cols.mcap[i] || 1) + 1) / 8]);
    }
    return out.sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  }, [q, D]);
  const t = fold(q).trim(), places = (sections ?? []).filter(([, l]) => (t.length > 1 ? fold(l).split(" ").some((w) => w.startsWith(t)) || fold(l).startsWith(t) : menu && !t)).map(([k, l]) => ({ place: k, l }));
  const items = [...(t.length > 3 ? places : []), ...hits.map((i) => ({ i })), ...(onIdea && q.trim().length > 2 ? [{ idea: true }] : []), ...(t.length > 3 ? [] : places)];
  const go = (x) => { if (!x) return; if (x.place) onSection(x.place); else if (x.idea) onIdea(q.trim()); else onOpen(x.i); setOpen(false); setMenu(false); setQ(""); input.current?.blur(); };
  // una frase larga casi nunca es el nombre de una empresa
  const first = places.length && (t.length > 3 || !hits.length) ? 0 : q.trim().split(/\s+/).length > 3 || !hits.length ? Math.max(0, items.findIndex((x) => x.idea)) : 0;
  useEffect(() => { setAt(first); }, [q, first]);
  return (
    <div className="top-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setMenu(false); } }}>
      <input ref={input} type="search" role="combobox" aria-expanded={open && items.length > 0} aria-controls={id} autoFocus={autoFocus} aria-label={label} placeholder={placeholder} value={q} maxLength={600}
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(items[at]); } // sin preventDefault, el mismo Enter pulsaría «Volver» en la ficha recién abierta
          else if (e.key === "Escape") { setOpen(false); input.current.blur(); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % (items.length || 1)); } }} />
      {open && items.length > 0 && <ul id={id} role="listbox">{items.map((x, k) => <li key={x.place ?? (x.idea ? "idea" : x.i)} role="option" aria-selected={k === at}><button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => go(x)}>
        {x.place ? <><span className="av" style={{ background: "#9fb6d3" }}>→</span><span>{x.l}<small>Ir a la sección</small></span></> : x.idea ? <><span className="av" style={{ background: "#43c99d" }}>✦</span><span>Buscar como idea<small>“{q.trim()}”</small></span></> : <><span className="av" style={{ background: avColor(D.ticker[x.i]) }}>{D.ticker[x.i].slice(0, 2)}</span><span><b>{D.ticker[x.i]}</b> <small style={{ display: "inline" }}>{meta.exchanges[D.exchange[x.i]]}</small><small>{D.name[x.i]}</small></span></>}</button></li>)}</ul>}
    </div>
  );
}
