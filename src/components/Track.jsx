import { probe, useNarrow } from "../touch.js";
import { RecordGuide } from "../guide/Guide.jsx";
import React, { useEffect, useMemo, useState } from "react";
import Vista, { Panel, Readouts } from "../vista/Vista.jsx";
import Pace from "../sections/Pace.jsx";
import "../sections/sections.css";
import { fmtPct, cagrClass } from "../format.js";
import { evaluateSnapshot, maturity } from "../trackEvidence.js";
import "../evidence.css";

// Track record: snapshots semanales inmutables (data/predictions) evaluados contra benchmarks.
// Consume public/data/track.json (ver docs/TRACK_CONTRACT.md §2).

const LOG_URL = "https://github.com/elijah-frank-glitch/asymmetric-screener/tree/main/data/predictions";
const DEFAULT_THEORY = "adaptive";
const PAL = { adaptive: "var(--s-green)", adn: "var(--s-blue)", mayer: "var(--s-cyan)", value: "var(--s-amber)", disrupt: "var(--s-violet)", quality: "var(--s-pink)" };
const EXTRA = ["var(--s-amber)", "var(--s-orange)", "var(--s-lime)", "var(--s-sky)", "var(--s-magenta)"];
const BENCH_COLORS = ["var(--text)", "var(--muted)"];

const ok = (x) => typeof x === "number" && Number.isFinite(x);
const pct = (x, d = 1) => (ok(x) ? fmtPct(x * 100, d) : "—");
const rc = (x) => (!ok(x) ? "" : x > 0.0005 ? "pos2" : x < -0.0005 ? "neg" : "neu");
const sub = (a, b) => (ok(a) && ok(b) ? a - b : null);
const colorOf = (id, k) => PAL[id] || EXTRA[k % EXTRA.length];

function fmtDate(d, long = true) {
  if (!d) return "—";
  const t = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(t.getTime())) return d;
  return t.toLocaleDateString("es", { timeZone: "UTC", day: "numeric", month: "short", ...(long ? { year: "numeric" } : {}) });
}
function fmtPrice(x) {
  if (!ok(x)) return "—";
  const a = Math.abs(x);
  if (a >= 1000) return x.toLocaleString("es", { maximumFractionDigits: 0 });
  if (a >= 1) return x.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return x.toPrecision(3);
}
const daysLabel = (n) => (ok(n) ? `${n} ${n === 1 ? "día" : "días"}` : "—");

// El build local puede no tener la valoración. Las fotos se leen solo bajo
// demanda y conservan todas las rentabilidades ausentes como nulas.
export async function loadArchive(error) {
  const files = import.meta.glob("../../data/predictions/*.json", { import: "default" });
  const keys = Object.keys(files).filter((k) => /\/\d{4}-\d\d-\d\d\.json$/.test(k)).sort().reverse();
  if (!keys.length) throw error;
  const originals = await Promise.all(keys.map((name) => files[name]()));
  const evaluatedAt = new Date().toISOString();
  const benchmarks = Object.entries(originals[0].benchmarks || {}).map(([sym, b]) => ({ sym, label: b.label }));
  const names = new Map();
  for (const s of originals) for (const [id, t] of Object.entries(s.theories)) if (!names.has(id)) names.set(id, t.name);
  return {
    version: 2, evaluatedAt, archived: true,
    error: "Se muestran las entradas archivadas. Falta una evaluación válida con precios y divisas posteriores.",
    benchmarks, theories: [...names].map(([id, name]) => ({ id, name })),
    snapshots: originals.map((s) => evaluateSnapshot(s, {}, {}, evaluatedAt, benchmarks)),
  };
}

// caché a nivel de módulo: se descarga una sola vez aunque se cambie de pestaña
let cache = null;
function loadTrack() {
  if (!cache) {
    cache = fetch("/data/track.json", { cache: "no-cache" })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 404 ? "notfound" : `HTTP ${r.status}`);
        let j;
        try { j = await r.json(); } catch { throw new Error("notfound"); }
        if (!j || typeof j !== "object" || !Array.isArray(j.snapshots)) throw new Error("formato inválido");
        return j;
      })
      .catch(loadArchive)
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}

