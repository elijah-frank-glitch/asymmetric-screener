import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./charts.css";
const ok = Number.isFinite;

// Ancho real del gráfico en píxeles: así el texto mide lo mismo en un panel estrecho, en el teléfono y a pantalla completa.
const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect; // las pruebas dibujan sin navegador
export function useWidth() {
  const ref = useRef(null), [w, setW] = useState(760);
  useMeasure(() => { const el = ref.current; if (!el) return; const read = () => el.clientWidth && setW(Math.max(260, Math.round(el.clientWidth))); read(); const o = new ResizeObserver(read); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, w];
}

// Barras horizontales con un límite opcional marcado. El valor va siempre escrito, nunca solo en el color.
export function HBars({ rows, format, max, limit, onPick, label }) {
  const top = max ?? Math.max(...rows.map((r) => Math.abs(r.value) || 0), limit || 0, 1e-9);
  return <div className="hb" role="group" aria-label={label}>{rows.map((r) => { const body = <><span title={r.name}>{r.name}{r.sub && <small>{r.sub}</small>}</span><span className="hb-track"><i className={r.tone || ""} style={{ width: Math.min(100, (100 * Math.abs(r.value)) / top) + "%" }} />{ok(limit) && <em style={{ left: Math.min(100, (100 * limit) / top) + "%" }} />}</span><b className={r.tone || ""}>{format(r.value)}</b></>;
    return onPick ? <button key={r.key ?? r.name} onClick={() => onPick(r)}>{body}</button> : <div key={r.key ?? r.name}>{body}</div>; })}</div>;
}

// Líneas con cursor y lectura. Etiqueta directa al final de cada serie.
export function Lines({ series, x, format, height: least = 220, base, label }) {
  const [box, W] = useWidth(), height = Math.max(least, Math.min(320, Math.round(W * 0.26)));
  const [at, setAt] = useState(null), P = { l: W < 500 ? 44 : 58, r: W < 500 ? 78 : 108, t: 14, b: 26 }, n = Math.max(...series.map((s) => s.data.length)), all = series.flatMap((s) => s.data).filter(ok).concat(ok(base) ? [base] : []);
  if (n < 2 || !all.length) return <div ref={box} />;
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
  const X = (k) => P.l + (k / (n - 1)) * (W - P.l - P.r), Y = (v) => P.t + ((hi - v) / (hi - lo)) * (height - P.t - P.b), every = Math.ceil(n / Math.min(7, Math.max(3, Math.floor(W / 95)))), raw = (hi - lo) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find((m) => m * p10 >= raw) * p10, ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(Math.abs(v) < step / 1e6 ? 0 : v);
  const ends = series.map((s) => { let k = s.data.length - 1; while (k > 0 && !ok(s.data[k])) k--; return { s, k, y: Y(s.data[k]) }; }).sort((a, b) => a.y - b.y); ends.forEach((e, k) => { e.ly = k ? Math.max(e.y, ends[k - 1].ly + 15) : e.y; });
  return <div className="ln" ref={box}><svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label} onPointerLeave={() => setAt(null)} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), k = Math.round((((e.clientX - r.left) / r.width) * W - P.l) / ((W - P.l - P.r) / (n - 1))); setAt(Math.min(n - 1, Math.max(0, k))); }}>
    {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} className={"ln-grid" + (t === base ? " base" : "")} /><text x={P.l - 8} y={Y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
    {x.filter((_, k) => k % every === 0).map((l, k) => <text key={k} x={X(k * every)} y={height - 7} textAnchor="middle">{l}</text>)}
    {at != null && <line x1={X(at)} x2={X(at)} y1={P.t} y2={height - P.b} className="ln-cross" />}
    {series.map((s) => <polyline key={s.name} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeDasharray={s.dash || ""} points={s.data.map((v, k) => (ok(v) ? `${X(k).toFixed(1)},${Y(v).toFixed(1)}` : "")).filter(Boolean).join(" ")} />)}
    {ends.map(({ s, k, y, ly }) => <g key={s.name}><circle cx={X(k)} cy={y} r="4" fill={s.color} className="ln-dot" /><text x={X(k) + 10} y={ly + 4} className="ln-name">{s.name}</text></g>)}
    {at != null && series.map((s) => ok(s.data[at]) && <circle key={s.name} cx={X(at)} cy={Y(s.data[at])} r="4.5" fill={s.color} className="ln-dot" />)}
  </svg><div className="ln-read" aria-hidden={at == null}>{at == null ? <span>Pasa por el gráfico para leer cada fecha.</span> : <><b>{x[at]}</b>{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name} <b>{ok(s.data[at]) ? format(s.data[at]) : "—"}</b></span>)}</>}</div></div>;
}

// Histograma en forma de cordillera: relieve suave para el conjunto, marcas con nombre para empresas concretas.
export function Relief({ h, format, marks = [], picked, onPick, height = 210 }) {
  const [box, W] = useWidth(), B = height - 28, T = 46, n = h.bins.length, w = W / n, Y = (v) => B - (v / h.max) * (B - T), pts = h.bins.map((v, k) => [(k + 0.5) * w, Y(v)]);
  const line = [[0, B], ...pts, [W, B]].map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L"), sorted = [...marks].sort((a, b) => a.x - b.x); const lanes = [-1e9, -1e9, -1e9];
  return <div className="rl" ref={box}><svg viewBox={`0 0 ${W} ${height}`} role="group" aria-label="Distribución de la métrica">
    <path d={"M" + line + "Z"} className="rl-land" />{picked != null && <rect x={picked * w} width={w} y={T} height={B - T} className="rl-pick" />}
    <line x1={h.pos(h.q(0.5)) * W} x2={h.pos(h.q(0.5)) * W} y1={T - 6} y2={B} className="rl-mid" /><line x1="0" x2={W} y1={B} y2={B} className="ln-grid base" />
    {(W < 420 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((p) => <text key={p} x={p * W} y={height - 8} textAnchor={p === 0 ? "start" : p === 1 ? "end" : "middle"}>{format(h.at(p))}</text>)}
    {onPick && h.bins.map((v, k) => <rect key={k} x={k * w} width={w} y={T - 10} height={B - T + 10} className="rl-hit" onClick={() => onPick(k)}><title>{`${format(h.at(k / n))} a ${format(h.at((k + 1) / n))}: ${v.toLocaleString("es")} empresas`}</title></rect>)}
    {sorted.map((m) => { const x = h.pos(m.x) * W, size = m.label.length * 7.4 + 10; let lane = lanes.findIndex((e) => x - size / 2 > e); if (lane < 0) lane = 2; lanes[lane] = x + size / 2; const y = 12 + lane * 14; return <g key={m.label} className="rl-mark"><line x1={x} x2={x} y1={y + 4} y2={B} /><circle cx={x} cy={B} r="4" /><text x={Math.min(W - size / 2, Math.max(size / 2, x))} y={y} textAnchor="middle">{m.label}</text></g>; })}
  </svg></div>;
}
