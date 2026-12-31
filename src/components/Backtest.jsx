import { probe } from "../touch.js";
import { PastGuide } from "../guide/Guide.jsx";
import Vista, { Readouts } from "../vista/Vista.jsx";
import { useFile } from "../ml/research.js";
import CohortEvidence from "./CohortEvidence.jsx";
import PitResearch from "./PitResearch.jsx";
import AdaptiveWalk from "./AdaptiveWalk.jsx";
import { weightedCagr } from "../evidence.js";
import Validation from "./Validation.jsx";
import React, { useEffect, useMemo, useState } from "react";
import { fmtPct, cagrClass } from "../format.js";
import { loadBacktest } from "../backtestData.js";

// Backtest histórico (EE.UU., datos SEC): archivo de estrategias previas con desfase aproximado.
// Consume /backtest.json (ver docs/BACKTEST_CONTRACT.md §2).

const DEFAULT_THEORY = "adn";
const PAL = { adn: "var(--s-green)", mayer: "var(--s-cyan)", value: "var(--s-blue)", disrupt: "var(--s-violet)", quality: "var(--s-pink)" };
const EXTRA = ["var(--s-amber)", "var(--s-orange)", "var(--s-lime)", "var(--s-sky)", "var(--s-magenta)"];
const SERIES = [
  { key: "top5", name: "Cartera Kelly de 5", color: "var(--s-green)" },
  { key: "top20", name: "Top 20 (igual peso)", color: "var(--s-cyan)" },
  { key: "universe", name: "Universo filtrado", color: "var(--muted)" },
  { key: "spy", name: "S&P 500 (SPY)", color: "var(--text)" },
];
const H_LABEL = { 1: "1 año", 3: "3 años", 5: "5 años" };

const ok = (x) => typeof x === "number" && Number.isFinite(x);
const arr = (x) => (Array.isArray(x) ? x : []);
const pct = (x, d = 1) => (ok(x) ? fmtPct(x * 100, d) : "—");
const pctPlain = (x, d = 0) => (ok(x) ? `${(x * 100).toFixed(d)}%` : "—");
const rc = (x) => (!ok(x) ? "" : x > 0.0005 ? "pos2" : x < -0.0005 ? "neg" : "neu");
const colorOf = (id, k) => PAL[id] || EXTRA[k % EXTRA.length];
const yearOf = (d) => (typeof d === "string" ? d.slice(0, 4) : "—");
const hLabel = (h) => H_LABEL[h] || `${h} años`;

function fmtDate(d) {
  if (!d) return "—";
  const t = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(t.getTime())) return d;
  return t.toLocaleDateString("es", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}


export default function Backtest() {
  const [B, setB] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let alive = true;
    loadBacktest().then((j) => alive && setB(j)).catch((e) => alive && setErr(e.message || String(e)));
    return () => { alive = false; };
  }, []);

  if (err) {
    return (
      <div className="page">
        <h2>¿Habría funcionado?</h2>
        <div className="box" style={{ maxWidth: 720 }}>
          <h4>{err === "notfound" ? "La prueba histórica aún no se ha generado" : "No se pudo cargar la prueba histórica"}</h4>
          <div className="prose">
            {err === "notfound"
              ? "Todavía no hay resultados de la prueba histórica en este despliegue. Cuando se ejecute la simulación histórica con los datos de la SEC, aquí verás cómo le habría ido al modelo desde 2011."
              : <>Ocurrió un error al leer los resultados ({err}). Intenta recargar la página en unos minutos.</>}
          </div>
        </div>
      </div>
    );
  }
  if (!B) return <div className="loading">Cargando la prueba histórica…</div>;
  return <BacktestView B={B} />;
}