export default function Track() {
  const [T, setT] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let alive = true;
    loadTrack().then((j) => alive && setT(j)).catch((e) => alive && setErr(e.message || String(e)));
    return () => { alive = false; };
  }, []);

  if (err) {
    return (
      <div className="page">
        <h2>Aciertos y fallos</h2>
        <div className="warnbox" style={{ maxWidth: 720 }}>
          {err === "notfound"
            ? "No hay registros de predicciones disponibles en este despliegue."
            : <>No se pudo cargar el registro de predicciones ({err}). Intenta recargar la página en unos minutos.</>}
          {" "}El historial de versiones está en <a href={LOG_URL} target="_blank" rel="noreferrer">GitHub</a>.
        </div>
      </div>
    );
  }
  if (!T) return <div className="loading">Cargando el registro de predicciones…</div>;
  return <TrackView T={T} />;
}

// Resumen del registro más antiguo, el que más camino lleva
function trackReadouts(s, theories, spy, n) {
  const best = theories.map((t) => ({ name: t.name, r: s.theories?.[t.id]?.portfolio?.ret })).filter((x) => ok(x.r)).sort((a, b) => b.r - a.r)[0], ref = s.bench?.[spy], m = Math.round(365.25 * (s.horizon || 5));
  return [["Registros guardados", n, "no se modifican después"], ["Días del más antiguo", s.days, `de ${m.toLocaleString("es", { useGrouping: "always" })} que dura el plazo`], ["SPY desde entonces", ok(ref) ? pct(ref).replace(".", ",") : "—", "sin dividendos"], best && ["La que va mejor", pct(best.r).replace(".", ","), best.name]];
}

