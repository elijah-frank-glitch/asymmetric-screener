import { useEffect, useState } from "react";

// Tacto: la misma respuesta para el ratón y para el dedo.
// Un solo oyente en el documento ilumina la tarjeta que tocas y la inclina; con el dedo funciona incluso mientras se desplaza la página.
const CARDS = ".ov-card,.hm-card,.box,.card,.ds-tile", MAX = 3.6;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// cuánto se inclina: solo las piezas que caben en la mano; las grandes llevan texto y se quedan quietas
export function lean(x, y, w, h) {
  const a = Math.min(1, Math.max(0, x / w)), b = Math.min(1, Math.max(0, y / h)), most = w > 640 || h > 460 ? 0 : MAX * Math.min(1, 260 / Math.max(w, h) + 0.35);
  return { fx: 100 * a, fy: 100 * b, rx: (0.5 - b) * 2 * most, ry: (a - 0.5) * 2 * most };
}

export function feel(root = document) {
  let card = null, raf = 0, last = null;
  const drop = () => { cancelAnimationFrame(raf); raf = 0; card?.classList.remove("felt", "held"); card = null; };
  const draw = () => {
    raf = 0; const { x, y, touch } = last, at = (touch ? document.elementFromPoint(x, y) : last.target)?.closest?.(CARDS) ?? null;
    if (at !== card) { card?.classList.remove("felt", "held"); card = at; }
    if (!card) return; const b = card.getBoundingClientRect(), q = lean(x - b.left, y - b.top, b.width, b.height), s = card.style, flat = still();
    s.setProperty("--fx", q.fx.toFixed(1) + "%"); s.setProperty("--fy", q.fy.toFixed(1) + "%"); s.setProperty("--rx", (flat ? 0 : q.rx).toFixed(2) + "deg"); s.setProperty("--ry", (flat ? 0 : q.ry).toFixed(2) + "deg");
    card.classList.add("felt"); card.classList.toggle("held", touch && !flat);
  };
  const go = (p) => { last = p; raf ||= requestAnimationFrame(draw); };
  const mouse = (e) => { if (e.pointerType !== "touch") go({ x: e.clientX, y: e.clientY, target: e.target, touch: false }); };
  const finger = (e) => { const t = e.touches[0]; if (t && e.touches.length === 1) go({ x: t.clientX, y: t.clientY, touch: true }); };
  const on = { passive: true }, all = [["pointermove", mouse], ["touchstart", finger], ["touchmove", finger], ["touchend", drop], ["touchcancel", drop]];
  for (const [k, f] of all) root.addEventListener(k, f, on); document.documentElement.addEventListener("pointerleave", drop);
  return () => { drop(); for (const [k, f] of all) root.removeEventListener(k, f, on); document.documentElement.removeEventListener("pointerleave", drop); };
}

// lectura de una gráfica: se recorre con el ratón o con el dedo; al soltar el dedo la lectura se queda a la vista
export const probe = (read, clear) => ({ onPointerMove: read, onPointerDown: read, onPointerLeave: (e) => { if (e.pointerType !== "touch") clear(); } });

export function useNarrow() {
  const q = "(max-width: 700px)", [n, setN] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), on = () => setN(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return n;
}
