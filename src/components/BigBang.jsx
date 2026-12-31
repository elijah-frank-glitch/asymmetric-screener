import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import "./bigbang.css";
import { Bang, shape } from "../cover/bang.js";
import { restAt, scatter } from "../cover/field.js";
import { tintOf } from "../world/identity.js";

// Al abrir la página nace el universo: cada punto que sale disparado es una empresa de los datos y acaba en su estrella de la portada.
// La primera vez, entre el estallido y la portada, los puntos dibujan qué se puede hacer aquí. Siempre se puede saltar.
const SEEN = "asymmetric.bang.v1", num = (x) => x.toLocaleString("es", { useGrouping: "always" });
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const BangContext = createContext(() => {});
export const useBang = () => useContext(BangContext);
export function firstBang() { if (typeof window === "undefined" || window.location.hash || calm()) return null; try { return localStorage.getItem(SEEN) ? "short" : "full"; } catch { return "full"; } }

function steps({ D, meta, ranked, star }) {
  return [
    { id: "all", name: "El universo", shape: "cloud", h: "Cada punto es una empresa en bolsa", p: `Son ${num(D.n)}, de ${meta.countries.length} países, con sus colores por actividad. Pasa el dedo o el ratón y muévelas.` },
    { id: "ideas", name: "Buscar", shape: "lens", h: "Descríbela con tus palabras", p: "Escribe que generen caja y crezcan más de 20 % al año. Aparecen las que cumplen, y por qué.", go: "Abrir el buscador" },
    { id: "galaxy", name: "Explorar", shape: "galaxy", h: "Viaja entre ellas", p: "Las que se dedican a lo mismo forman un cúmulo. Toca una estrella y llegas a su mundo.", go: "Entrar en la galaxia" },
    { id: "screener", name: "Filtrar", shape: "funnel", h: "Quédate solo con las que pasan", p: `Con los filtros de partida quedan ${num(ranked.length)}. Mueve los límites y la lista se rehace al instante.`, go: "Abrir los filtros" },
    { id: "open", name: "Desarmar", shape: "split", h: "Abre una empresa y desármala", p: "Sus cuatro estados, su historia, los supuestos que tú mueves, los analistas, sus ventajas y su moat.", go: `Abrir ${D.name[star].replace(/[,.]? (Corporation|Corp|Inc|Company|Co|plc)\.?$/i, "")} de ejemplo` },
    { id: "backtest", name: "Comprobar", shape: "path", h: "Comprueba si habría funcionado", p: "Las reglas se prueban con años que ya pasaron. Los fallos se publican igual que los aciertos.", go: "Ver la prueba" },
  ];
}
const STAY = 5200;