export function BacktestView({ B }) {
  const [adaptive, setAdaptive] = useState("pit"), { data: pit } = useFile("/pit-study.json", "1");
  const theories = useMemo(() => {
    let th = arr(B.theories).filter((t) => t && t.id && B.byDate?.[t.id]).map(t => ({ ...t, name: t.name?.replace(" (default)", "") }));
    if (!th.length) th = Object.keys(B.byDate || {}).map((id) => ({ id, name: id }));
    return [...th].sort((a, b) => (a.id === DEFAULT_THEORY ? -1 : b.id === DEFAULT_THEORY ? 1 : 0));
  }, [B]);
  const horizons = useMemo(() => {
    const h = arr(B.horizons).filter(ok);
    return h.length ? h : [1, 3, 5];
  }, [B]);

  const [selTh, setSelTh] = useState(theories.find((t) => t.id === DEFAULT_THEORY)?.id || theories[0]?.id || null);
  const [h, setH] = useState(horizons.includes(5) ? 5 : horizons[horizons.length - 1]);
  const th = theories.find((t) => t.id === selTh) || theories[0] || null;
  const thK = Math.max(0, theories.indexOf(th));
  const rows = arr(B.byDate?.[th?.id]?.[h]);
  const sum = B.summary?.[th?.id]?.[h] || null;
  const calib = arr(B.calibration?.[th?.id]).filter((c) => c && ok(c.decile)).sort((a, b) => a.decile - b.decile);
  const ic1 = arr(B.ic?.[th?.id]?.[1]).filter(r => r?.partial === false);
  const ic5 = arr(B.ic?.[th?.id]?.[5]).filter(r => r?.partial === false);
  const dates = arr(B.dates);
  const runAt = B.runAt ? new Date(B.runAt) : null;
  // Algunas notas históricas contradicen el algoritmo que creó el archivo.
  const notes = arr(B.notes).filter((n) => typeof n === "string" && n.trim() &&
    !/^(Mismo motor|Ranking por CAGR|Se omiten las empresas|Los horizontes de 3)/.test(n));

  return (
    <div className="page evidence-page has-vista">
      <Vista id="backtest" title="¿Habría funcionado?" lead={<><b>Qué habría pasado en Estados Unidos</b> si el modelo hubiera elegido cada abril con lo que se sabía ese día. Los resultados no garantizan los futuros.</>}
        deck={pit && <Readouts items={[1, 3, 5].map((x) => { const d = pit.byHorizon[x], a = d.summary.learned; return [`Modelo a ${hLabel(x)}`, pct(a.annual).replace(".", ",") + " anual", `SPY ${pct(d.spy).replace(".", ",")}: ${Math.abs(100 * (a.annual - d.spy)).toFixed(1).replace(".", ",")} puntos ${a.annual >= d.spy ? "por encima" : "por debajo"}. Se duplicó en ${a.doubles} de ${d.periods.length} fechas`]; })} />}
        tools={<div className="chips">
          <button className={adaptive==="pit"?"chip on":"chip"} aria-pressed={adaptive==="pit"} onClick={()=>setAdaptive("pit")}>Miembros históricos</button>
          <button className={adaptive===true ? "chip on" : "chip"} aria-pressed={adaptive===true} onClick={() => setAdaptive(true)}>Prueba adaptativa anterior</button>
          <button className={!adaptive ? "chip on" : "chip"} aria-pressed={!adaptive} onClick={() => setAdaptive(false)}>Archivo de estrategias</button>
        </div>} />
      {pit && <PastGuide pit={pit} />}
      {adaptive==="pit" ? <PitResearch /> : adaptive ? <AdaptiveWalk /> : <>
      <p className="lead">
        Carteras formadas cada 30 de abril de {yearOf(dates[0])} a {yearOf(dates.at(-1))}. Se ordenaron por crecimiento logarítmico esperado a {B.modelHorizon || 5} años.
        {" "}<b>Este archivo evalúa las teorías anteriores. La prueba adaptativa se calcula por separado.</b>
      </p>
      <div className="warnbox" style={{ marginBottom: 14 }}>
        <b>Posible sesgo al alza.</b> Faltan empresas que dejaron de cotizar. Los <a href="https://www.sec.gov/search-filings/edgar-application-programming-interfaces" rel="noreferrer" target="_blank">datos agrupados de la SEC</a> pueden incluir revisiones posteriores, aunque se hayan retrasado 75 días.
        {" "}El panel carece de clasificación sectorial detallada y de previsiones de analistas. Los ajustes por bajas son simulaciones.
        {notes.length > 0 && (
          <details style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer" }}>Ver notas técnicas de la metodología ({notes.length})</summary>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {notes.map((n, i) => <li key={i}>{n}</li>)}
              <li>El resumen conserva el último precio con una reducción del 15% en bajas detectadas e imputa un retorno cuando falta el precio final. El análisis de multiplicación solo usa fechas completas sin bajas detectadas en el top 20.</li>
              <li><a href="/backtest.json" target="_blank" rel="noreferrer">Descargar el archivo histórico de resultados</a></li>
            </ul>
          </details>
        )}
        {(runAt && !Number.isNaN(runAt.getTime())) || B.universe ? (
          <div className="small" style={{ marginTop: 6, color: "var(--warn)" }}>
            {B.universe ? <>Universo: {B.universe}</> : null}
            {B.universe && runAt && !Number.isNaN(runAt.getTime()) ? " · " : null}
            {runAt && !Number.isNaN(runAt.getTime()) ? <>Generado el {runAt.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })}</> : null}
          </div>
        ) : null}
      </div>

      {!th ? (
        <div className="box" style={{ maxWidth: 720 }}><h4>Sin resultados</h4><div>El archivo de la prueba histórica no contiene teorías con datos.</div></div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
            <div className="chips">
              {theories.map((t, k) => (
                <button key={t.id} aria-pressed={t.id === th.id} className={`chip ${t.id === th.id ? "on" : ""}`} onClick={() => setSelTh(t.id)}
                  style={t.id === th.id ? { borderColor: colorOf(t.id, k), color: colorOf(t.id, k) } : undefined}>{t.name || t.id}</button>
              ))}
            </div>
            <div className="chips">
              {horizons.map((x) => (
                <button key={x} aria-pressed={x === h} className={`chip ${x === h ? "on" : ""}`} onClick={() => setH(x)}>{hLabel(x)}</button>
              ))}
            </div>
          </div>

          <CohortEvidence rows={rows} h={h} />
          <Kpis sum={sum} h={h} />

          <Conclusion th={th} h={h} sum={sum} ic={h === 1 ? ic1 : h === 5 ? ic5 : []} icH={h} />

          <Validation B={B} h={h} theory={th.id} />

          <div className="box">
            <h4>Retorno acumulado a {hLabel(h)} por fecha de inicio · {th.name || th.id}</h4>
            {rows.length ? <ReturnsChart rows={rows} h={h} /> : <div className="small">No hay datos para esta teoría y horizonte.</div>}
            <div className="small" style={{ marginTop: 6 }}>
              Cada grupo de barras es una cartera armada el 30 de abril de ese año y mantenida {hLabel(h)}. Las barras rayadas son periodos que aún no terminan
              (se miden hasta el corte) y no entran en los promedios.{h > 1 ? " Con horizontes de varios años, los periodos se superponen: no son observaciones independientes." : ""}
            </div>
          </div>

          <div className="box">
            <h4>Retorno anual por decil a 5 años · media prevista y mediana observada</h4>
            {calib.length ? <CalibChart calib={calib} color={colorOf(th.id, thK)} /> : <div className="small">No hay datos de calibración para esta teoría.</div>}
            <div className="small" style={{ marginTop: 6 }}>
              Se agrupan las acciones de todas las fechas completas con retorno observado. El decil 1 reúne el 10% con mayor crecimiento anual previsto.
              La diferencia entre media prevista y mediana observada también depende de la asimetría de los resultados.
            </div>
          </div>

          <div className="box">
            <h4>Correlación de rangos por fecha · periodos completos</h4>
            <IcBlock ic1={ic1} ic5={ic5} />
          </div>

          <div className="box">
            <h4>Cartera Kelly de 5 en cada fecha · retorno a {hLabel(h)}</h4>
            <PicksList rows={rows} h={h} modelH={B.modelHorizon || 5} />
          </div>
        </>
      )}
      </>}
    </div>
  );
}

