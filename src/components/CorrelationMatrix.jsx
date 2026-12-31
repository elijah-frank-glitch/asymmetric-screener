import { callOf } from "../format.js";
import React, { useEffect, useMemo, useState } from "react";
import { BUCKETS, MAX_MONTHS, MIN_MONTHS, SIMULATIONS, correlationMatrix, latentCorrelation,
  monthLabel, monthlySeries } from "../correlations.js";
import { fmtMoney, fmtX } from "../format.js";
import "../correlations.css";

let returnsRequest;
export function loadReturns() {
  if (!returnsRequest) returnsRequest = fetch("/returns-monthly.json", { cache: "no-cache" })
    .then(response => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    }).then(data => {
      if (data?.version !== 1 || data.months !== MAX_MONTHS || !data.rows || !Number.isInteger(data.end)) {
        throw new Error("Formato de retornos desconocido");
      }
      return data;
    }).catch(error => { returnsRequest = null; throw error; });
  return returnsRequest;
}

const percent = fraction => (fraction * 100).toFixed(1).replace(".", ",") + "%";
const coeff = r => r == null ? "—" : (Math.abs(r) < .005 ? "0,00" : r.toFixed(2).replace(".", ","));
const totalSamples = SIMULATIONS.toLocaleString("es-EC");
const tones = ["var(--neg)", "#f6aa72", "#6daaf8", "var(--accent2)", "var(--accent)", "#93dfad"];

function RiskBars({ risk, shock, horizon, capital }) {
  return <section className="box portfolio-risk">
    <h4>Capital al cabo de {horizon} {horizon === 1 ? "año" : "años"} · {totalSamples} simulaciones</h4>
    <div className="risk-grid">
      <div>
        {risk.counts.map((count, i) => <div className="risk-bin" key={i} title={count + " de " + totalSamples}>
          <span>{BUCKETS[i]}</span>
          <div><i style={{ width: 100 * count / SIMULATIONS + "%", background: tones[i] }} /></div>
          <b>{percent(count / SIMULATIONS)}</b>
        </div>)}
      </div>
      <div className="risk-range">
        <small>Rango central del 95% simulado</small>
        <strong>{fmtX(risk.low)} – {fmtX(risk.high)}</strong>
        <span>{fmtMoney(capital * risk.low)} a {fmtMoney(capital * risk.high)}</span>
        <small>Capital medio en el peor 5%</small>
        <strong>{fmtMoney(capital * risk.worstMean)}</strong>
      </div>
    </div>
    <p>Las barras cuentan resultados por cada dólar inicial. El rango va del percentil 2,5 al 97,5
      y depende de los supuestos del modelo. No mide la confianza estadística ni garantiza que se duplique el capital.</p>
    {shock && <div className="risk-stress">
      <b>¿Y si las acciones caen juntas?</b>
      <div className="stress-chart">
        {[["pLoss", "Pérdida"], ["p2x", "Duplicación o más"]].map(([key, label]) => <div key={key}>
          <small>{label}</small>
          {[risk, shock].map((scenario, i) => <div key={i} className="risk-bin">
            <span>{i ? "Choque" : "Modelo"}</span>
            <div><i style={{ width: 100 * scenario[key] + "%", background: i ? "var(--warn)" : "var(--accent2)" }} /></div>
            <b>{percent(scenario[key])}</b>
          </div>)}
        </div>)}
      </div>
      <p>El choque junta los peores resultados de cada acción en las mismas simulaciones y hace lo mismo con los mejores.
        Conserva los pesos, el efectivo y los resultados de cada empresa. Es una prueba de estrés extrema.</p>
    </div>}
  </section>;
}

function pairLabels(series, i, j, historical) {
  const a = series[i], b = series[j];
  const frequency = [0, 0, 0];
  const threshold = historical ? 0 : 1;
  for (let k = 0; k < a.length; k++) {
    if (!Number.isFinite(a[k]) || !Number.isFinite(b[k])) continue;
    if (a[k] < threshold && b[k] < threshold) frequency[0]++;
    else if (a[k] > threshold && b[k] > threshold) frequency[2]++;
    else frequency[1]++;
  }
  return frequency;
}