export default function BigBang({ mode, world, progress, act, onEnd }) {
  const dialog = useRef(null), canvas = useRef(null), bar = useRef(null), eng = useRef(null), ids = useRef(null), ended = useRef(false), drag = useRef(null);
  const [phase, setPhase] = useState("wait"), [at, setAt] = useState(0), [paused, setPaused] = useState(() => calm()), still = useMemo(calm, []);
  const list = useMemo(() => { if (!world) return []; const cap = world.D.cols.mcap; let star = 0; for (let i = 0; i < world.D.n; i++) if (cap[i] > (cap[star] || 0)) star = i; return steps({ ...world, star }).map((s) => ({ ...s, star })); }, [world]);

  useEffect(() => {
    const d = dialog.current; d.showModal(); d.focus(); document.documentElement.dataset.bang = "on";
    try { const n = innerWidth < 760 ? 9000 : 16000, e = (eng.current = new Bang(canvas.current, n, { still })); e.zoomTo = e.zoom = 0.9; } catch { eng.current = null; }
    const size = new ResizeObserver(() => { eng.current?.resize(d.clientWidth, d.clientHeight, Math.min(2, devicePixelRatio || 1)); }); size.observe(d);
    return () => { size.disconnect(); eng.current?.end(); eng.current = null; if (document.documentElement.dataset.bang === "on") delete document.documentElement.dataset.bang; };
  }, [still]);

  // con los datos listos: los puntos se vuelven empresas y todo estalla
  useEffect(() => {
    if (!world || phase !== "wait") return; const e = eng.current, { D, ranked } = world; let on = true; const timers = [], later = (ms, f) => timers.push(setTimeout(() => on && f(), ms));
    if (e) {
      const own = new Int32Array(e.n), pass = new Uint8Array(D.n), m = Math.min(ranked.length, Math.round(e.n * 0.7)); for (const i of ranked) pass[i] = 1; for (let k = 0; k < m; k++) own[k] = ranked[k];
      for (let k = m, i = 0, step = Math.max(1, Math.floor((D.n - ranked.length) / (e.n - m))); k < e.n; k++) { do i = (i + 1) % D.n; while (pass[i]); own[k] = i; for (let j = 1; j < step; j++) i = (i + 1) % D.n; }
      ids.current = { own, live: m }; const c = new Float32Array(3 * e.n); for (let k = 0; k < e.n; k++) { const t = tintOf(D, own[k]), g = (t[0] + t[1] + t[2]) / 3; for (let j = 0; j < 3; j++) c[3 * k + j] = Math.min(1, Math.max(0.05, (g + (t[j] - g) * 1.7) * 1.12)); } e.paint(c); // un poco más vivos: aquí cada punto es muy pequeño
    }
    const lead = still || !e ? 0 : 620; if (e && !still) { e.coreTo = 1.1; e.to(shape("point", e.n), { ms: lead, spin: 3 }); }
    later(lead, () => { setPhase("bang"); if (e) { e.boom(); e.to(shape("cloud", e.n), { ms: 1900, burst: 1, zoom: 1.05, spin: 0.12 }); if (still) { e.core = 0; e.ring = 0; } } });
    later(lead + (still || !e ? 0 : mode === "full" ? 1500 : 1250), () => (mode === "full" ? setPhase("guide") : finish()));
    return () => { on = false; if (!ended.current) timers.forEach(clearTimeout); };
  }, [world]);

  // cada paso, su forma
  useEffect(() => {
    if (phase !== "guide" || !list.length) return; const e = eng.current, s = list[at]; if (!e) return;
    const aim = () => { const asp = e.w / e.h, tall = asp < 0.9, all = s.id === "all"; return { zoom: all ? 0.85 : tall ? Math.min(0.54, asp * 0.86) : Math.min(0.76, asp * 0.5), at: all ? [0, 0] : tall ? [0, 0.34] : [asp * 0.44, 0.02], tilt: { lens: 0, path: 0.08, funnel: 0.22, split: 0.06, galaxy: 0.75 }[s.shape] ?? 0.3, spin: { lens: 0, path: 0 }[s.shape] ?? 0.32 }; };
    const o = aim(); e.settle = ["lens", "path", "split"].includes(s.shape); if (e.settle) e.yaw = Math.atan2(Math.sin(e.yaw), Math.cos(e.yaw)); e.to(shape(s.shape, e.n), { ms: 1300, ...o });
    const fit = () => { const n = aim(); e.zoomTo = n.zoom; e.atTo = n.at; if (e.still) { e.zoom = n.zoom; e.at = [...n.at]; } e.wake(); }; addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, [phase, at, list]);

  // avance automático, con el tiempo a la vista
  useEffect(() => {
    if (phase !== "guide" || paused) return; let raf = 0, t0 = 0; const run = (t) => { t0 ||= t; const k = Math.min(1, (t - t0) / STAY); bar.current?.style.setProperty("--k", k); if (k < 1) raf = requestAnimationFrame(run); else if (at < list.length - 1) setAt(at + 1); else finish(); };
    raf = requestAnimationFrame(run); return () => cancelAnimationFrame(raf);
  }, [phase, at, paused, list.length]);

  // final: cada punto viaja a su estrella y debajo aparece la portada
  const finish = (go) => {
    if (ended.current) return; ended.current = true; try { localStorage.setItem(SEEN, "1"); } catch { /* sin almacenamiento: volverá a verse */ }
    const e = eng.current, root = document.documentElement, close = () => { root.dataset.bang = "out"; setTimeout(() => { if (root.dataset.bang === "out") delete root.dataset.bang; }, 2400); }; setPhase("out");
    if (go || !e || !ids.current || still) { close(); go?.(); dialog.current?.classList.add("quick"); setTimeout(onEnd, 420); return; }
    const { own, live } = ids.current, asp = e.w / e.h, sky = new Float32Array(3 * e.n); for (let k = 0; k < e.n; k++) { const i = own[k], [x, y] = k < live ? [scatter(i, 1), scatter(i, 2) * 1.05] : restAt(i); sky[3 * k] = (2 * x - 1) * asp; sky[3 * k + 1] = 1 - 2 * y; }
    e.gasTo = 0; e.to(sky, { ms: 1500, flat: true, zoom: 1, at: [0, 0], tilt: 0, spin: 0 }); e.leave(); setTimeout(close, 700); setTimeout(() => dialog.current?.classList.add("fade"), 950); setTimeout(onEnd, 1900);
  };
  const s = list[at], leaveTo = (x) => finish(() => (x.id === "open" ? act.open(x.star) : act.tab(x.id)));
  const step = (d) => { const n = at + d; if (n >= list.length) finish(); else if (n >= 0) setAt(n); };
  const key = (e) => { if (e.key === "Escape") { e.preventDefault(); finish(); } else if (phase === "guide" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); step(e.key === "ArrowRight" ? 1 : -1); } };
  const move = (e) => { const g = eng.current; if (!g || still) return; g.point(e.clientX, e.clientY, e.buttons > 0); if (drag.current != null && e.buttons) g.drag(e.clientX - drag.current); drag.current = e.clientX; };
  return <dialog ref={dialog} className={"bb p-" + phase} tabIndex={-1} aria-label="Presentación de Asymmetric" onKeyDown={key} onCancel={(e) => { e.preventDefault(); finish(); }} onPointerMove={move} onPointerDown={(e) => { drag.current = e.clientX; move(e); if (mode === "short" && phase !== "wait") finish(); }} onPointerUp={(e) => { if (e.pointerType !== "mouse") eng.current?.leave(); }} onPointerLeave={() => eng.current?.leave()}>
    <canvas ref={canvas} aria-hidden="true" /><div className="bb-flash" aria-hidden="true" />
    {phase === "wait" && <div className="bb-wait" role="status"><b>{world ? "Todo listo" : "Reuniendo las empresas del mundo"}</b><div className="progress" aria-hidden="true"><i style={{ width: Math.round((world ? 1 : Math.min(0.97, progress || 0)) * 100) + "%" }} /></div></div>}
    {phase === "guide" && s && <>
      <section className="bb-say" key={s.id} aria-live="polite"><h2>{s.h}</h2><p>{s.p}</p><div>{s.go && <button className="bb-go" onClick={() => leaveTo(s)}>{s.go}</button>}<button onClick={() => step(1)}>{at === list.length - 1 ? "Entrar" : "Siguiente"}</button></div></section>
      <nav className="bb-nav" ref={bar} aria-label="Qué puedes hacer aquí">{list.map((x, k) => <button key={x.id} aria-current={k === at ? "step" : undefined} className={k < at ? "past" : ""} onClick={() => { bar.current?.style.setProperty("--k", 0); setAt(k); }}><i />{x.name}</button>)}</nav>
    </>}
    {phase !== "out" && <div className="bb-top">{phase === "guide" && !still && <button onClick={() => setPaused(!paused)}>{paused ? "Seguir" : "Pausar"}</button>}<button onClick={() => finish()}>Saltar</button></div>}
  </dialog>;
}