function Kpis({ sum, h }) {
  if (!sum || !ok(sum.periods) || sum.periods <= 0) {
    return (
      <div className="box" style={{ marginTop: 0 }}>
        <div className="small">Para el horizonte de {hLabel(h)} todavía no hay periodos completos con los que calcular un resumen.</div>
      </div>
    );
  }
  const exc = (a) => (ok(a) && ok(sum.spyCagr) ? a - sum.spyCagr : null);
  const excTxt = (a) => (ok(exc(a)) ? <>vs SPY: <span className={rc(exc(a))}>{fmtPct(exc(a) * 100, 1).replace("%", " pp")}</span></> : "anual");
  return (
    <>
      <div className="kpis">
        <div className="card"><small>Cartera Kelly de 5</small><b className={cagrClass(sum.top5Cagr)}>{pct(sum.top5Cagr)}</b><em>CAGR · {excTxt(sum.top5Cagr)}</em></div>
        <div className="card"><small>Top 20 (igual peso)</small><b className={cagrClass(sum.top20Cagr)}>{pct(sum.top20Cagr)}</b><em>CAGR · {excTxt(sum.top20Cagr)}</em></div>
        <div className="card"><small>Universo filtrado</small><b className={cagrClass(sum.universeCagr)}>{pct(sum.universeCagr)}</b><em>CAGR · promedio igual peso</em></div>
        <div className="card"><small>S&amp;P 500 (SPY)</small><b className={cagrClass(sum.spyCagr)}>{pct(sum.spyCagr)}</b><em>CAGR · retorno total</em></div>
        <div className="card"><small>Le gana a SPY</small><b>{pctPlain(sum.top20WinRateVsSpy)}</b><em>top 20 · cartera de 5: {pctPlain(sum.top5WinRateVsSpy)}</em></div>
        <div className="card"><small>Se volvieron 10x</small><b>{ok(sum.hitRate10x) ? `${(sum.hitRate10x * 100).toFixed(1)}%` : "—"}</b><em>de los nombres del top 20 en {hLabel(h)}</em></div>
      </div>
      <div className="small" style={{ margin: "-6px 0 12px" }}>
        Basado en {sum.periods} {sum.periods === 1 ? "periodo completo" : "periodos completos"} de {hLabel(h)}. Se resume la media geométrica de los retornos anuales compuestos (CAGR) entre fechas, antes del ajuste por bajas. La diferencia frente a SPY se expresa en puntos porcentuales (pp).
      </div>
    </>
  );
}

