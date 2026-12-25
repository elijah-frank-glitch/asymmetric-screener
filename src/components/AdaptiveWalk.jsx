import React, { useEffect, useState } from "react";
import { adaptiveSummary } from "../evidence.js";
import "../evidence.css";

const ok = Number.isFinite;
const fmt = (x, n = 2) => ok(x) ? x.toLocaleString("es", { minimumFractionDigits: n, maximumFractionDigits: n }) : "—";
const pct = (x, n = 2) => ok(x) ? fmt(100 * x, n) + "%" : "—";
const mult = (x) => ok(x) ? fmt(x) + "×" : "—";
const gross = (x) => ok(x) ? x + 1 : null;
const term = (h) => h === 1 ? "1 año" : h + " años";

export default function AdaptiveWalk() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    fetch("/adaptive-backtest.json", { cache: "no-cache" }).then((r) => r.json()).then((d) => {
      if (!d?.byHorizon) throw new Error("Sin resultados por plazo");
      if (mounted) setData(d);
    }).catch(() => mounted && setFailed(true));
    return () => { mounted = false; };
  }, []);
  if (failed) return <div className="warnbox">No se pudo cargar la prueba adaptativa. El archivo de estrategias se consulta por separado.</div>;
  if (!data) return <div className="box">Cargando las selecciones históricas…</div>;
  return <AdaptiveWalkView data={data} />;
}