export function TrackView({ T }) {
  const snaps = T.snapshots || [];
  const benches = useMemo(() => {
    const b = Array.isArray(T.benchmarks) && T.benchmarks.length ? T.benchmarks : [{ sym: "AMEX:SPY", label: "S&P 500 (SPY)" }, { sym: "NASDAQ:ACWI", label: "MSCI ACWI (ACWI)" }];
    return b.filter((x) => x && x.sym);
  }, [T]);
  const spy = (benches.find((b) => /SPY/i.test(b.sym)) || benches[0] || { sym: "AMEX:SPY" }).sym;
  const theories = useMemo(() => {
    let th = Array.isArray(T.theories) && T.theories.length ? T.theories.filter((t) => t && t.id) : [];
    if (!th.length) th = Object.keys(snaps[0]?.theories || {}).map((id) => ({ id, name: id }));
    // default primero
    return th.map((t) => ({...t, name: t.name?.replace(" (default)", "")})).sort((a, b) => (a.id === DEFAULT_THEORY ? -1 : b.id === DEFAULT_THEORY ? 1 : 0));
  }, [T, snaps]);

  const [selDate, setSelDate] = useState(snaps[0]?.date || null);
  const [selTh, setSelTh] = useState(theories.find((t) => snaps[0]?.theories?.[t.id])?.id || null);
  const snap = snaps.find((s) => s.date === selDate) || snaps[0] || null;
  const observed = snaps.some((s) => Object.values(s.theories || {}).some((t) => ok(t.portfolio?.ret)));
  const oldest = snaps[snaps.length - 1] || null;
  const evaluated = T.evaluatedAt ? new Date(T.evaluatedAt) : null;
  const clocks = snaps.map((s) => maturity(s.date, s.horizon, T.evaluatedAt)).filter(Boolean);
  const due = clocks.filter((c) => c.complete).length;
  const clock = snap ? maturity(snap.date, snap.horizon, T.evaluatedAt) : null;

  return (
    <div className="page evidence-page has-vista">
      <Vista id="track" title="Aciertos y fallos" lead={<>
        El <a href={LOG_URL} target="_blank" rel="noreferrer">archivo de predicciones</a> conserva la selección, los pesos y los precios de entrada de cada estrategia.
        {" "}Las comparaciones usan variaciones de precio en USD sin dividendos, a diferencia de la prueba histórica.
        {!theories.some((t) => t.id === "adaptive") && <> <b>El archivo todavía no incluye predicciones del modelo adaptativo.</b></>}
      </>} deck={oldest && <Readouts items={trackReadouts(oldest, theories, spy, snaps.length)} />} />
      <RecordGuide snaps={snaps} theories={theories} spy={spy} />
      {T.error && (
        <div className="warnbox" style={{ marginBottom: 12 }}>
          <b>Sin valoración de mercado.</b> {String(T.error)}
        </div>
      )}
      {T.version === 1 && <div className="warnbox">Evaluación antigua. Si faltan precios, los promedios pueden excluir acciones y redistribuir su peso.</div>}

      {!snaps.length ? (
        <div className="box" style={{ maxWidth: 720 }}>
          <h4>Sin registros todavía</h4>
          <div>No hay selecciones archivadas en este corte.</div>
        </div>
      ) : (
        <>
          <div className="box proof">
            <div className="proof-head">
              <h3>Registros con plazo cumplido · {due} de {snaps.length}</h3>
              <span className="small">Desde el {fmtDate(oldest?.date)}
                {evaluated && !Number.isNaN(evaluated.getTime()) && <> · corte al {evaluated.toLocaleDateString("es", { timeZone: "UTC" })}</>}
              </span>
            </div>
            {clock && <>
              <div className="proof-progress" role="progressbar" aria-label="Tiempo transcurrido del registro elegido" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(100 * clock.fraction)}>
                <i style={{width: (100 * clock.fraction) + "%"}} />
              </div>
              <div className="proof-head">
                <span>Entrada · {fmtDate(snap.date)}</span>
                <b>{daysLabel(clock.days)} · {(clock.fraction * 100).toFixed(1)}% del plazo</b>
                <span>Objetivo · {fmtDate(clock.due)}</span>
              </div>
            </>}
            <p className="small">
              {due === 0 ? "Aún no se puede medir si duplicaron al vencimiento. " : "El vencimiento indica tiempo transcurrido. "}
              Los retornos, cuando existen, llegan hasta el último corte y se pueden solapar entre registros. No representan una serie de inversiones consecutivas ni necesariamente el precio exacto al vencimiento.
            </p>
          </div>
          {observed && oldest && <Panel id="track.pace" title="Ritmo de ascenso" note={"Registro más antiguo, del " + fmtDate(oldest.date)}><Pace snap={oldest} theories={theories} spy={oldest.bench?.[spy]} /></Panel>}
          {observed && <>
          <div className="tcards">
            {theories.map((t, k) => (
              <TheoryCard key={t.id} t={t} color={colorOf(t.id, k)} sum={T.summary?.[t.id]} oldest={oldest} spy={spy}
                on={t.id === selTh} onClick={() => { setSelTh(t.id); if (!snap?.theories?.[t.id]) setSelDate(snaps.find((s) => s.theories?.[t.id])?.date); }} />
            ))}
          </div>

          <div className="box">
            <h4>Retorno de la cartera por fecha de registro frente a sus referencias</h4>
            <TrackChart snaps={snaps} theories={theories} benches={benches} spy={spy} />
            <div className="small" style={{ marginTop: 6 }}>
              Cada punto es el retorno acumulado de la cartera desde la fecha de entrada hasta el corte. Los horizontes varían. Los promedios de la versión actual exigen al menos un día y cobertura de toda la inversión.
            </div>
          </div>

          </>}
          <div className="box">
            <h4>Detalle por registro</h4>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
              <select aria-label="Registro de predicciones" value={snap?.date || ""} onChange={(e) => {
                const next = snaps.find((s) => s.date === e.target.value);
                if (!next?.theories?.[selTh]) setSelTh(Object.keys(next?.theories || {})[0]);
                setSelDate(e.target.value);
              }}>
                {snaps.map((s) => <option key={s.date} value={s.date}>{fmtDate(s.date)} · {daysLabel(s.days)}</option>)}
              </select>
              <div className="chips">
                {theories.filter((t) => snap?.theories?.[t.id]).map((t) => (
                  <button key={t.id} aria-pressed={t.id === selTh} className={`chip ${t.id === selTh ? "on" : ""}`} onClick={() => setSelTh(t.id)}>{t.name || t.id}</button>
                ))}
              </div>
            </div>
            {snap && <SnapshotDetail snap={snap} archived={!!T.error} version={T.version} th={theories.find((t) => t.id === selTh)} benches={benches} spy={spy} />}
          </div>
        </>
      )}
    </div>
  );
}