function PairCard({ labels, i, j, cell, series, historical, start, picks }) {
  const { n, r, first, last } = cell;
  const parts = r != null ? pairLabels(series, i, j, historical) : [];
  const missing = [i, j].filter(k => !series[k]).map(k => labels[k]);
  const captions = ["Ambas pierden", "Mixto o sin cambio", "Ambas ganan"];
  const colors = ["var(--neg)", "var(--muted)", "var(--accent)"];
  return <div className="cor-pair" aria-live="polite">
    <div className="cor-pair-head"><b>{labels[i]} · {labels[j]}</b><strong>{coeff(r)}</strong></div>
    <small>{historical ? n ? n + " meses comunes · " + monthLabel(start + first) + " – " + monthLabel(start + last)
      : "Sin meses comunes" : totalSamples + " resultados finales"}</small>
    {r == null ? <p>{missing.length ? "Sin serie local para " + missing.join(", ") + "."
      : n < MIN_MONTHS ? "Se requieren al menos " + MIN_MONTHS + " meses comunes para estimar la correlación."
      : "Una serie no varía. Su correlación no está definida."}</p>
      : <>
        <div className="cor-balance">{parts.map((count, k) => <i key={k} style={{ width: 100 * count / n + "%", background: colors[k] }} />)}</div>
        {parts.map((count, k) => <div key={k} className="cor-part">
          <i style={{ background: colors[k] }} /><span>{captions[k]}</span><b>{percent(count / n)}</b>
        </div>)}
      </>}
    {!historical && <p>El modelo supone una correlación de {coeff(latentCorrelation(picks[i], picks[j]))} entre
      los factores que deciden el escenario. La celda mide la relación entre los resultados de las dos acciones.</p>}
  </div>;
}

