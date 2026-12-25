import React from "react";
import { fmtPct, fmtX, cagrClass } from "../format.js";

const pc = (x) => (Number.isFinite(x) ? `${x < 0.01 && x > 0 ? "<1" : Math.round(x * 100)}%` : "—");

// Histograma de la distribución calibrada (50 cuantiles equiprobables) en escala log, con marcas en 1x/2x/5x/10x
export function DistBars({ q, H, height = 64 }) {
  if (!q?.length) return null;
  const lo = Math.log(0.05), hi = Math.log(20);
  const nb = 28;
  const bins = new Array(nb).fill(0);
  for (const m of q) {
    const x = Math.min(hi - 1e-9, Math.max(lo, Math.log(m)));
    bins[Math.floor(((x - lo) / (hi - lo)) * nb)]++;
  }
  const mx = Math.max(...bins) || 1;
  const xOf = (m) => ((Math.log(m) - lo) / (hi - lo)) * 100;
  return (
    <div className="distbars" aria-label={`Distribución histórica del múltiplo a ${H} años`}>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ width: "100%", height }}>
        {bins.map((b, k) => {
          const mid = Math.exp(lo + ((k + 0.5) / nb) * (hi - lo));
          const h = (b / mx) * (height - 14);
          return <rect key={k} x={(k / nb) * 100 + 0.3} width={100 / nb - 0.6} y={height - 12 - h} height={h}
            fill={mid < 1 ? "var(--neg)" : mid < 2 ? "var(--warn)" : "var(--accent)"} opacity="0.85">
            <title>{(k ? fmtX(Math.exp(lo + k / nb * (hi - lo))) : "0×") + " – " + (k < nb - 1 ? fmtX(Math.exp(lo + (k + 1) / nb * (hi - lo))) : "∞") + " · " + pc(b / q.length)}</title>
          </rect>;
        })}
        {[1, 2, 5, 10].map((m) => <line key={m} x1={xOf(m)} x2={xOf(m)} y1="0" y2={height - 12} stroke="var(--muted)" strokeWidth="0.3" strokeDasharray="1 1" vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div className="distaxis">
        {[[0.1, "0.1x"], [0.5, "0.5x"], [1, "1x"], [2, "2x"], [5, "5x"], [10, "10x"]].map(([m, l]) => <span key={l} style={{ left: `${xOf(m)}%` }}>{l}</span>)}
      </div>
    </div>
  );
}

// Caja principal de la ficha: lo que históricamente pasó con las acciones en el mismo percentil del ranking
export default function CalibratedBox({ dist, pct, H, kelly, modelCagr, capital = 10000, title = "Referencia histórica de EE. UU. para este tramo del ranking" }) {
  if (!dist) return null;
  const extrapNote = H < 1 || dist.extrap ? ` Se extrapola al plazo de ${H} años desde el horizonte más próximo. La mediana logarítmica se escala con el tiempo y la dispersión con su raíz cuadrada.` : dist.interpolatedH ? " Plazo interpolado entre horizontes medidos (1, 3, 5 y 10 años)." : "";
  return (
    <div className="box calbox">
      <h4>{title}</h4>
      <div className="small" style={{ marginBottom: 8 }}>
        Percentil <b>{Math.round(pct * 1000) / 10}</b> entre valores con filtros de referencia (100 es el mayor).
        {" "}Estimación basada en el ranking histórico a cinco años de las estrategias anteriores y resultados de EE. UU. a distintos plazos.
        {" "}Incluye supuestos para las empresas que salieron de bolsa.{extrapNote}
        {" "}<b>Las frecuencias del grupo no determinan el resultado de esta compañía.</b>
      </div>
      <div className="cards">
        <div className="card"><small>Retorno anual mediano</small><b className={cagrClass(dist.cagrMed)}>{fmtPct(dist.cagrMed * 100)}</b><em>{fmtX(dist.median)} en {H}a · modelo: {Number.isFinite(modelCagr) ? fmtPct(modelCagr * 100) : "—"}</em></div>
        <div className="card"><small>Pérdida estimada · grupo</small><b className={dist.pLoss > 0.35 ? "neg" : ""}>{pc(dist.pLoss)}</b><em>perder más del 50%: {pc(dist.pHalf)}</em></div>
        <div className="card"><small>Alcanzar al menos 2× · grupo</small><b>{pc(dist.p2x)}</b><em>≥5× {pc(dist.p5x)} · ≥10× {pc(dist.p10x)}</em></div>
        <div className="card"><small>Kelly del grupo</small><b>{Number.isFinite(kelly) ? `${Math.round(kelly * 100)}%` : "—"}</b><em>vs. efectivo al 3% anual</em></div>
      </div>
      <DistBars q={dist.q} H={H} />
      <div className="small" style={{ marginTop: 6 }}>
        Percentiles 10–90 del múltiplo <b>{fmtX(dist.p10)} – {fmtX(dist.p90)}</b> (${Math.round(capital * dist.p10).toLocaleString("es")} a ${Math.round(capital * dist.p90).toLocaleString("es")} por cada ${capital.toLocaleString("es")}).
        Media de los cuantiles {fmtX(dist.mean)} ({fmtPct(dist.cagrMean * 100)} anual). El rango refleja dispersión de resultados, sin indicar la precisión del pronóstico.
        {dist.bin ? <> Tramo de referencia más próximo {Math.round(dist.bin.lo * 1000) / 10}–{Math.round(dist.bin.hi * 1000) / 10} con {dist.bin.n.toLocaleString("es")} observaciones, incluidas fechas solapadas.</> : null}
        {" "}La extrapolación a mercados fuera de EE. UU. carece de validación local.
      </div>
    </div>
  );
}
