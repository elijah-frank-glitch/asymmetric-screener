import React, { useMemo, useState } from "react";
import { fmtX } from "../format.js";
import { ridges, LO, HI } from "./ridges.js";

// Cordillera de sectores: cada cresta es la distribución real del caso base de las empresas de un sector.
// La parte verde de la línea es la que al menos se duplica. Pulsar una cresta filtra el Screener.
const W = 620, H = 250, X = (v) => ((v - LO) / (HI - LO)) * W;
export default function Ridges({ D, R, meta, universe, chosen, onPick }) {
  const rows = useMemo(() => ridges(D, R, universe), [D, R, universe]), [hover, setHover] = useState(null);
  if (rows.length < 2) return null;
  const top = 96, gap = (H - top - 30) / (rows.length - 1), max = Math.max(...rows.map((r) => r.peak)), tall = 92;
  const path = (r, y, close) => "M" + r.y.map((v, k) => `${((k / (r.y.length - 1)) * W).toFixed(1)},${(y - (tall * v) / max).toFixed(1)}`).join("L") + (close ? `L${W},${H}L0,${H}Z` : "");
  const at = hover ?? (chosen.length === 1 ? rows.find((r) => D.sectors[r.sector] === chosen[0])?.sector : null), focus = rows.find((r) => r.sector === at);
  return (
    <div className="rg">
      <div className="rg-read" aria-live="polite">{focus ? <><b>{meta.sectorEs[focus.sector]}</b><span>{focus.n.toLocaleString("es")} empresas · mediana {fmtX(focus.median)} · <em>{Math.round(100 * focus.double)} % se duplica</em></span></> : <><b>Cordillera de sectores</b><span>Cada cresta reparte sus empresas por caso base. En verde, desde 2×.</span></>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Distribución del caso base por sector" onPointerLeave={() => setHover(null)}>
        <defs><linearGradient id="rg-line" gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0"><stop offset={X(1) / W} stopColor="#c9d8e4" /><stop offset={X(1) / W} stopColor="#5fe0b0" /></linearGradient>
          <linearGradient id="rg-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0d2233" /><stop offset="1" stopColor="#0a1724" /></linearGradient></defs>
        {[0, 1, 2].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1="24" y2={H - 20} className="rg-grid" /><text x={X(v)} y={H - 5} textAnchor="middle">{2 ** v}×</text></g>)}
        {rows.map((r, k) => { const y = top + k * gap, on = at === r.sector; return (
          <g key={r.sector} className={"rg-row" + (on ? " on" : at != null ? " off" : "")} role="button" tabIndex={0} aria-pressed={chosen.includes(D.sectors[r.sector])}
            aria-label={`${meta.sectorEs[r.sector]}: ${Math.round(100 * r.double)} % se duplica en el caso base`} onPointerEnter={() => setHover(r.sector)} onFocus={() => setHover(r.sector)} onBlur={() => setHover(null)}
            onClick={() => onPick(D.sectors[r.sector])} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(D.sectors[r.sector]); } }}>
            <path d={path(r, y, true)} fill="url(#rg-fill)" /><path d={path(r, y)} fill="none" stroke="url(#rg-line)" />
          </g>); })}
      </svg>
    </div>
  );
}
