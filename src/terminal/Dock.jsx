import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import "./terminal.css";
import { readView, saveView } from "../vista/prefs.js";
import { strategies } from "../adaptive.js";
import { fmtUsd } from "../format.js";
const Console = lazy(() => import("./Console.jsx"));
const es = (x, d = 0) => x.toLocaleString("es", { maximumFractionDigits: d, useGrouping: "always" }), MIN = 180;
const room = () => Math.max(MIN, window.innerHeight - 190);

// Barra de estado permanente y cajón de la terminal. La consola se descarga la primera vez que se abre.
export default function Dock({ ctx, state, vigil, busy, tab, goTab, onLeave }) {
  const [open, setOpen] = useState(() => readView("term.open", false)), [h, setH] = useState(() => readView("term.h", 360)), [max, setMax] = useState(false), drag = useRef(null);
  const show = useCallback((v) => { setOpen(v); saveView("term.open", v); }, []);
  const size = (v) => { const n = Math.round(Math.min(room(), Math.max(MIN, v))); setMax(false); setH(n); return n; };
  useEffect(() => {
    const on = (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "j") { e.preventDefault(); if (!open) onLeave(); show(!open); } };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, [open, show, onLeave]);
  const { D, meta, ranked, settings } = ctx, book = state.book, preset = strategies[settings.preset]?.name ?? "Personalizado";
  return (
    <section className={"dock" + (open ? " open" : "")} aria-label="Terminal">
      {open && <>
        <div className="dk-grip" role="separator" aria-orientation="horizontal" aria-label="Altura de la terminal" aria-valuemin={MIN} aria-valuemax={room()} aria-valuenow={h} tabIndex={0}
          onKeyDown={(e) => { const d = { ArrowUp: 40, ArrowDown: -40 }[e.key]; if (d) { e.preventDefault(); saveView("term.h", size(h + d)); } }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, h: max ? room() : h }; }}
          onPointerMove={(e) => { if (drag.current) size(drag.current.h + drag.current.y - e.clientY); }}
          onPointerUp={() => { if (drag.current) saveView("term.h", h); drag.current = null; }} onDoubleClick={() => setMax(!max)} />
        <div className="dk-body" style={{ height: max ? "calc(100dvh - 190px)" : `min(${h}px, calc(100dvh - 190px))` }}>
          <Suspense fallback={<p className="dk-wait">Abriendo la terminal…</p>}><Console ctx={ctx} tab={tab} max={max} onMax={() => setMax(!max)} onClose={() => show(false)} /></Suspense>
        </div>
      </>}
      <div className="dk-bar">
        <button className="dk-open" aria-expanded={open} onClick={() => show(!open)} title="Abrir o cerrar la terminal (Ctrl J)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 7 5 5-5 5M13 17h6" /></svg>Terminal<kbd>Ctrl J</kbd></button>
        <button onClick={() => goTab("screener")} title="Empresas que pasan tus filtros">Ranking <b>{busy ? "…" : es(ranked.length)}</b></button>
        <button onClick={() => goTab("portfolio")} title="Tus posiciones">Mi cartera {book ? <><b>{fmtUsd(book.total)}</b>{Number.isFinite(book.gainPct) && <b className={book.gainPct < 0 ? "bad" : "good"}>{(book.gainPct < 0 ? "−" : "+") + es(Math.abs(100 * book.gainPct), 1)} %</b>}</> : <b>sin posiciones</b>}</button>
        <button onClick={() => goTab("home")} className={vigil.hits ? "lit" : ""} title="Avisos que se cumplen con este corte de datos">Avisos <b>{vigil.alerts.length ? `${vigil.hits} de ${vigil.alerts.length}` : "0"}</b></button>
        {vigil.next && <button className="dk-wide" onClick={() => ctx.act.open(vigil.next.i)} title="Próximos resultados entre las que sigues o tienes">Resultados <b>{D.ticker[vigil.next.i]} {vigil.next.days ? `en ${vigil.next.days} ${vigil.next.days === 1 ? "día" : "días"}` : "hoy"}</b></button>}
        <span className="dk-fill" />
        <button className="dk-wide" onClick={() => goTab("metrics")} title="Modelo activo">Modelo <b>{preset.replace(" (default)", "")}, {settings.horizon} {settings.horizon === 1 ? "año" : "años"}</b></button>
        <span className="dk-date">Datos al <b>{new Date(meta.fetchedAt).toLocaleDateString("es", { day: "numeric", month: "short" })}</b></span>
      </div>
    </section>
  );
}