function TheoryCard({ t, color, sum, oldest, spy, on, onClick }) {
  const isDef = t.id === DEFAULT_THEORY;
  const n = ok(sum?.snapshots) ? sum.snapshots : 0;
  const first = oldest?.theories?.[t.id];
  const firstRet = first?.portfolio?.ret;
  const firstSpy = oldest?.bench?.[spy];
  return (
    <button className={`card tcard ${isDef ? "def" : ""} ${on ? "on" : ""}`} onClick={onClick} style={{ borderTopColor: color }}>
      <small style={{ color: "var(--text)", fontWeight: 600 }}>{t.name || t.id}{isDef && <span className="tag" style={{ marginLeft: 6 }}>adaptativo</span>}</small>
      {n > 0 ? (
        <>
          <b className={rc(sum.avgPortfolioRet)}>{pct(sum.avgPortfolioRet, 2)}</b>
          <em>Cartera, promedio por registro · <span className={rc(sum.avgExcessVsSPY)}>{pct(sum.avgExcessVsSPY, 2)}</span> vs SPY</em>
          <span className="tstats">
            <span>Top 20 {ok(sum.top20Count) && <>({sum.top20Count})</>} <b className={rc(sum.avgTop20Ret)}>{pct(sum.avgTop20Ret, 2)}</b></span>
            <span>Supera a SPY {ok(sum.pairs) && <>({sum.pairs})</>} <b>{ok(sum.winRateVsSPY) ? `${Math.round(sum.winRateVsSPY * 100)}%` : "—"}</b></span>
            <span>Registros <b>{n}</b></span>
          </span>
        </>
      ) : (
        <>
          <b className="neu">—</b>
          <em>Sin registros con al menos un día y valoración completa.</em>
        </>
      )}
      {oldest && first && (
        <span className="small" style={{ marginTop: 6, display: "block" }}>
          Desde el {fmtDate(oldest.date, false)} ({daysLabel(oldest.days)}): <span className={rc(firstRet)}>{pct(firstRet)}</span> vs SPY <span className={rc(firstSpy)}>{pct(firstSpy)}</span>
        </span>
      )}
    </button>
  );
}

