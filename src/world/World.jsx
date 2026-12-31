import React, { useEffect, useRef, useState } from "react";
import { Planet, stamp } from "./planet.js";
import "./world.css";

const NUM = ["atm", "ring", "crack", "light", "storm"];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Mundo vivo: gira, se arrastra, y pasa de un estado a otro sin saltos cuando cambian sus datos.
//   scale tamaño relativo (0 a 1) · speed giro · heat destello breve al cambiar de año
export default function World({ look, scale = 1, speed = 0.12, label, fill = 0.3, className = "", ghosts = null, sun }) {
  const box = useRef(null), canvas = useRef(null), now = useRef(null), want = useRef(null), [flat, setFlat] = useState(false), [born, setBorn] = useState(false);
  want.current = { look, scale, speed, fill, sun }; const poke = useRef(() => {});
  useEffect(() => {
    let p; try { p = new Planet(canvas.current); } catch { setFlat(true); return; }
    const calm = still(), s = (now.current = { ...look, scale: calm ? scale : scale * 0.72, spin: 0.6, push: 0, t: 0 }); let raf = 0, last = 0, on = true, dead = false, w = 1, h = 1, drag = null, shown = false;
    const step = (ts) => {
      raf = 0; if (dead || !on || document.hidden) { last = 0; return; } const dt = Math.min(60, ts - (last || ts - 16)); last = ts; const t = want.current, k = calm ? 1 : 1 - Math.exp(-dt / 210); let moving = false;
      for (const id of NUM) { s[id] += (t.look[id] - s[id]) * k; if (Math.abs(t.look[id] - s[id]) > 0.002) moving = true; }
      s.scale += (t.scale - s.scale) * k; if (Math.abs(t.scale - s.scale) > 0.001) moving = true;
      if (!calm) { s.t += dt / 1000; s.spin += dt * 0.001 * t.speed + s.push * dt * 0.06; } else s.spin += s.push * dt * 0.06; if (!drag) s.push *= Math.exp(-dt / 480); if (Math.abs(s.push) > 0.0004) moving = true;
      const drawn = p.draw({ ...t.look, atm: s.atm, ring: s.ring, crack: s.crack, light: s.light, storm: s.storm }, { x: canvas.current.width / 2, y: canvas.current.height / 2, r: Math.min(w, h) * t.fill * Math.max(0.06, s.scale), t: s.t, spin: s.spin, sun: t.sun });
      if (drawn && !shown) { shown = true; setBorn(true); }
      if (!calm || moving || !drawn) go(); else last = 0;
    };
    const go = () => { if (!raf && !dead && on) raf = requestAnimationFrame(step); }; poke.current = go;
    const size = new ResizeObserver(() => { const r = box.current.getBoundingClientRect(), d = Math.min(1.6, devicePixelRatio || 1), cap = Math.min(1, 1700 / Math.max(r.width * d, r.height * d)); w = canvas.current.width = Math.max(1, Math.round(r.width * d * cap)); h = canvas.current.height = Math.max(1, Math.round(r.height * d * cap)); go(); }); size.observe(box.current);
    const see = new IntersectionObserver(([e]) => { on = e.isIntersecting; go(); }); see.observe(box.current); const show = () => go(); document.addEventListener("visibilitychange", show);
    const el = canvas.current, down = (e) => { drag = e.clientX; el.setPointerCapture(e.pointerId); }, move = (e) => { if (drag == null) return; const d = e.clientX - drag; drag = e.clientX; s.spin -= d * 0.008; s.push = -d * 0.008 * 0.9; go(); }, up = () => { drag = null; go(); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { dead = true; cancelAnimationFrame(raf); size.disconnect(); see.disconnect(); document.removeEventListener("visibilitychange", show); p.free(); };
  }, [look.seed]);
  useEffect(() => { poke.current(); });
  return <div ref={box} className={"world " + (born ? "born " : "") + className} role="img" aria-label={label}>{flat ? <span className="world-flat" style={{ scale: String(scale) }} /> : <canvas key={look.seed} ref={canvas} />}{ghosts}</div>;
}
// Mundo pequeño y quieto para listas. Gira un poco al pasar el cursor por la tarjeta que lo contiene.
export function Stamp({ look, size = 120, fill = 0.34, live = false }) {
  const ref = useRef(null), [flat, setFlat] = useState(false);
  useEffect(() => {
    const c = ref.current, d = Math.min(2, devicePixelRatio || 1); c.width = c.height = Math.round(size * d); let raf = 0, t = 0, spin = 0.8, last = 0;
    const first = stamp(c, look, { t: 2, spin, fill }); if (first === false) return setFlat(true);
    if (first === null) { const again = () => { const k = stamp(c, look, { t: 2, spin, fill }); if (k === null) raf = requestAnimationFrame(again); else if (k === false) setFlat(true); }; raf = requestAnimationFrame(again); return () => cancelAnimationFrame(raf); }
    if (!live || still()) return; const run = (ts) => { const dt = Math.min(50, ts - (last || ts)); last = ts; t += dt / 1000; spin += dt * 0.0007; stamp(c, look, { t: 2 + t, spin, fill }); raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); return () => cancelAnimationFrame(raf);
  }, [look, size, fill, live]);
  return <span className="stamp" aria-hidden="true" style={{ width: size, height: size }}>{flat ? <span className="world-flat" /> : <canvas ref={ref} />}</span>;
}