const avg = (a) => { const v = a.filter(ok); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
function icVerdict(x) {
  if (!ok(x)) return { txt: "sin datos", cls: "neu" };
  if (x > 0) return { txt: "positiva", cls: "pos2" };
  if (x < 0) return { txt: "negativa", cls: "neg" };
  return { txt: "nula", cls: "neu" };
}

function Conclusion({ th, h, sum, ic, icH }) {
  if (!sum || !ok(sum.periods) || sum.periods <= 0) return null;
  const adjusted = sum.adj?.central?.top20Cagr;
  const icAvg = avg(arr(ic).map((x) => x?.ic));
  const difference = ok(adjusted) && ok(sum.spyCagr) ? adjusted - sum.spyCagr : null;
  return (
    <div className="box">
      <h4>Cómo cambia la comparación con SPY · {th.name || th.id}</h4>
      <div className="prose">
        A {hLabel(h)}, el top 20 rindió {pct(sum.top20Cagr, 2)} anual frente a {pct(sum.spyCagr, 2)} de SPY.
        {ok(adjusted) && <> Bajo el supuesto central para las bajas, el rendimiento del top 20 sería del <b>{pct(adjusted, 2)}</b>
          {ok(difference) && <> ({pct(difference, 2).replace("%", " pp")} frente a SPY)</>}.</>}
        {ok(icAvg) && <> La correlación media entre el orden del crecimiento anual previsto y los retornos posteriores a {hLabel(icH)} fue {icAvg.toFixed(3)}.</>}
      </div>
    </div>
  );
}

function niceStep(raw) {
  if (!(raw > 0)) return 0.01;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
function axis(vals) {
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  if (hi - lo < 0.02) { lo -= 0.01; hi += 0.01; }
  const pad = (hi - lo) * 0.08;
  lo = lo < 0 ? lo - pad : lo; hi += pad;
  const step = niceStep((hi - lo) / 5);
  const ticks = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-12; k++) ticks.push(k === 0 ? 0 : k * step);
  const dec = step * 100 >= 1 ? 0 : 1;
  return { lo, hi, ticks, dec };
}

// Barras agrupadas: por fecha, top5 / top20 / universo / SPY
function ReturnsChart({ rows, h }) {
  const [hover, setHover] = useState(null);
  const W = 720, height = 260, P = { l: 50, r: 10, t: 12, b: 26 };
  const vals = rows.flatMap((r) => SERIES.map((s) => r?.[s.key])).filter(ok);
  const { lo, hi, ticks, dec } = axis(vals);
  const n = rows.length;
  const gw = (W - P.l - P.r) / Math.max(1, n);
  const bw = Math.max(2, (gw * 0.8) / SERIES.length);
  const ys = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (height - P.t - P.b);
  const y0 = ys(0);
  const anyPartial = rows.some((r) => r?.partial);
  const hr = hover != null ? rows[hover] : null, up = (i) => ({ transformOrigin: `0 ${y0}px`, "--late": i * 0.05 + "s" });

  return (
    <div style={{ position: "relative" }}>
      <div style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${W} ${height}`} width="100%" style={{ display: "block", minWidth: 560 }} className="probe" {...probe((e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - r.left) / r.width) * W;
            const i = Math.floor((x - P.l) / gw);
            setHover(i >= 0 && i < n ? i : null);
          }, () => setHover(null))}>
          <defs>
            <pattern id="bt-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--bg)" strokeWidth="2.2" />
            </pattern>
          </defs>
          {ticks.map((t) => (
            <g key={t.toFixed(6)}>
              <line x1={P.l} x2={W - P.r} y1={ys(t)} y2={ys(t)} stroke={t === 0 ? "var(--line2)" : "var(--line)"} strokeDasharray={t === 0 ? "" : "3 3"} />
              <text x={P.l - 7} y={ys(t) + 4} textAnchor="end" fontSize="10" fill="var(--dim)" fontFamily="var(--mono)">{fmtPct(t * 100, dec)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const gx = P.l + i * gw + gw * 0.1;
            return (
              <g key={r?.date || i} opacity={hover == null || hover === i ? 1 : 0.55}>
                {hover === i && <rect x={P.l + i * gw} y={P.t} width={gw} height={height - P.t - P.b} fill="rgba(52,211,153,0.05)" />}
                {SERIES.map((s, k) => {
                  const v = r?.[s.key];
                  if (!ok(v)) return null;
                  const y = Math.min(ys(v), y0), hh = Math.max(1, Math.abs(ys(v) - y0));
                  const x = gx + k * bw;
                  return r.partial ? (
                    <g key={s.key}>
                      <rect x={x} y={y} width={bw - 1} height={hh} className="grow" style={up(i)} fill={s.color} opacity={0.55} />
                      <rect x={x} y={y} width={bw - 1} height={hh} className="grow" style={up(i)} fill="url(#bt-hatch)" />
                    </g>
                  ) : <rect key={s.key} x={x} y={y} width={bw - 1} height={hh} className="grow" style={up(i)} fill={s.color} opacity={s.key === "universe" ? 0.75 : 0.95} />;
                })}
                <text x={P.l + i * gw + gw / 2} y={height - 9} textAnchor="middle" fontSize="10" fill={r?.partial ? "var(--s-amber)" : "var(--dim)"} fontFamily="var(--mono)">
                  {n > 10 ? `'${yearOf(r?.date).slice(2)}` : yearOf(r?.date)}{r?.partial ? "*" : ""}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {hr && (
        <div style={{ position: "absolute", top: 6, left: `${Math.min(78, Math.max(22, ((P.l + (hover + 0.5) * gw) / W) * 100))}%`, transform: "translateX(-50%)", background: "var(--panel)", border: "1px solid var(--line2)", borderRadius: 7, padding: "6px 9px", fontSize: 11, pointerEvents: "none", whiteSpace: "nowrap", zIndex: 2 }}>
          <div style={{ color: "var(--muted)", marginBottom: 3 }}>Desde el {fmtDate(hr.date)} · {hr.partial ? <span style={{ color: "var(--warn)" }}>periodo incompleto (hasta el corte)</span> : hLabel(h)}{ok(hr.n) ? ` · ${hr.n.toLocaleString("es")} empresas` : ""}</div>
          {SERIES.map((s) => (
            <div key={s.key} style={{ color: s.color, fontFamily: "var(--mono)" }}>{s.name}: {pct(hr[s.key])}</div>
          ))}
        </div>
      )}
      <div className="legend">
        {SERIES.map((s) => <span key={s.key}><i style={{ background: s.color, height: 8, width: 8, borderRadius: 2 }} />{s.name}</span>)}
        {anyPartial && (
          <span>
            <i style={{ width: 10, height: 8, borderRadius: 2, background: "repeating-linear-gradient(45deg, var(--muted) 0 2px, var(--bg) 2px 4px)" }} />
            periodo incompleto (<span style={{ color: "var(--warn)" }}>*</span>)
          </span>
        )}
      </div>
    </div>
  );
}

