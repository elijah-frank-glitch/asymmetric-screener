import { SpreadGuide } from "../guide/Guide.jsx";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { WEIGHTING, portfolioDistribution } from "../model.js";
import { strategies as PRESETS } from "../adaptive.js";
import { fmtMoney as fmtUsd, fmtPct, fmtX, cagrClass, callOf } from "../format.js";
import PathChart from "./PathChart.jsx";
import PrintReport from "./PrintReport.jsx";
import { avColor } from "./Screener.jsx";
import { calOutcomes, RF_ANNUAL } from "../calcore.js";
import { commonShock, simulatedRisk, simulationMatrix } from "../correlations.js";
import CorrelationMatrix from "./CorrelationMatrix.jsx";
import { useFile } from "../ml/research.js";
import Vista, { Panel, Readouts } from "../vista/Vista.jsx";
import { readView, saveView } from "../vista/prefs.js";
import Lens from "../sections/Lens.jsx";
import Positions, { bookReadouts } from "../sections/Positions.jsx";

const PAL = ["var(--s-green)", "var(--s-cyan)", "var(--s-blue)", "var(--s-violet)", "var(--s-pink)", "var(--s-amber)", "var(--s-orange)", "var(--s-lime)", "var(--s-sky)", "var(--s-magenta)"];
// Lo que pasó de verdad con carteras del modelo adaptativo (docs/PRUEBA-HISTORICA.md). Solo existe a 1, 3 y 5 años.
function useDoubleRecord(active, H) {
  const { data } = useFile(active ? "/pit-study.json" : null, "1"), r = data?.byHorizon?.[H];
  return r ? { doubles: r.summary.learned.doubles, n: r.periods.length, from: r.periods[0].year, to: r.periods.at(-1).year } : null;
}
const chance = (p, test) => Math.round(100 * p.outcomes.reduce((s, [prob, x]) => s + (test(x) ? prob : 0), 0)) + "%";

// Dos carteras en la misma pestaña: la que arma el modelo y la que tienes tú
export default function PortfolioPage(props) {
  const { state, D, meta, R, rankPos, portfolio, setSel } = props, [mine, setMine] = useState(() => readView("portfolio.mine", false)), n = state.investor.positions.length;
  const pick = (v) => { setMine(v); saveView("portfolio.mine", v); };
  const choice = <div className="chips" role="group" aria-label="Qué cartera ver">{[[false, "Cartera del modelo"], [true, `Mis posiciones${n ? ` (${n})` : ""}`]].map(([v, l]) => <button key={l} className={"chip" + (mine === v ? " on" : "")} aria-pressed={mine === v} onClick={() => pick(v)}>{l}</button>)}</div>;
  if (!mine) return <Portfolio {...props} choice={choice} />;
  return <div className="page has-vista"><Vista id="portfolio" title="Armar cartera" lead={<><b>Lo que tienes tú,</b> con sus riesgos a la vista. Se guarda solo en este navegador.</>} tools={choice} deck={state.book && <Readouts items={bookReadouts(state)} />} />
    {R && <Positions D={D} R={R} meta={meta} state={state} rankPos={rankPos} portfolio={portfolio} setSel={setSel} />}</div>;
}