// Gráfico de líneas: x = fecha de registro (antiguo → reciente), y = retorno acumulado hasta hoy
function TrackChart({ snaps, theories, benches, spy }) {
  const [hover, setHover] = useState(null), narrow = useNarrow();
  const pts = useMemo(() => [...snaps].reverse(), [snaps]); // antiguo → reciente
  const series = useMemo(() => {
    const s = theories.map((t, k) => ({
      key: t.id, name: t.name || t.id, color: colorOf(t.id, k), bold: t.id === DEFAULT_THEORY,
      data: pts.map((p) => p.theories?.[t.id]?.portfolio?.ret),
    }));
    benches.forEach((b, k) => s.push({
      key: b.sym, name: b.label || b.sym, color: BENCH_COLORS[k % BENCH_COLORS.length], dash: b.sym === spy ? "5 4" : "2 3", bench: true,
      data: pts.map((p) => p.bench?.[b.sym]),
    }));
    return s;
  }, [pts, theories, benches, spy]);

  const W = narrow ? 380 : 900, height = narrow ? 260 : 320, P = { l: 52, r: 16, t: 12, b: 28 };
  const vals = series.flatMap((s) => s.data).filter(ok);
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  if (hi - lo < 0.02) { const mid = (lo + hi) / 2; lo = mid - 0.01; hi = mid + 0.01; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  const n = pts.length;
  const xs = (i) => (n <= 1 ? (P.l + W - P.r) / 2 : P.l + 14 + (i / (n - 1)) * (W - P.l - P.r - 28));
  const ys = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (height - P.t - P.b);
  const step = niceStep((hi - lo) / 5);
  const ticks = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-12; k++) ticks.push(k === 0 ? 0 : k * step);
  const tickDec = step * 100 >= 1 ? 0 : step * 100 >= 0.1 ? 1 : 2;
  const labelEvery = Math.max(1, Math.ceil(n / (narrow ? 4 : 8)));

  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" style={{ display: "block" }} className="probe" {...probe((e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          let best = null, bd = Infinity;
          for (let i = 0; i < n; i++) { const d = Math.abs(xs(i) - x); if (d < bd) { bd = d; best = i; } }
          setHover(best);
        }, () => setHover(null))}>
        {ticks.map((t) => (
          <g key={t.toFixed(6)}>
            <line x1={P.l} x2={W - P.r} y1={ys(t)} y2={ys(t)} stroke={t === 0 ? "var(--line2)" : "var(--line)"} strokeDasharray={t === 0 ? "" : "3 3"} />
            <text x={P.l - 8} y={ys(t) + 4} textAnchor="end" fontSize="10" fill="var(--dim)" fontFamily="var(--mono)">{fmtPct(t * 100, tickDec)}</text>
          </g>
        ))}
        {pts.map((p, i) => (i % labelEvery === 0 || i === n - 1) && (
          <text key={p.date} x={xs(i)} y={height - 9} textAnchor="middle" fontSize="10" fill="var(--dim)" fontFamily="var(--mono)">{fmtDate(p.date, false)}</text>
        ))}
        {hover != null && <line x1={xs(hover)} x2={xs(hover)} y1={P.t} y2={height - P.b} stroke="var(--dim)" strokeDasharray="2 2" />}
        {series.map((s) => {
          const segs = [];
          let cur = [];
          s.data.forEach((v, i) => { if (ok(v)) cur.push(`${xs(i)},${ys(v)}`); else if (cur.length) { segs.push(cur); cur = []; } });
          if (cur.length) segs.push(cur);
          return (
            <g key={s.key}>
              {segs.filter((g) => g.length > 1).map((g, j) => (
                <polyline key={j} fill="none" stroke={s.color} strokeWidth={s.bold ? 2.6 : s.bench ? 1.6 : 1.4} strokeDasharray={s.dash || ""} opacity={s.bench || s.bold ? 1 : 0.85} points={g.join(" ")} />
              ))}
              {s.data.map((v, i) => ok(v) && (
                <circle key={i} cx={xs(i)} cy={ys(v)} r={hover === i ? 4 : s.bold ? 3.2 : 2.4} fill={s.bench ? "var(--panel)" : s.color} stroke={s.color} strokeWidth={s.bench ? 1.5 : 0} />
              ))}
            </g>
          );
        })}
      </svg>
      {hover != null && pts[hover] && (
        <div className="tip" style={{ position: narrow ? "static" : "absolute", top: 6, left: `${Math.min(80, Math.max(20, (xs(hover) / W) * 100))}%`, transform: narrow ? "none" : "translateX(-50%)", background: "var(--panel)", border: "1px solid var(--line2)", borderRadius: 7, padding: "6px 9px", fontSize: 11, pointerEvents: "none", whiteSpace: "nowrap", zIndex: 2 }}>
          <div style={{ color: "var(--muted)", marginBottom: 3 }}>Registro del {fmtDate(pts[hover].date)} · {daysLabel(pts[hover].days)}</div>
          {series.map((s) => (
            <div key={s.key} style={{ color: s.color, fontFamily: "var(--mono)" }}>{s.name}: {pct(s.data[hover], 2)}</div>
          ))}
        </div>
      )}
      <div className="legend">
        {series.map((s) => (
          <span key={s.key}><i style={{ background: s.bench ? "transparent" : s.color, borderTop: s.bench ? `2px dashed ${s.color}` : 0, height: s.bench ? 0 : 3 }} />{s.name}</span>
        ))}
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

