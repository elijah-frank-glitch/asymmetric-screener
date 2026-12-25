import React from "react";
import { fmtPct } from "../format.js";

// Diagnósticos del backtest: supervivencia, azar, fuera de muestra, factores simples y calibración.
const ok = (x) => typeof x === "number" && Number.isFinite(x);
const P = (x, d = 1) => (ok(x) ? fmtPct(x * 100, d) : "—");
const pc = (x) => (ok(x) ? `${Math.round(x * 100)}%` : "—");
const cls = (x) => (ok(x) ? (x > 0 ? "pos2" : x < 0 ? "neg" : "") : "");

export default function Validation({ B, h, theory = "adn" }) {
  if (!B?.survivorship) return null;
  const S = B.survivorship, sig = theory === "adn" ? B.significance?.[h] : null, oos = theory === "adn" ? B.oos?.[h] : null, sum = B.summary?.[theory]?.[h];
  const adj = sum?.adj || {};
  const base = (B.baselines || []).map((b) => ({ ...b, s: b.summary?.[h] })).filter((b) => b.s && ok(b.s.top20Cagr));
  const lam = S.lambda, dh = S.delistedShare?.[h];
  const actual = oos?.reliability?.filter((r) => ok(r.real2x) && ok(r.pred2x) && r.n > 0) || [];
  const count = actual.reduce((n, r) => n + r.n, 0);
  const average = (key) => count ? actual.reduce((n, r) => n + r.n * r[key], 0) / count : null;
  return (
    <div className="box valid">
      <h4>Controles de la simulación · {h} {h === 1 ? "año" : "años"}</h4>
      <h5>¿Cuánto cambia el resultado si faltan empresas?</h5>
      <div className="small">
        La cobertura de precios de emisores con ventas declaradas a la SEC sirve para aproximar una tasa de bajas de <b>{ok(lam) ? (lam * 100).toFixed(1) + "%" : "—"} anual</b>.
        {" "}El ejercicio supone que a este plazo faltaría el <b>{pc(dh)}</b> del universo. En el caso central, 55% de las bajas serían adquisiciones con prima y 45% acabarían con pérdidas del 85%.
        {" "}Las tres variantes aplican la misma mezcla a cada cartera. El efecto real puede variar por sector y solvencia.
      </div>
      <table className="simple" style={{ marginTop: 6 }}>
        <thead><tr><th>CAGR</th><th>Inicial</th><th>Caso central</th><th>Pesimista</th><th>Optimista</th></tr></thead>
        <tbody>
          {[["Top 5 (Kelly)", "top5Cagr"], ["Top 20", "top20Cagr"], ["Top 50", "top50Cagr"], ["Universo", "universeCagr"]].map(([l, k]) => (
            <tr key={k}><td style={{ fontFamily: "var(--sans)" }}>{l}</td><td>{P(sum?.[k])}</td><td><b>{P(adj.central?.[k])}</b></td><td>{P(adj.pessimist?.[k])}</td><td>{P(adj.optimist?.[k])}</td></tr>
          ))}
          <tr><td style={{ fontFamily: "var(--sans)" }}>S&P 500 (SPY)</td><td colSpan={4}>{P(sum?.spyCagr)}</td></tr>
        </tbody>
      </table>

      {sig && (
        <>
          <h5>¿Dónde quedó el top 20 de ADN frente a carteras aleatorias?</h5>
          <div className="small">
            Por cada fecha se simularon 2.000 carteras de 20 acciones elegidas con reemplazo. El top 20 quedó, en promedio, en el <b>percentil {Math.round(sig.meanPercentile * 100)}</b>.
            {" "}Superó la mediana de esas carteras en el {pc(sig.beatRandomMedian)} de las {sig.cohorts} fechas.
            {" "}Esta comparación describe la posición relativa. La selección entre varias teorías{sig.overlapping ? " y el solapamiento de fechas impiden" : " impide"} tomarla como una prueba independiente de ventaja.
          </div>
        </>
      )}

      {!oos && <div className="small" style={{ marginTop: 12 }}><b>Sin validación temporal de probabilidades para esta combinación.</b> El archivo solo la incluye para ADN a 1, 3 y 5 años.</div>}
      {oos && (
        <>
          <h5>¿Acertó la probabilidad de duplicar? · ADN</h5>
          <div className="small">
            Para cada fecha de prueba ({oos.cohorts.join(", ")}) se calibró con años cuyo plazo ya había terminado.
            {" "}Hay {oos.n.toLocaleString("es")} observaciones de acciones en {oos.cohorts.length} fechas{h > 1 ? " solapadas" : ""}. Solo se usan retornos completos y se omite la mezcla simulada por bajas.
            {" "}Se prueba la calibración temporal de ADN, sin aislar el desarrollo del modelo ni corregir las revisiones contables.
          </div>
          <div className="proof-rates">
            <div className="proof-rate">Alcanzaron 2×
              <div><b>{pc(average("real2x"))}</b> de las observaciones</div>
              <small>Frecuencia media prevista · {pc(average("pred2x"))}</small>
            </div>
            <div className="proof-rate">Mejora de Brier para 2×
              <div><b className={cls(oos.skill2x)}>{P(oos.skill2x, 2)}</b></div>
              <small>Para pérdida · {P(oos.skillLoss, 2)}</small>
            </div>
            <div className="proof-rate">Cobertura del rango previsto
              <div><b>{pc(oos.coverage80)}</b></div>
              <small>Objetivo entre percentiles 10 y 90 · 80%</small>
            </div>
          </div>
          <p className="small">La mejora de Brier compara el error cuadrático de las probabilidades con el de usar la tasa base del universo. Cero indica empate. Un valor negativo indica más error.</p>
          {oos.reliability?.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="simple" style={{ marginTop: 6 }}>
                <thead><tr><th>Percentil del ranking</th><th>n</th><th>≥2× previsto</th><th>≥2× observado</th><th>CAGR mediano previsto</th><th>CAGR mediano observado</th></tr></thead>
                <tbody>
                  {oos.reliability.map((r) => (
                    <tr key={r.lo}><td>{Math.round(r.lo * 1000) / 10}–{Math.round(r.hi * 1000) / 10}</td><td>{r.n.toLocaleString("es")}</td><Gauge rate={r.pred2x} color="var(--base)" /><Gauge rate={r.real2x} color="var(--accent)" /><td>{P(r.predMedianCagr)}</td><td className={cls(r.realMedianCagr)}>{P(r.realMedianCagr)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {base.length > 0 && (
        <>
          <h5>Comparación con estrategias de un solo factor</h5>
          <div className="small">Cada alternativa usa las 20 acciones mejor clasificadas por un solo indicador, con los mismos filtros y pesos iguales.</div>
          <table className="simple" style={{ marginTop: 6 }}>
            <thead><tr><th>Estrategia (top 20)</th><th>CAGR</th><th>Caso central</th></tr></thead>
            <tbody>
              <tr className="tot"><td style={{ fontFamily: "var(--sans)" }}>Modelo ({theory.toUpperCase()})</td><td>{P(sum?.top20Cagr)}</td><td>{P(adj.central?.top20Cagr)}</td></tr>
              {base.sort((a, b) => b.s.top20Cagr - a.s.top20Cagr).map((b) => (
                <tr key={b.id}><td style={{ fontFamily: "var(--sans)" }}>{b.name}</td><td className={b.s.top20Cagr > (sum?.top20Cagr ?? Infinity) ? "neg" : ""}>{P(b.s.top20Cagr)}</td><td>{P(b.s.top20CagrAdj)}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="small" style={{ marginTop: 4 }}>En rojo aparecen las estrategias con mayor retorno inicial que el modelo. La falta de empresas que quebraron puede afectar de forma desigual a estas comparaciones.</div>
        </>
      )}
    </div>
  );
}

function Gauge({ rate, color }) {
  return <td style={{ minWidth: 100 }}>
    {ok(rate) ? <>
      {(rate * 100).toLocaleString("es", { maximumFractionDigits: 1 }) + "%"}
      <div aria-hidden="true" style={{ height: 4, borderRadius: 3, marginTop: 3, background: "var(--line2)" }}>
        <div style={{ height: "100%", width: rate * 100 + "%", background: color, borderRadius: 3 }} />
      </div>
    </> : "—"}
  </td>;
}
