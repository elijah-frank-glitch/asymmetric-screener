import React, { useMemo } from "react";
import { targets } from "../ml/features.js";
import { duration, pct } from "../ml/research.js";

// Tres cumbres: la altura es la probabilidad de cada meta y la niebla llega hasta la probabilidad de perder.
// Una cumbre tapada por la niebla es una meta menos probable que terminar con menos dinero.
const W = 560, H = 214, B = 182, SHAPE = [[0, 0], [0.16, 0.2], [0.27, 0.32], [0.36, 0.62], [0.43, 0.74], [0.5, 1], [0.58, 0.8], [0.66, 0.66], [0.74, 0.36], [0.86, 0.16], [1, 0]];
const median = (a) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
export default function Peaks({ rows, j, h, onPick }) {
  const v = useMemo(() => [0, 1, 2, 3].map((k) => median(rows.map((r) => r.adj[k]))), [rows]);
  if (!rows.length || !v.every(Number.isFinite)) return null;
  const top = Math.max(0.12, Math.ceil(Math.max(...v) * 10 + 0.3) / 10), Y = (p) => B - (p / top) * (B - 18), fog = Y(v[3]), over = [0, 1, 2].filter((k) => v[k] > v[3]).map((k) => targets[k] + "×");
  return <figure className="pk"><figcaption><b>Qué asoma sobre la niebla</b><span>{over.length ? <>A {duration(h)}, {over.join(" y ")} es más probable que perder dinero.</> : <>A {duration(h)}, perder dinero es más probable que cualquiera de las tres metas.</>}</span></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Probabilidad mediana por meta frente a la de perder dinero">
      <defs><linearGradient id="pk-fog" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--fog)" stopOpacity=".34" /><stop offset=".3" stopColor="var(--fog)" stopOpacity=".5" /><stop offset="1" stopColor="var(--fog)" stopOpacity=".72" /></linearGradient></defs>
      {[2, 1, 0].map((k) => { const x0 = [10, 170, 330][k], w = [230, 200, 170][k], y = (f) => B - f * (B - Y(v[k])); return (
        <g key={k} className={"pk-peak" + (k === j ? " on" : "")} role="button" tabIndex={0} aria-pressed={k === j} aria-label={`${targets[k]} veces: ${pct(v[k])}`} onClick={() => onPick(k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(k); } }}>
          <path d={"M" + SHAPE.map(([a, b]) => `${x0 + a * w},${y(b).toFixed(1)}`).join("L") + "Z"} /><path className="pk-snow" d={"M" + SHAPE.slice(3, 8).map(([a, b]) => `${x0 + a * w},${y(b).toFixed(1)}`).join("L") + `L${x0 + 0.56 * w},${y(0.6)}L${x0 + 0.5 * w},${y(0.72)}L${x0 + 0.44 * w},${y(0.56)}Z`} />
        </g>); })}
      <rect x="0" y={fog} width={W} height={B - fog} fill="url(#pk-fog)" /><line x1="0" x2={W} y1={fog} y2={fog} className="pk-line" />
      {[0, 1, 2].map((k) => { const x = [10, 170, 330][k] + [230, 200, 170][k] / 2; return <g key={k} className={"pk-label" + (k === j ? " on" : "")}><text x={x} y={Math.min(Y(v[k]) - 7, B - 14)} textAnchor="middle">{pct(v[k], 0)}</text><text x={x} y={H - 8} textAnchor="middle">{targets[k]}×</text></g>; })}
      <text x={W - 4} y={fog - 6} textAnchor="end" className="pk-loss">Perder dinero {pct(v[3], 0)}</text>
    </svg>
    <small>Mediana de las {rows.length.toLocaleString("es")} empresas que cumplen tus filtros, ajustada a lo ocurrido en las pruebas.</small></figure>;
}