function SnapshotDetail({ snap, th, benches, spy, archived, version }) {
  const d = th ? snap.theories?.[th.id] : null;
  if (!th || !d) return <div className="small">Esta teoría no tiene datos en el registro del {fmtDate(snap.date)}.</div>;
  const port = d.portfolio || {};
  const picks = Array.isArray(port.picks) ? port.picks : [];
  const top = Array.isArray(d.top) ? d.top : [];
  const t20 = d.top20 || {};
  const spyRet = snap.bench?.[spy];
  const wSum = picks.reduce((s, p) => s + (ok(p.weight) ? p.weight : 0), 0);
  const cash = ok(port.cash) ? port.cash : 0;
  const invested = picks.filter(p => p.weight > 0);
  const terminal = ok(snap.horizon) && snap.horizon > 0 && !port.invalidWeights && invested.every((p) => ok(p.expCagr)) ?
    invested.reduce((s, p) => s + p.weight * (1 + p.expCagr) ** snap.horizon, cash * (1 + (port.cashRate ?? 0.03)) ** snap.horizon) : null;
  const expected = ok(terminal) && wSum + cash > 0 ? (terminal / (wSum + cash)) ** (1 / snap.horizon) - 1 : null;
  const missP = ok(port.missing) ? port.missing : picks.filter((p) => p.missing).length;
  const missT = ok(t20.missing) ? t20.missing : top.filter((p) => p.missing).length;

  return (
    <>
      {!archived && <div className="kpis">
        <div className="card"><small>Cartera</small><b className={rc(port.ret)}>{pct(port.ret, 2)}</b><em>{ok(sub(port.ret, spyRet)) ? <>vs SPY: <span className={rc(sub(port.ret, spyRet))}>{pct(sub(port.ret, spyRet), 2)}</span></> : "—"}</em></div>
        <div className="card"><small>Top 20 (igual peso)</small><b className={rc(t20.ret)}>{pct(t20.ret, 2)}</b><em>Superan a SPY: {ok(t20.hitRate) ? `${Math.round(t20.hitRate * 100)}%` : "—"}{ok(t20.n) ? ` de ${t20.n}` : ""}</em></div>
        {benches.map((b) => (
          <div className="card" key={b.sym}><small>{b.label || b.sym}</small><b className={rc(snap.bench?.[b.sym])}>{pct(snap.bench?.[b.sym], 2)}</b><em>mismo periodo</em></div>
        ))}
        <div className="card"><small>Periodo</small><b style={{ fontSize: 15 }}>{daysLabel(snap.days)}</b><em>desde el {fmtDate(snap.date)}{ok(snap.horizon) ? ` · horizonte ${snap.horizon}a` : ""}</em></div>
      </div>}
      {port.invalidWeights && <div className="warnbox">Pesos inválidos o incompletos. Se omite el retorno de la cartera.</div>}
      {!archived && (missP > 0 || missT > 0) && (
        <div className="small" style={{ margin: "-6px 0 10px", color: "var(--warn)" }}>
          Faltan precios comparables o divisas para {missP} posiciones de la cartera y {missT} del top 20.
          {version === 2 && <> Se omite el retorno de cada grupo incompleto.
            {missP > 0 && ok(port.coveredRet) && <> La parte valorada ({pct(port.coverage, 1).replace("+","")}) rindió {pct(port.coveredRet, 2)}.</>}
            {missT > 0 && ok(t20.coveredRet) && <> La parte valorada del top 20 rindió {pct(t20.coveredRet, 2)}.</>}
          </>}
        </div>
      )}

      <h4 className="tsub">Cartera de {picks.length} posiciones · {th.name || th.id}</h4>
      <div style={{ overflowX: "auto" }}>
        <table className="simple">
          <thead><tr><th>Empresa</th><th>País</th><th>Peso</th><th>Precio entrada</th><th>Precio actual</th><th>Ret. USD</th><th>CAGR esp. (entonces)</th></tr></thead>
          <tbody>
            {picks.map((p, j) => <PickRow key={p.sym || j} p={p} weight={p.weight} />)}
            {cash > 0 && <tr><td>Efectivo · supuesto anual {pct(port.cashRate ?? 0.03)}</td><td></td><td>{(100 * cash).toFixed(1)}%</td><td></td><td></td><td>{pct(port.cashRet, 2)}</td><td>{pct(port.cashRate ?? 0.03)}</td></tr>}
            <tr className="tot">
              <td style={{ fontFamily: "var(--sans)" }}>Cartera{missP > 0 ? <span className="small"> ({missP} sin valoración)</span> : null}</td>
              <td></td>
              <td>{ok(wSum) ? `${((wSum + cash) * 100).toFixed(0)}%` : "—"}</td>
              <td></td><td></td>
              <td className={rc(port.ret)}>{pct(port.ret, 2)}</td>
              <td className={cagrClass(expected)}>{pct(expected)}</td>
            </tr>
            {benches.map((b) => (
              <tr key={b.sym}>
                <td style={{ fontFamily: "var(--sans)", color: "var(--muted)" }}>{b.label || b.sym}</td>
                <td></td><td></td><td></td><td></td>
                <td className={rc(snap.bench?.[b.sym])}>{pct(snap.bench?.[b.sym], 2)}</td>
                <td></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4 className="tsub" style={{ marginTop: 16 }}>Top {top.length} al registrar la selección{missT > 0 ? <span className="small" style={{ textTransform: "none", letterSpacing: 0 }}> · {missT} sin valoración</span> : null}</h4>
      <div style={{ overflowX: "auto" }}>
        <table className="simple">
          <thead><tr><th>#</th><th style={{ textAlign: "left" }}>Empresa</th><th>País</th><th>Precio entrada</th><th>Precio actual</th><th>Ret. USD</th><th>CAGR esp. (entonces)</th></tr></thead>
          <tbody>
            {top.map((p, j) => <PickRow key={p.sym || j} p={p} rank={ok(p.rank) ? p.rank : j + 1} />)}
            <tr className="tot">
              <td></td>
              <td style={{ textAlign: "left", fontFamily: "var(--sans)" }}>Promedio igual peso{ok(t20.n) ? ` (${t20.n})` : ""}</td>
              <td></td><td></td><td></td>
              <td className={rc(t20.ret)}>{pct(t20.ret, 2)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="small" style={{ marginTop: 6 }}>
        Precios en moneda local. El retorno USD incluye la variación cambiaria y excluye dividendos. Los precios de cierre pueden distorsionarse por desdoblamientos o cambios de instrumento. El CAGR esperado es la proyección anual compuesta original.{snap.commit && <> Versión registrada · {snap.commit}.</>}
      </div>
    </>
  );
}

function PickRow({ p, rank, weight }) {
  const name = (
    <div className="nm" style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
      <b style={{ fontFamily: "var(--mono)", fontSize: 12 }}>{p.ticker || p.sym || "—"}{p.missing && <span className="tag" style={{ marginLeft: 6, color: "var(--warn)" }}>sin valoración</span>}</b>
      <span style={{ color: "var(--muted)", fontSize: 11, fontFamily: "var(--sans)", maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name || ""}</span>
    </div>
  );
  const cur = p.currency ? <span className="small"> {p.currency}</span> : null;
  return (
    <tr style={p.missing ? { opacity: 0.92 } : undefined}>
      {rank != null && <td>{rank}</td>}
      <td style={{ textAlign: "left", fontFamily: "var(--sans)" }}>{name}</td>
      <td style={{ fontFamily: "var(--sans)", color: "var(--muted)", whiteSpace: "nowrap" }}>{p.country || "—"}</td>
      {rank == null && <td>{ok(weight) ? `${(weight * 100).toFixed(1)}%` : "—"}</td>}
      <td style={{ whiteSpace: "nowrap" }}>{fmtPrice(p.entry)}{cur}</td>
      <td style={{ whiteSpace: "nowrap" }}>{p.missing ? "—" : <>{fmtPrice(p.current)}{cur}</>}</td>
      <td className={rc(p.ret)}>{p.missing ? "—" : pct(p.ret, 2)}</td>
      <td className={cagrClass(p.expCagr)}>{pct(p.expCagr)}</td>
    </tr>
  );
}