function CalibChart({ calib, color }) {
  const W = 720, height = 220, P = { l: 50, r: 10, t: 12, b: 34 };
  const vals = calib.flatMap((c) => [c.expCagr, c.realCagr]).filter(ok);
  const { lo, hi, ticks, dec } = axis(vals);
  const n = calib.length;
  const gw = (W - P.l - P.r) / Math.max(1, n);
  const bw = (gw * 0.7) / 2;
  const ys = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (height - P.t - P.b);
  const y0 = ys(0);
  const bar = (v, x, fill, op, key) => {
    if (!ok(v)) return null;
    const y = Math.min(ys(v), y0), hh = Math.max(1, Math.abs(ys(v) - y0));
    return <rect key={key} x={x} y={y} width={bw - 1} height={hh} className="grow" style={{ transformOrigin: `0 ${y0}px` }} fill={fill} opacity={op}><title>{pct(v)}</title></rect>;
  };
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" style={{ display: "block" }}>
        {ticks.map((t) => (
          <g key={t.toFixed(6)}>
            <line x1={P.l} x2={W - P.r} y1={ys(t)} y2={ys(t)} stroke={t === 0 ? "var(--line2)" : "var(--line)"} strokeDasharray={t === 0 ? "" : "3 3"} />
            <text x={P.l - 7} y={ys(t) + 4} textAnchor="end" fontSize="11" fill="var(--dim)" fontFamily="var(--mono)">{fmtPct(t * 100, dec)}</text>
          </g>
        ))}
        {calib.map((c, i) => {
          const gx = P.l + i * gw + gw * 0.15;
          return (
            <g key={c.decile}>
              {bar(c.expCagr, gx, "var(--dim)", 0.6, "e")}
              {bar(c.realCagr, gx + bw, color, 0.95, "r")}
              <text x={P.l + i * gw + gw / 2} y={height - 18} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--mono)">{c.decile}</text>
            </g>
          );
        })}
        <text x={P.l + (W - P.l - P.r) / 2} y={height - 3} textAnchor="middle" fontSize="10" fill="var(--dim)">decil (1 = mayor retorno esperado)</text>
      </svg>
      <div className="legend">
        <span><i style={{ background: "var(--dim)", height: 8, width: 8, borderRadius: 2 }} />CAGR esperado por el modelo</span>
        <span><i style={{ background: color, height: 8, width: 8, borderRadius: 2 }} />CAGR realizado</span>
      </div>
    </div>
  );
}

