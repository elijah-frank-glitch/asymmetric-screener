import React, { useState } from "react";
import { useWidth } from "../vista/Charts.jsx";

// Estratos: cada abril es una capa, la más antigua abajo. Dentro de la capa, dónde terminó cada opción.
const x2 = (n) => n.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "×";
const NAMES = { learned: "Modelo adaptativo", equal: "Todas las elegibles", spy: "SPY" }, value = (p, k) => (k === "learned" ? p.learned.m : p[k]);
export default function Strata({ periods, h }) {
  const [box, W] = useWidth(), [year, pick] = useState(null), L = 56, R = 26, row = Math.max(24, Math.min(40, 330 / periods.length)), H = periods.length * row + 34;
  const all = periods.flatMap((p) => Object.keys(NAMES).map((k) => value(p, k))), lo = Math.min(0.7, ...all) * 0.96, hi = Math.max(2.1, ...all) * 1.04, X = (v) => L + ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * (W - L - R);
  const list = [...periods].reverse(), p = periods.find((q) => q.year === year), wins = periods.filter((q) => q.learned.m > q.spy).length;
  return <div className="st" ref={box}>
    <div className="st-key">{Object.entries(NAMES).map(([k, l]) => <span key={k}><i className={"st-" + k} />{l}</span>)}<span className="st-sum">El modelo superó al SPY en {wins} de {periods.length} fechas.</span></div>
    <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Resultado por fecha de entrada">
      {list.map((q, k) => { const y = k * row, a = Math.min(...Object.keys(NAMES).map((n) => value(q, n))), b = Math.max(...Object.keys(NAMES).map((n) => value(q, n))); return (
        <g key={q.year} className={"st-row s" + (q.year % 6) + (year === q.year ? " on" : "")} role="button" tabIndex={0} aria-pressed={year === q.year} aria-label={`${q.year}: modelo ${x2(q.learned.m)}, SPY ${x2(q.spy)}`} onClick={() => pick(year === q.year ? null : q.year)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(year === q.year ? null : q.year); } }}>
          <path d={`M0,${y + 1.5}C${W * 0.3},${y - 2} ${W * 0.6},${y + 5} ${W},${y + 1}V${y + row}H0Z`} /><text x="12" y={y + row / 2 + 5}>{q.year}</text><line x1={X(a)} x2={X(b)} y1={y + row / 2 + 1} y2={y + row / 2 + 1} className="st-span" />
          {Object.keys(NAMES).map((n) => <circle key={n} cx={X(value(q, n))} cy={y + row / 2 + 1} r={n === "learned" ? 6.5 : 5} className={"st-" + n} />)}
        </g>); })}
      {[0.5, 1, 1.5, 2, 3].filter((v) => v > lo && v < hi).map((v) => <g key={v} className={"st-tick" + (v === 1 || v === 2 ? " main" : "")}><line x1={X(v)} x2={X(v)} y1="0" y2={H - 28} /><text x={X(v)} y={H - 9} textAnchor="middle">{v.toLocaleString("es")}×</text></g>)}
    </svg>
    {p ? <div className="st-dig"><h4>Abril de {p.year}, visto {h} {h === 1 ? "año" : "años"} después</h4><p>Con lo publicado hasta ese día, el modelo eligió 20 de {p.eligible} empresas. Cada dólar terminó en <b>{x2(p.learned.m)}</b>; en el SPY, en <b>{x2(p.spy)}</b>; repartido entre todas las elegibles, en <b>{x2(p.equal)}</b>.{p.learned.early ? ` ${p.learned.early} salieron del índice antes de tiempo.` : ""}</p><div className="st-tick-list">{p.learned.tickers.map((t) => <span key={t}>{t}</span>)}</div></div> : <p className="st-hint">Pulsa una capa para ver qué habría comprado el modelo ese año.</p>}
  </div>;
}