export function AdaptiveWalkView({ data }) {
  const [h, setH] = useState(5);
  const [date, setDate] = useState(null);
  const rows = data.byHorizon[h] || [];
  const row = rows.find((r) => r.date === date) || rows.at(-1);
  const a = adaptiveSummary(rows, h);
  return (
    <>
      <p className="lead">Cada 30 de abril se reconstruye el ranking con la información del panel. El aprendizaje utiliza solo periodos que terminaron <b>antes</b> de esa fecha.
        {" "}Se invierte el 5% en cada una de las primeras 20 acciones y se mide el valor al final del plazo, con dividendos reinvertidos y sin costes ni impuestos.</p>
      <div className="warnbox">
        <b>Prueba exploratoria del ranking.</b> La muestra favorece a las empresas que siguieron cotizando.
        {" "}Los <a href="https://www.sec.gov/search-filings/edgar-application-programming-interfaces" target="_blank" rel="noreferrer">datos de la SEC</a> pueden incluir revisiones posteriores.
        {" "}Sin industrias fiables, margen operativo ni consenso histórico, el panel solo aproxima el modelo global. Esta prueba no evalúa los pesos Kelly.
      </div>
      <section className="box proof">
        <div className="proof-head">
          <h3>¿Se duplicó el capital a {term(h)}?</h3>
          <div className="chips">{Object.keys(data.byHorizon).map((key) =>
            <button key={key} className={+key === h ? "chip on" : "chip"} aria-pressed={+key === h}
              onClick={() => { setDate(null); setH(+key); }}>{term(+key)}</button>
          )}</div>
        </div>
        {!a ? <p>El historial aún no permite separar un periodo completo de aprendizaje de otro posterior de prueba a este plazo.</p> : <>
          <div className="proof-rates">
            <div className="proof-rate">Carteras que alcanzaron 2×
              <div><b>{a.events} de {a.count}</b></div>
              <i aria-hidden="true"><i style={{width: 100 * a.events / a.count + "%"}} /></i>
              <small>Superaron a SPY en {a.wins} de {a.count} fechas</small>
            </div>
            <div className="proof-rate">Selecciones que alcanzaron 2×
              <div><b>{a.doubles} de {a.observed}</b></div>
              <i aria-hidden="true"><i style={{width: 100 * a.doubles / a.observed + "%"}} /></i>
              <small>{a.names} emisores distintos · {a.total - a.observed} resultados ausentes</small>
            </div>
            <div className="proof-rate">Selecciones que perdieron dinero
              <div><b>{a.losses} de {a.observed}</b></div>
              <i aria-hidden="true"><i style={{width: 100 * a.losses / a.observed + "%", background:"var(--neg)"}} /></i>
              <small>Una empresa puede repetirse entre fechas</small>
            </div>
          </div>
          <IntervalInfo a={a} h={h} />
          {a.count < rows.length && <p>{rows.length - a.count} fechas sin cartera completa se omiten de la comparación. Se conservan los resultados de las selecciones individuales disponibles.</p>}
        </>}
      </section>
      {a && <>
        <div className="box proof">
          <h4>¿Qué aportó el aprendizaje histórico?</h4>
          <div className="proof-rates">
            <div className="proof-rate">Adaptativo <div><b>{pct(a.annual)}</b></div></div>
            <div className="proof-rate">Sin aprendizaje histórico <div><b>{pct(a.neutral)}</b></div></div>
            <div className="proof-rate">S&amp;P 500 · SPY <div><b>{pct(a.benchmark)}</b></div></div>
          </div>
          <p>El control parte de 20% por modelo y mantiene los ajustes de cada empresa y escenario.
            {" "}<b>Las dos versiones escogieron las mismas 20 acciones en {a.unchanged} de {a.count} entradas.</b>
            {a.unchanged === a.count && " El aprendizaje histórico no mejoró el retorno de esta canasta."}</p>
          {ok(a.withoutBest) && <p><b>Dependencia de los grandes ganadores.</b> Si se retira la acción de mayor retorno de cada fecha y se reparte su peso entre las otras 19, la tasa anual pasa de {pct(a.annual)} a <b>{pct(a.withoutBest)}</b>. Es una prueba de sensibilidad posterior al resultado.</p>}
          <p className="small">Media geométrica anualizada de las ventanas completas y comparables. Las ventanas superpuestas comparten parte de los rendimientos.</p>
        </div>
        <section className="box proof">
          <h4>Múltiplo final por fecha de entrada · {term(h)}</h4>
          <div className="legend">{series.map(([k, label, color]) => <span key={k}><i style={{ background: color, width: 10, height: 8, borderRadius: 2 }} />{label}</span>)}</div>
          <p className="small">Selecciona un año para revisar las 20 empresas. La marca vertical señala 2×.</p>
          <EntryChart rows={rows} selected={row.date} onSelect={setDate} />
          <h4 style={{marginTop: 18}}>Selección del 30 de abril de {row.date.slice(0, 4)} · {row.eligible} candidatas aptas</h4>
          <p className="small">Años de entrada usados en el aprendizaje · {row.trainingDates.map((d) => d.slice(0, 4)).join(", ")}.
            {" "}{row.overlap} de las 20 posiciones coinciden con el control. La puntuación ordena las candidatas y no representa una probabilidad.</p>
          <div style={{ overflowX: "auto" }}>
            <table className="simple">
              <thead><tr><th>Acción</th><th>Score / 100</th><th>Proyección media</th><th>Múltiplo observado</th><th>Retorno total</th></tr></thead>
              <tbody>{row.picks.map((p, j) => <tr key={p.cik + "/" + j}>
                <td>{j + 1}. {p.ticker}</td><td>{fmt(p.score * 100, 1)}</td><td>{mult(p.forecast)}</td>
                <td className={ok(p.ret) ? p.ret >= 1 ? "pos2" : p.ret < 0 ? "neg" : "" : ""}>{mult(gross(p.ret))}</td>
                <td><span>{pct(p.ret, 1)}</span>
                  {ok(p.ret) && <div className="entry-impact" aria-hidden="true"><i style={{
                    width: 50 * Math.abs(p.ret) / Math.max(1, ...row.picks.map((v) => Math.abs(v.ret || 0))) + "%",
                    background: p.ret < 0 ? "var(--neg)" : "var(--accent)",
                    [p.ret < 0 ? "right" : "left"]: "50%",
                  }} /></div>}
                </td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
      <p className="small">Panel del {data.panelBuiltAt?.slice(0, 10)} · versión {data.modelHash?.slice(0, 10)} · <a href="/adaptive-backtest.json" download>Descargar resultados por fecha</a></p>
    </>
  );
}

function IntervalInfo({ a, h }) {
  const max = Math.max(0, ...a.groups.map((g) => g.n));
  if (max < 2) return <p><b>No hay suficientes periodos sin solapamiento para un intervalo de confianza útil al 95%.</b>
    {" "}Las {a.count} entradas comparten años de mercado. Contar cada selección como una prueba independiente exageraría la precisión.</p>;
  const group = a.groups[0];
  return (
    <div>
      <p>Desde {group.years[0]}, con compras cada {term(h)}, {group.hits} de {group.n} carteras alcanzaron 2×.
        {" "}El intervalo del 95% para la frecuencia histórica sería de <b>{pct(group.ci[0], 1)} a {pct(group.ci[1], 1)}</b> si los periodos fueran independientes y la tasa estable.
        {" "}Los datos no aseguran esos supuestos. El 95% no es la probabilidad de duplicar el capital.</p>
      <details className="small">
        <summary>Ver intervalos condicionales por año de entrada</summary>
        <p>Cada fila es un calendario alternativo. Se aplica el <a href="https://www.itl.nist.gov/div898/software/dataplot/refman1/auxillar/propconf.htm" target="_blank" rel="noreferrer">método binomial de Clopper–Pearson</a>, sin corregir los sesgos del panel ni la selección del modelo.</p>
        {a.groups.map((g) => <p key={g.offset}>{g.years.join(" · ")} — {g.hits}/{g.n} carteras · {pct(g.ci[0], 1)} a {pct(g.ci[1], 1)}</p>)}
      </details>
    </div>
  );
}

const series = [["forecast", "Media proyectada", "var(--warn)"], ["top20", "Observado", "var(--accent)"], ["spy", "SPY", "var(--base)"]];
const value = (row, k) => k === "forecast" ? row[k] : gross(row[k]);

function EntryChart({ rows, selected, onSelect }) {
  const limit = Math.max(2.2, ...rows.flatMap((r) => series.map(([k]) => value(r, k) || 0)));
  return <div className="entry-chart">
    {rows.map((r) => <button key={r.date} aria-pressed={r.date === selected} onClick={() => onSelect(r.date)}>
      <b>{r.date.slice(0, 4)}</b>
      <span>{series.map(([key, label, color]) => {
        const x = value(r, key);
        return <span key={key} className="entry-series">
          <span><i aria-hidden="true" style={{ width: 100 * (x || 0) / limit + "%", background: color }} />
            <i className="entry-threshold" aria-hidden="true" style={{ left: 200 / limit + "%" }} />
          </span>
          <span aria-label={label + " " + mult(x)}>{mult(x)}</span>
        </span>;
      })}</span>
    </button>)}
  </div>;
}