function Spark({ data }) {
  const vals = data.map((d) => d.ic).filter(ok);
  if (!vals.length) return <span className="small">—</span>;
  const W = 160, H = 30;
  const m = Math.max(0.1, ...vals.map(Math.abs));
  const bw = W / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block" }}>
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="var(--line2)" />
      {data.map((d, i) => ok(d.ic) && (
        <rect key={i} x={i * bw + 1} width={Math.max(1, bw - 2)} y={d.ic >= 0 ? H / 2 - (d.ic / m) * (H / 2 - 1) : H / 2}
          height={Math.max(1, (Math.abs(d.ic) / m) * (H / 2 - 1))} fill={d.ic >= 0 ? "var(--s-green)" : "var(--neg)"}>
          <title>{`${yearOf(d.date)}: ${d.ic.toFixed(3)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

function IcBlock({ ic1, ic5 }) {
  const byDate = new Map();
  ic1.forEach((x) => x?.date && byDate.set(x.date, { date: x.date, a: x.ic }));
  ic5.forEach((x) => x?.date && byDate.set(x.date, { ...(byDate.get(x.date) || { date: x.date }), b: x.ic }));
  const list = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!list.length) return <div className="small">No hay datos de IC para esta teoría.</div>;
  const a1 = avg(ic1.map((x) => x?.ic)), a5 = avg(ic5.map((x) => x?.ic));
  const v1 = icVerdict(a1), v5 = icVerdict(a5);
  return (
    <>
      <div className="prose" style={{ marginBottom: 10 }}>
        El coeficiente de Spearman compara el orden por crecimiento anual esperado con el orden por rendimiento observado en cada fecha.
        Va de −1 (orden inverso) a +1 (mismo orden). Aquí se compara el pronóstico de crecimiento anual, que puede diferir del orden usado para elegir la cartera.
        Solo se incluyen fechas completas y acciones con retorno observado.
      </div>
      <div className="kpis">
        <div className="card"><small>Correlación media · 1 año</small><b className={v1.cls}>{ok(a1) ? a1.toFixed(3) : "—"}</b><em>{v1.txt} · {ic1.filter((x) => ok(x?.ic)).length} fechas</em><div style={{ marginTop: 6 }}><Spark data={ic1} /></div></div>
        <div className="card"><small>Correlación media · 5 años</small><b className={v5.cls}>{ok(a5) ? a5.toFixed(3) : "—"}</b><em>{v5.txt} · {ic5.filter((x) => ok(x?.ic)).length} fechas</em><div style={{ marginTop: 6 }}><Spark data={ic5} /></div></div>
      </div>
      <details>
        <summary style={{ cursor: "pointer", color: "var(--muted)", fontSize: 12 }}>Ver correlaciones por fecha</summary>
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table className="simple" style={{ maxWidth: 460 }}>
            <thead><tr><th>Fecha</th><th>1 año</th><th>5 años</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.date}>
                  <td style={{ fontFamily: "var(--sans)" }}>{fmtDate(r.date)}</td>
                  <td className={icVerdict(r.a).cls}>{ok(r.a) ? r.a.toFixed(3) : "—"}</td>
                  <td className={icVerdict(r.b).cls}>{ok(r.b) ? r.b.toFixed(3) : "—"}</td>
                </tr>
              ))}
              <tr className="tot">
                <td style={{ fontFamily: "var(--sans)" }}>Promedio</td>
                <td className={v1.cls}>{ok(a1) ? a1.toFixed(3) : "—"}</td>
                <td className={v5.cls}>{ok(a5) ? a5.toFixed(3) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function PicksList({ rows, h, modelH }) {
  const list = [...rows].filter(Boolean).reverse(); // reciente primero
  if (!list.length) return <div className="small">No hay carteras para este horizonte.</div>;
  return (
    <div>
      {list.map((r, i) => {
        const picks = arr(r.picks);
        const expected = weightedCagr(picks, modelH);
        return (
          <details key={r.date || i} style={{ borderBottom: "1px solid var(--line)", padding: "6px 0" }}>
            <summary style={{ cursor: "pointer", display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "baseline", fontSize: 12 }}>
              <b style={{ fontFamily: "var(--mono)" }}><span style={{ color: "var(--dim)" }}>▸ </span>{fmtDate(r.date)}</b>
              {r.partial && <span className="tag" style={{ color: "var(--warn)" }}>incompleto</span>}
              <span className="neu">Cartera <b className={rc(r.top5)} style={{ fontFamily: "var(--mono)" }}>{pct(r.top5)}</b></span>
              <span className="neu">SPY <b className={rc(r.spy)} style={{ fontFamily: "var(--mono)" }}>{pct(r.spy)}</b></span>
              <span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>{picks.map((p) => p?.ticker).filter(Boolean).join(" · ")}</span>
            </summary>
            {picks.length ? (
              <div style={{ overflowX: "auto", marginTop: 6 }}>
                <table className="simple">
                  <thead><tr><th>Empresa</th><th>Peso</th><th>CAGR esperado a {modelH} años</th><th>Retorno {r.partial ? "(hasta el corte)" : `a ${hLabel(h)}`}</th></tr></thead>
                  <tbody>
                    {picks.map((p, j) => (
                      <tr key={j}>
                        <td style={{ fontFamily: "var(--sans)" }}>
                          <b style={{ fontFamily: "var(--mono)", fontSize: 12 }}>{p?.ticker || "—"}</b>
                          <span style={{ color: "var(--muted)", fontSize: 11, marginLeft: 6 }}>{p?.name || ""}</span>
                        </td>
                        <td>{ok(p?.weight) ? `${(p.weight * 100).toFixed(1)}%` : "—"}</td>
                        <td className={cagrClass(p?.expCagr)}>{pct(p?.expCagr)}</td>
                        <td className={rc(p?.ret)}>{ok(p?.ret) ? pct(p.ret) : <span className="small">sin precio</span>}</td>
                      </tr>
                    ))}
                    <tr className="tot">
                      <td style={{ fontFamily: "var(--sans)" }}>Cartera</td>
                      <td></td>
                      <td className={cagrClass(expected)}>{pct(expected)}</td>
                      <td className={rc(r.top5)}>{pct(r.top5)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : <div className="small" style={{ marginTop: 6 }}>Sin cartera registrada en esta fecha.</div>}
          </details>
        );
      })}
    </div>
  );
}
