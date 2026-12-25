import React, { useState } from "react";
import { cohortEvidence } from "../evidence.js";
import "../evidence.css";

const pct = (p) => (100 * p).toLocaleString("es", { maximumFractionDigits: 1 }) + "%";

function HitRate({ title, n, hits, note }) {
  if (!n) return null;
  return (
    <div className="proof-rate">
      {title}
      <div><b>{hits} de {n}</b> <span>{pct(hits / n)}</span></div>
      <i aria-hidden="true"><i style={{ width: pctRaw(hits / n) }} /></i>
      <small>{note}</small>
    </div>
  );
}

const pctRaw = (p) => (100 * p) + "%";

export default function CohortEvidence({ rows, h }) {
  const [key, setKey] = useState("top20");
  const [target, setTarget] = useState(2);
  const e = cohortEvidence(rows, h, key, target);
  const label = key === "top20" ? "Top 20 · igual peso" : "Top 5 · Kelly";
  const years = h === 1 ? "1 año" : h + " años";
  return (
    <section className="box proof" aria-label="Multiplicación histórica del capital">
      <div className="proof-head">
        <h3>¿Cuántas veces se alcanzó {target}× en {years}?</h3>
        <div className="chips">
          <select aria-label="Cartera histórica" value={key} onChange={(ev) => setKey(ev.target.value)}>
            <option value="top20">Top 20 · igual peso</option>
            <option value="top5">Top 5 · Kelly</option>
          </select>
          {[2, 5, 10].map((t) => <button key={t} aria-pressed={t === target} className={"chip" + (t === target ? " on" : "")} onClick={() => setTarget(t)}>{t}×</button>)}
        </div>
      </div>
      {e ? <>
        <div className="proof-rates">
          <HitRate title={label} hits={e.hits} n={e.n} note="Carteras con el plazo completo" />
          <HitRate title="Índice de referencia · SPY" hits={e.spyHits} n={e.n} note="Mismas fechas de entrada y salida" />
          <HitRate title="Acciones individuales del top 5" hits={e.positionHits} n={e.positions} note={e.tickers + " símbolos distintos, con repeticiones"} />
        </div>
        <p className="small">Se mide el valor al cierre del plazo con dividendos reinvertidos, antes de costes e impuestos. Solo entran fechas completas con precio de SPY y de las 20 selecciones.
          {e.excluded > 0 && <> Se excluyeron {e.excluded} fechas por cobertura.</>}
        </p>
        <h4>{h > 1 ? "Sensibilidad al año de entrada" : "Entradas anuales"} · {label}</h4>
        <p>{h > 1 ? <>Las entradas anuales comparten años de mercado. Cada fila separa las compras por {years} para evitar el solapamiento dentro de la fila. Las filas son alternativas y no se suman.</> :
          <>Cada compra anual se evalúa al finalizar su propio año.</>}
        </p>
        <div className="proof-key"><span>Entradas</span><span>Éxitos</span><span>Frecuencia e IC 95% condicional</span><span>SPY</span></div>
        {e.groups.map((g) => (
          <div className="proof-row" key={g.offset}>
            <span>{g.years.length > 5 ? g.years[0] + "–" + g.years.at(-1) : g.years.join(" · ")}</span>
            <b>{g.hits}/{g.n}</b>
            <div>
              <span className="proof-axis" aria-hidden="true">
                <span style={{ left: pctRaw(g.ci[0]), width: pctRaw(g.ci[1] - g.ci[0]) }} />
                <i style={{ left: pctRaw(g.hits / g.n) }} />
              </span>
              <span><b>{pct(g.hits / g.n)}</b> · {pct(g.ci[0])}–{pct(g.ci[1])}</span>
            </div>
            <span>{g.spyHits}/{g.n}</span>
          </div>
        ))}
        <p className="small">El punto muestra la tasa histórica de carteras que alcanzaron al menos {target}×. La banda es un <a href="https://www.itl.nist.gov/div898/software/dataplot/refman1/auxillar/propconf.htm" rel="noreferrer" target="_blank">intervalo binomial de Clopper–Pearson</a> al 95% por fila.
          {" "}Supone periodos independientes y una probabilidad estable, condiciones que el mercado podría incumplir. Es ilustrativo y no corrige la selección de teorías, la supervivencia ni las revisiones contables.
          {" "}<b>El 95% describe el método de estimación. No garantiza que una acción o la cartera alcance {target}×.</b></p>
      </> : <p>Sin fechas completas y comparables para este horizonte.</p>}
    </section>
  );
}