function Portfolio({ D, meta, R, portfolio, settings, update, setSel, rankPos, cal , choice }) {
  const [report, setReport] = useState(null); // null | "print" (abre e imprime) | "preview" (solo vista previa)
  const closeReport = useCallback(() => setReport(null), []);
  const H = settings.horizon;
  const isAdaptive = settings.preset === "adaptive";
  const matrixRef = useRef(null);
  const record = useDoubleRecord(isAdaptive, H);
  const results = useMemo(() => {
    if (!portfolio?.picks.length) return null;
    const simulated = simulationMatrix(portfolio.picks);
    const cashValue = portfolio.cash * Math.pow(1 + RF_ANNUAL, H);
    return {
      simulated,
      risk: simulatedRisk(simulated.columns, portfolio.w, cashValue),
      shock: commonShock(simulated.columns, portfolio.w, cashValue)
    };
  }, [portfolio, H]);
  // La mediana de una suma no equivale a la suma de medianas. Para comparar
  // distribuciones, volver a simular la cartera completa con los mismos pesos.
  const calPort = useMemo(() => {
    if (isAdaptive || !portfolio?.picks.length || !portfolio.picks.every(p => p.cal)) return null;
    const simulated = portfolio.mode === "cal" ? portfolio.dist : portfolioDistribution(
      portfolio.picks.map(p => ({ ...p, outcomes: calOutcomes(p.cal) })), portfolio.w,
      6000, undefined, Math.pow(1 + RF_ANNUAL, H));
    return Math.pow(simulated.median, 1 / H) - 1;
  }, [portfolio, H, isAdaptive]);
  if (!R) return <div className="loading">Calculando…</div>;
  if (!portfolio?.picks.length) return <div className="page has-vista"><Vista id="portfolio" title="Armar cartera" tools={choice} lead={<b>Sin acciones elegibles.</b>} />
    <p className="lead">Los filtros y exclusiones actuales no dejan empresas con una proyección válida.</p>
    {settings.excluded.length > 0 && <button className="btn" onClick={() => update({ excluded: [] })}>Restablecer exclusiones</button>}
  </div>;
  const { picks, w, dist, path, pathBull, pathBase, pathBear, mode } = portfolio;
  const isCal = mode === "cal";
  const cash = portfolio.cash || 0;
  const cap = settings.capital;
  const E = isCal ? dist.mean : path[path.length - 1] || 1;
  const cagr = Math.pow(E, 1 / H) - 1;
  const medCagr = Math.pow(Math.max(dist.median, 1e-6), 1 / H) - 1;
  const geoCagr = Math.exp(dist.meanLog / H) - 1;
  // retorno calibrado por empresa (mediana histórica de su percentil) y del portafolio (con los mismos pesos)
  const hasCal = calPort != null;
  const calC = hasCal ? picks.map((p) => p.cal.cagrMed) : null;
  const modelE = picks.reduce((s, p, j) => s + w[j] * p.E, 0) + cash * Math.pow(1.03, H);
  const modelCagr = Math.pow(modelE, 1 / H) - 1;

  return (
    <div className="page portfolio-page has-vista">
      <Vista id="portfolio" title="Armar cartera" lead={<><b>{picks.length} {picks.length === 1 ? "empresa" : "empresas"} a {H} {H === 1 ? "año" : "años"},</b> elegidas por el modelo con tus filtros. Es un ejercicio cuantitativo, no una recomendación.</>}
        short={<><span>Mediana <b>{fmtX(dist.median)}</b></span><span>Pierde <b>{(dist.pLoss * 100).toFixed(1).replace(".", ",")} %</b></span></>}
        tools={<>{choice}
          {picks.length >= 2 && <button className="btn" onClick={() => matrixRef.current?.focus()}>Ver correlaciones ↓</button>}
          <button className="btn primary" onClick={() => setReport("print")} disabled={!picks.length} title="Genera un reporte para imprimir; en el diálogo elige “Guardar como PDF”">⬇ Descargar reporte PDF</button>
          <button className="btn" onClick={() => setReport("preview")} disabled={!picks.length} title="Ver el reporte en pantalla sin abrir el diálogo de impresión">Vista previa</button>
        </>}
        deck={<div className="kpis">
            <div className="card"><small>Mediana simulada</small><b className={cagrClass(medCagr)}>{fmtUsd(cap * dist.median)}</b><em>{fmtX(dist.median)} · {fmtPct(medCagr * 100)} anual</em></div>
            <div className="card"><small>Valor esperado (media) en {H}a</small><b className={cagrClass(cagr)}>{fmtUsd(cap * E)}</b><em>{fmtX(E)} · {fmtPct(cagr * 100)} anual · geométrico {fmtPct(geoCagr * 100)}</em></div>
            <div className="card"><small>Rango 10%–90%</small><b style={{ fontSize: 15 }}>{fmtX(dist.p10)} – {fmtX(dist.p90)}</b><em>{fmtUsd(cap * dist.p10)} a {fmtUsd(cap * dist.p90)}</em></div>
            <div className="card"><small>Simulaciones con pérdida</small><b className={dist.pLoss > 0.25 ? "neg" : ""}>{(dist.pLoss * 100).toFixed(1)}%</b><em>{isCal ? <>≥2× {(dist.p2x * 100).toFixed(1)}% · ≥5× {(dist.p5x * 100).toFixed(1)}%</> : record ? <>Duplicaron en la prueba histórica: {record.doubles} de {record.n} carteras</> : "Sin prueba histórica de cuántas carteras se duplican"}</em></div>
          </div>} />
      <SpreadGuide />
      {report && (
        <PrintReport D={D} meta={meta} portfolio={portfolio} settings={settings} calC={calC} calPort={calPort} results={results} record={record}
          autoPrint={report === "print"} onClose={closeReport} />
      )}
      <p className="lead">
        <b>{PRESETS[settings.preset]?.name || (isAdaptive ? "Modelo adaptativo" : settings.preset)}</b>
        {" · "}Selección por {settings.rankBy === "score" ? (isAdaptive ? "puntuación adaptativa" : "puntuación") : settings.rankBy === "kelly" ? "asimetría" : settings.rankBy === "elog" ? "crecimiento geométrico" : "retorno esperado"}.
        {" "}La simulación mantiene las posiciones hasta el final del plazo. Los pesos se calculan con <b>{WEIGHTING[settings.weighting]?.label || settings.weighting}</b>.
      </p>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBlock: "4px 10px" }}>
        <span className="small">Distribución</span>
        <div className="modetoggle" role="group" aria-label="Distribución usada">
          <button className={isCal ? "on" : ""} disabled={!cal || !hasCal} onClick={() => update({ distMode: "cal" })} title={hasCal ? "" : "Sin calibración compatible para esta selección"}>Calibración de EE. UU.</button>
          <button className={!isCal ? "on" : ""} onClick={() => update({ distMode: "model" })}>Escenarios del modelo</button>
        </div>
      </div>
      <p className="portfolio-notice">{isCal ? "Distribución estimada según el puesto histórico del modelo en EE. UU. Puede no representar otras bolsas ni empresas que dejaron de cotizar."
        : isAdaptive ? "El modelo adaptativo aún no tiene calibración propia. Las frecuencias de los escenarios dependen de sus supuestos."
        : "Las probabilidades de estos escenarios son supuestos del modelo."}
        {isCal && picks.some(p => p.cal?.interpolatedH) && " El horizonte seleccionado requiere interpolar o extrapolar la distribución."}</p>

      <div className="pgrid">
        <div>
          <div className="box pf-set">
            <h4>Configuración</h4>
            <div className="field">
              <label htmlFor="port-cap">Capital inicial (USD)</label>
              <input id="port-cap" type="number" min="0" step="1000" value={cap} onChange={(e) => update({ capital: Math.max(0, Number(e.target.value) || 0) })} style={{ width: "100%" }} />
            </div>
            <div className="field">
              <label htmlFor="port-size">Número de empresas <b>{settings.nPicks}</b></label>
              <input id="port-size" type="range" min="1" max="30" value={settings.nPicks} onChange={(e) => update({ nPicks: Number(e.target.value) })} />
            </div>
            <div className="field two">
              <label htmlFor="port-method">Método de ponderación</label>
              <select id="port-method" value={settings.weighting} onChange={(e) => update({ weighting: e.target.value })} style={{ width: "100%" }}>
                {Object.entries(WEIGHTING).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <div className="hint">{WEIGHTING[settings.weighting]?.desc}</div>
            </div>
            <div className="field">
              <label htmlFor="port-max-weight">Peso máximo por posición <b>{Math.round(settings.maxW * 100)}%</b></label>
              <input id="port-max-weight" type="range" min="0.1" max="1" step="0.05" value={settings.maxW} onChange={(e) => update({ maxW: Number(e.target.value) })} />
            </div>
            <div className="field">
              <label htmlFor="port-industry">Máximo por industria <b>{settings.maxPerIndustry || "sin límite"}</b></label>
              <input id="port-industry" type="range" min="0" max="5" step="1" value={settings.maxPerIndustry} onChange={(e) => update({ maxPerIndustry: Number(e.target.value) })} />
              <div className="hint">Limita la concentración del ranking. Cinco mineras de oro pueden depender del mismo precio. Revisa cómo se mueven juntas en la matriz.</div>
            </div>
            {settings.excluded.length > 0 && (
              <div className="field wide">
                <label>Excluidas manualmente</label>
                <div>{settings.excluded.map((s) => <span key={s} className="tag">{s} <a href="#" onClick={(e) => { e.preventDefault(); update((st) => ({ excluded: st.excluded.filter((x) => x !== s) })); }}>✕</a></span>)}</div>
              </div>
            )}
          </div>
          <div className="warnbox">
            <b>Léelo antes de invertir.</b> Esto es un modelo cuantitativo con datos públicos, no una recomendación personalizada de inversión.
            Al elegir las proyecciones más altas de miles de estimaciones, también se seleccionan posibles errores al alza. Conviene revisar cada tesis.
          </div>
        </div>

        <div>

          {isAdaptive && results?.shock && <div className="warnbox">
            <b>Estas simulaciones no sirven para saber si la cartera se duplicará.</b> {record && <>De {record.n} carteras de 20 acciones compradas entre {record.from} y {record.to} y mantenidas {H} {H === 1 ? "año" : "años"}, {record.doubles === 0 ? "ninguna se duplicó" : record.doubles === 1 ? "se duplicó una" : `se duplicaron ${record.doubles}`}. Son grandes empresas de EE. UU., pocas pruebas y con años compartidos. </>}Con estos mismos resultados por acción, si las peores caídas coincidieran, la frecuencia de pérdida cambiaría de {(dist.pLoss*100).toFixed(1)}% a {(results.shock.pLoss*100).toFixed(1)}%. Revisa la cobertura de la matriz antes de interpretar la diversificación.
          </div>}
          {cash > 0.005 && (
            <div className="box small" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <b style={{ fontSize: 16, fontFamily: "var(--mono)" }}>{Math.round(cash * 100)}% en efectivo</b>
              <span style={{ flex: 1, minWidth: 220 }}>{picks.length * settings.maxW < 1
                ? "El número de acciones y el tope por posición impiden invertir el 100%."
                : settings.weighting === "halfkelly" ? "Medio Kelly reduce cada peso a la mitad antes de aplicar el tope."
                : "El método de ponderación y los topes dejan una reserva."} El modelo supone un rendimiento del 3% anual para el efectivo.</span>
            </div>
          )}
          {!isCal && calPort != null && (
            <div className="box" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ minWidth: 160 }}>
                <div className="small">Retorno calibrado con la prueba histórica de EE.UU.</div>
                <b className={cagrClass(calPort)} style={{ fontSize: 20, fontFamily: "var(--mono)" }}>{fmtPct(calPort * 100)}</b>
                <span className="small"> anual · modelo: {fmtPct(cagr * 100)}</span>
              </div>
              <div className="small" style={{ flex: 1, minWidth: 220 }}>
                Mediana anualizada de otra simulación con los mismos pesos y distribuciones históricas por posición en el ranking de EE. UU.
                {" "}El sesgo de supervivencia y las diferencias entre mercados limitan la comparación.
              </div>
            </div>
          )}

          <div className="box">
            <h4>Asignación</h4>
            <div className="wbar">
              {picks.map((p, j) => w[j] > 0.001 && (
                <div key={p.i} style={{ width: `${w[j] * 100}%`, background: PAL[j % PAL.length] }} title={`${callOf(D, p.i)} ${Math.round(w[j] * 100)}%`}>{w[j] > 0.09 ? `${callOf(D, p.i)} ${Math.round(w[j] * 100)}%` : ""}</div>
              ))}
              {cash > 0.001 && <div style={{ width: cash * 100 + "%", background: "#94a3b8" }} title="Efectivo">{cash > 0.1 ? "Efectivo " + Math.round(100 * cash) + "%" : ""}</div>}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="simple">
                <thead><tr><th>Empresa</th><th>Peso</th><th>Monto</th>{calC && <th title="Mediana anualizada de la distribución calibrada">Ret. calibrado</th>}<th title="Frecuencia de pérdida según la distribución seleccionada">P(pérdida)</th>{isCal && <th title="Frecuencia de duplicación según la distribución seleccionada">P(≥2×)</th>}<th title="Proyección del modelo, sin calibrar">Ret. modelo</th>{!isCal && <><th>Múltiplo esp.</th><th>Alc. / Base / Baj.</th><th>P(ruina)</th></>}<th>Valor final esp.</th></tr></thead>
                <tbody>
                  {picks.map((p, j) => (
                    <tr key={p.i} style={{ cursor: "pointer" }} onClick={() => setSel(p.i)}>
                      <td style={{ fontFamily: "var(--sans)" }}>
                        <div className="co">
                          <div className="av" style={{ background: avColor(D.ticker[p.i]) }}>{callOf(D, p.i).slice(0, 2).toUpperCase()}</div>
                          <div className="nm"><b>{D.ticker[p.i]} <span className="small">#{rankPos[p.i] + 1}</span></b><span>{D.name[p.i]} · {meta.countries[D.country[p.i]]}</span></div>
                        </div>
                      </td>
                      <td style={{ color: PAL[j % PAL.length], fontWeight: 600 }}>{(w[j] * 100).toFixed(1)}%</td>
                      <td>{fmtUsd(cap * w[j])}</td>
                      {calC && <td className={cagrClass(calC[j])}>{fmtPct(calC[j] * 100)}</td>}
                      <td>{chance(p, x => x < 1)}</td>
                      {isCal && <td>{chance(p, x => x >= 2)}</td>}
                      <td className={cagrClass(p.cagr)}>{fmtPct(p.cagr * 100)}</td>
                      {!isCal && <><td>{fmtX(p.E)}</td>
                      <td><span className="scen" style={{ justifyContent: "flex-end" }}><span className="b">{fmtX(p.bull, 1)}</span><span className="m">{fmtX(p.base, 1)}</span><span className="r">{fmtX(p.bear, 1)}</span></span></td>
                      <td>{Math.round(p.probs.ruin * 100)}%</td></>}
                      <td>{fmtUsd(cap * w[j] * (isCal && p.cal ? p.cal.mean : p.E))}</td>
                    </tr>
                  ))}
                  {cash > 1e-6 && <tr><td style={{ fontFamily: "var(--sans)" }}>Efectivo (3% anual)</td><td>{(cash * 100).toFixed(1)}%</td><td>{fmtUsd(cap * cash)}</td>{calC && <td>{fmtPct(3)}</td>}<td>0%</td>{isCal && <td>0%</td>}<td>{fmtPct(3)}</td>{!isCal && <><td>{fmtX(Math.pow(1.03, H))}</td><td></td><td>0%</td></>}<td>{fmtUsd(cap * cash * Math.pow(1.03, H))}</td></tr>}
                  <tr className="tot"><td style={{ fontFamily: "var(--sans)" }}>Cartera</td><td>100%</td><td>{fmtUsd(cap)}</td>{calC && <td className={cagrClass(calPort)}>{fmtPct(calPort * 100)}</td>}<td>{Math.round(dist.pLoss * 100)}%</td>{isCal && <td>{Math.round(dist.p2x * 100)}%</td>}<td className={cagrClass(modelCagr)}>{fmtPct(modelCagr * 100)}</td>{!isCal && <><td>{fmtX(E)}</td><td></td><td></td></>}<td>{fmtUsd(cap * E)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <CorrelationMatrix D={D} picks={picks} results={results} matrixRef={matrixRef} horizon={H} capital={cap} />
          <Panel id="port.lens" title="Quién sostiene la cartera" open={false}><Lens D={D} portfolio={portfolio} H={H} setSel={setSel} /></Panel>
          <div className="box">
            <h4>Valor de la cartera año por año</h4>
            <PathChart H={H} capital={cap} height={240} series={isCal ? [
              { name: "Percentil 90", color: "var(--bull)", data: pathBull, dash: "4 3" },
              { name: "Mediana", color: "var(--base)", data: pathBase, dash: "4 3" },
              { name: "Percentil 10", color: "var(--bear)", data: pathBear, dash: "4 3" },
              { name: "Media", color: "var(--exp)", data: path, bold: true },
            ] : [
              { name: "Todo alcista", color: "var(--bull)", data: pathBull, dash: "4 3" },
              { name: "Todo base", color: "var(--base)", data: pathBase, dash: "4 3" },
              { name: "Todo bajista", color: "var(--bear)", data: pathBear, dash: "4 3" },
              { name: "Esperado", color: "var(--exp)", data: path, bold: true },
            ]} />
            <div style={{ overflowX: "auto" }}>
              <table className="simple" style={{ marginTop: 8 }}>
                <thead><tr><th>Año</th><th>Hoy</th>{path.map((_, t) => <th key={t}>{t + 1 > H ? H : t + 1}</th>)}</tr></thead>
                <tbody>
                  <tr><td>Valor esperado</td><td>{fmtUsd(cap)}</td>{path.map((v, t) => <td key={t}>{fmtUsd(cap * v)}</td>)}</tr>
                  <tr><td>Múltiplo acumulado</td><td>1.00x</td>{path.map((v, t) => <td key={t}>{fmtX(v)}</td>)}</tr>
                  <tr><td>Cambio de la media</td><td></td>{path.map((v, t) => <td key={t} className={cagrClass(v / (t ? path[t - 1] : 1) - 1)}>{fmtPct((v / (t ? path[t - 1] : 1) - 1) * 100, 0)}</td>)}</tr>
                </tbody>
              </table>
            </div>
            <div className="small" style={{ marginTop: 6 }}>{isCal
              ? "Cada plazo se simula con su propia distribución histórica. Las líneas resumen distintos horizontes, sin seguir una cartera histórica real."
              : "Las líneas alcista, base y bajista suponen el mismo escenario en todas las acciones. El valor esperado combina los escenarios con sus probabilidades, incluida la ruina."}
              {" "}La matriz permite consultar la dependencia entre acciones.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