export default function CorrelationMatrix({ D, picks, results, historicalOnly = !results, matrixRef, horizon, capital, historicalPenalty=false }) {
  const [data, setData] = useState(null);
  const [mode, setMode] = useState(null);
  const [windowSize, setWindowSize] = useState(MAX_MONTHS);
  const [selection, setSelection] = useState([]);
  const n = picks.length;
  useEffect(() => {
    if (n < 2) return;
    let alive = true;
    loadReturns().then(result => { if (alive) setData(result); }).catch(() => { if (alive) setData(false); });
    return () => { alive = false; };
  }, [n >= 2]);
  const observed = useMemo(() => {
    const columns = picks.map(p => data ? monthlySeries(data, D.sym[p.i], D.isin?.[p.i], windowSize) : null);
    return { ...correlationMatrix(columns), columns };
  }, [data, picks, windowSize, D]);
  const bars = results && n > 0 && <RiskBars {...results} capital={capital} horizon={horizon} />;
  if (n < 2) return <>{bars}<div className="box small">Se necesitan al menos dos acciones para calcular correlaciones.</div></>;

  const historical = historicalOnly || (mode == null ? observed.pairs.length > 0 : mode === "history");
  const { matrix, pairs, columns } = historical ? observed : results.simulated;
  const symbols = picks.map(p => D.sym[p.i]);
  const tickers = picks.map(p => callOf(D, p.i));
  const labels = tickers.map((t, i) => tickers.indexOf(t) === tickers.lastIndexOf(t) ? t : symbols[i]);
  const start = data ? data.end - windowSize + 1 : 0;
  const count = n * (n - 1) / 2;
  // En la apertura, destacar el par con mayor correlación positiva disponible.
  const initial = pairs.reduce((best, item) => !best || item.r > best.r ? item : best, null);
  const selected = selection.map(s => symbols.indexOf(s));
  const [i, j] = selected.length === 2 && selected.every(k => k >= 0) ? selected : [initial?.i ?? 0, initial?.j ?? 1];
  const coverage = data === null ? "Cargando series mensuales…" : !data ? "No se pudieron cargar las series mensuales."
    : observed.pairs.length + " de " + count + " pares con histórico suficiente · " + monthLabel(start) + " – " + monthLabel(data.end);
  const title = historical ? "Retornos mensuales en USD" : "Múltiplos finales simulados";

  return <>
    {bars}
    <section className="box cor-panel" ref={matrixRef} tabIndex={-1} aria-label="Correlación entre acciones">
      <div className="cor-head">
        <h4>Correlación entre acciones</h4>
        {!historicalOnly && <div className="modetoggle" role="group" aria-label="Origen de la correlación">
          {["history", "model"].map(key => <button key={key}
            className={historical === (key === "history") ? "on" : ""} aria-pressed={historical === (key === "history")}
            onClick={() => setMode(key)}>{key === "history" ? "Histórica" : "Monte Carlo"}</button>)}
        </div>}
      </div>
      <div className="cor-head">
        <span>{title} · Pearson</span>
        {historical && <div className="modetoggle" role="group" aria-label="Ventana de observación">
          {[36, MAX_MONTHS].map(w => <button key={w} className={w === windowSize ? "on" : ""} aria-pressed={windowSize === w}
            onClick={() => setWindowSize(w)}>{w / 12} años</button>)}
        </div>}
      </div>
      <p>{coverage}</p>
      {historical && (!data || !pairs.length) && <p>
        {data && "El archivo cubre una parte de las bolsas de EE. UU. Las celdas sin datos aparecen con una raya."}
        {!historicalOnly && " Puedes revisar los supuestos en Monte Carlo."}
      </p>}
      <div className="cor-grid">
        <div className="cor-scroll" tabIndex={0} role="region" aria-label="Matriz desplazable">
          <table aria-label={title}>
            <thead><tr><th scope="col">r</th>{labels.map((label, k) => <th key={k} scope="col" title={symbols[k]}>{label}</th>)}</tr></thead>
            <tbody>{matrix.map((row, a) => <tr key={a}><th scope="row" title={symbols[a]}>{labels[a]}</th>
              {row.map(({ r, n: observations }, b) => {
                const active = a === i && b === j || a === j && b === i;
                const text = labels[a] + " / " + labels[b] + " · " + (r == null ? "sin estimación" : coeff(r))
                  + " · " + observations + (historical ? " meses" : " simulaciones");
                const color = r == null ? "transparent" : "color-mix(in srgb, " + (r > 0 ? "#e99844" : "#45b2ff") + " "
                  + (Math.abs(r) * 47 + 5) + "%, var(--panel))";
                return <td key={b}>{a === b ? <span title={text}>{coeff(r)}</span>
                  : <button style={{ background: color }} aria-label={text} title={text} aria-pressed={active}
                    onClick={() => setSelection([symbols[a], symbols[b]])}>{coeff(r)}</button>}</td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>
        <PairCard labels={labels} i={i} j={j} cell={matrix[i][j]} series={columns} historical={historical} start={start} picks={picks} />
      </div>
      <div className="cor-guide"><span>−1 · opuestas</span><i /><span>+1 · juntas</span></div>
      <p>Selecciona una celda para ver el par. Cerca de cero hay poca relación lineal.
        Una raya indica que faltan datos o que una serie es constante.</p>
      <details>
        <summary>Fuente y cálculo</summary>
        <p>Yahoo Finance · serie mensual de cierres ajustados en USD del archivo local de EE. UU.
          Se calcula el cambio porcentual entre meses consecutivos completos. Cada par necesita al menos {MIN_MONTHS} retornos
          coincidentes. La muestra puede variar por par. {historicalPenalty?"El optimizador penaliza correlaciones superiores a 0,25 usando siempre los 60 meses, independientemente de la ventana visible.":"El histórico sirve para comparar y no modifica los pesos."}</p>
        {!historicalOnly && <p>Monte Carlo usa {totalSamples} escenarios conjuntos a {horizon} {horizon === 1 ? "año" : "años"}.
          Los factores compartidos tienen una correlación supuesta de 0,60 en una misma industria,
          0,30 en el mismo sector y 0,15 en el resto. Se incluyen todos los candidatos de la tabla, aun con peso cero.
          El efectivo queda fuera de la matriz porque su rendimiento es fijo.</p>}
        <p><a href="https://www.itl.nist.gov/div898/software/dataplot/refman2/auxillar/correlat.htm" target="_blank" rel="noreferrer">Fórmula de Pearson · NIST</a></p>
      </details>
    </section>
  </>;
}
