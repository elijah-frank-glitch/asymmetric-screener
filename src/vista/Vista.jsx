import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./vista.css";
import { readView, saveView } from "./prefs.js";

// Cada sección es un lugar del mismo territorio que la portada. El título va entre el cielo y la tierra:
// la cumbre pasa por delante de las letras. Se pliega y recuerda cómo la dejaste.
const files = import.meta.glob("./img/*.webp", { eager: true, query: "?url", import: "default" });
const RATIO = { ml: 0.66, screener: 0.62, portfolio: 0.78, track: 0.74, backtest: 0.72, metrics: 0.7, method: 0.74, home: 0.72 };
// cuánto se sube la foto (en % de su alto) para que la cumbre quede a la vista, y qué títulos van delante porque a la izquierda no hay cielo
const LIFT = { ml: 9, screener: 27, portfolio: 36, track: 11, backtest: 8, metrics: 11, method: 26, home: 17 }, FRONT = new Set(["portfolio", "method"]);
const Layer = React.forwardRef(function Layer({ id, kind }, ref) {
  const src = (w) => files[`./img/${id}-${kind}-${w}.webp`]; if (!src(2400)) return null;
  return <img ref={ref} className={"vs-" + kind} alt="" draggable="false" src={src(2400)} srcSet={`${src(1200)} 1200w, ${src(2400)} 2400w`} sizes="(max-width: 700px) 200vw, 105vw" />;
});

export default function Vista({ id, title, lead, children, tools, deck, short, scroller }) {
  const root = useRef(null), land = useRef(null), word = useRef(null), sky = useRef(null);
  const [open, setOpen] = useState(() => readView("vista." + id, true)), [away, setAway] = useState(false);
  const shown = open && !away, toggle = () => { const next = !shown; setAway(false); setOpen(next); saveView("vista." + id, next); };
  // la vista se recoge sola cuando se empieza a recorrer una tabla larga; no cambia lo que elegiste
  useEffect(() => { const el = scroller?.current; if (!el) return; const on = () => { if (el.scrollTop > 60) setAway(true); }; el.addEventListener("scroll", on, { passive: true }); return () => el.removeEventListener("scroll", on); }, [scroller]);
  useLayoutEffect(() => {
    const box = root.current, calm = matchMedia("(prefers-reduced-motion: reduce)"); if (!box || calm.matches) return;
    let pane = box.parentElement; while (pane && !/auto|scroll/.test(getComputedStyle(pane).overflowY)) pane = pane.parentElement;
    let raf = 0, tx = 0, x = 0;
    const draw = () => { raf = 0; x += (tx - x) * 0.14; const s = Math.min(1.2, (pane?.scrollTop || 0) / Math.max(1, box.offsetHeight));
      if (sky.current) sky.current.style.transform = `translate3d(${x * 3}px,${s * 38}px,0)`;
      if (word.current) word.current.style.transform = `translate3d(${x * 6}px,${s * 74}px,0)`;
      if (land.current) land.current.style.transform = `translate3d(${x * -9}px,${s * 12}px,0)`;
      if (Math.abs(tx - x) > 0.004) wake(); };
    const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const move = (e) => { if (e.pointerType === "touch") return; const r = box.getBoundingClientRect(); tx = (2 * (e.clientX - r.left)) / r.width - 1; wake(); }, rest = () => { tx = 0; wake(); };
    box.addEventListener("pointermove", move, { passive: true }); box.addEventListener("pointerleave", rest); pane?.addEventListener("scroll", wake, { passive: true });
    return () => { cancelAnimationFrame(raf); box.removeEventListener("pointermove", move); box.removeEventListener("pointerleave", rest); pane?.removeEventListener("scroll", wake); };
  }, [id]);
  return (
    <section ref={root} className={"vista vista-" + id + (shown ? "" : " folded") + (FRONT.has(id) ? " front" : "") + (deck && shown ? " decked" : "")} style={{ "--ratio": RATIO[id], "--lift": -LIFT[id] + "%" }}>
      <div className="vs-stage">
        <div className="vs-photo" aria-hidden="true"><Layer ref={sky} id={id} kind="cielo" /></div>
        <div className="vs-dim" aria-hidden="true" />
        <h2 className="vs-word" style={{ "--n": String(title).length }}><span ref={word}>{title}</span></h2>
        <div className="vs-photo" aria-hidden="true"><Layer ref={land} id={id} kind="tierra" /></div>
        <div className="vs-shade" aria-hidden="true" />
        <div className="vs-body">
          <div className="vs-copy"><div className="vs-lead">{lead}</div>{tools && <div className="vs-tools">{tools}</div>}</div>
          {children && shown && <div className="vs-instrument">{children}</div>}
          {short && <div className="vs-short">{short}</div>}
        </div>
        <button className="vs-fold" aria-expanded={shown} aria-label={shown ? "Plegar la vista" : "Desplegar la vista"} title={shown ? "Plegar" : "Desplegar"} onClick={toggle}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={shown ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} /></svg></button>
      </div>
      {deck && shown && <div className="vs-deck">{deck}</div>}
    </section>
  );
}

// Panel desplegable que recuerda si lo dejaste abierto. El contenido no se monta hasta abrirlo.
export function Panel({ id, title, note, action, open: first = true, children, className = "" }) {
  const [open, setOpen] = useState(() => readView("panel." + id, first));
  return <section className={"pn " + (open ? "open " : "") + className} id={"pn-" + id}>
    <div className="pn-head"><button className="pn-toggle" aria-expanded={open} onClick={() => { setOpen(!open); saveView("panel." + id, !open); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg><h3>{title}</h3></button>{note && <span className="pn-note">{note}</span>}{open && action}</div>
    {open && <div className="pn-body">{children}</div>}
  </section>;
}
// Lecturas de instrumento: etiqueta, cifra y contexto
export const Readouts = ({ items }) => <dl className="rd">{items.filter(Boolean).map(([l, v, sub, tone]) => <div key={l}><dt>{l}</dt><dd className={tone || ""}>{v}</dd>{sub && <small>{sub}</small>}</div>)}</dl>;
