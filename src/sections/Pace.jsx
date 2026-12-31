import React from "react";
import { paceOf } from "./pace.js";
const ok = Number.isFinite, pc = (y) => { const x = Math.round(1000 * y) / 1000; return (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(100 * x).toFixed(1).replace(".", ",") + " %"; };
export default function Pace({ snap, theories, spy }) {
  const rows = paceOf(snap, theories); if (!rows.length) return <p>Todavía no hay registros con valoración completa.</p>;
  const all = rows.flatMap((r) => [r.now, r.plan]).concat(ok(spy) ? [spy] : [], [0]), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.08 || 0.01, X = (v) => (100 * (v - lo + pad)) / (hi - lo + 2 * pad), ahead = rows.filter((r) => r.now >= r.plan).length;
  return <><div className="pa">{rows.map((r) => <div key={r.id} className="pa-row"><span>{r.name}</span><div className="pa-track"><em className="pa-zero" style={{ left: X(0) + "%" }} />{ok(spy) && <em className="pa-spy" style={{ left: X(spy) + "%" }} />}<i className={r.now >= r.plan ? "good" : "bad"} style={{ left: X(Math.min(r.now, r.plan)) + "%", width: Math.abs(X(r.now) - X(r.plan)) + "%" }} /><u style={{ left: X(r.plan) + "%" }} title={"Previsto " + pc(r.plan)} /><s className={r.now >= r.plan ? "good" : "bad"} style={{ left: X(r.now) + "%" }} title={"Real " + pc(r.now)} /></div><b>{pc(r.now)}<small>previsto {pc(r.plan)}</small></b></div>)}</div>
    <div className="pa-key"><span><s className="good" />Va así</span><span><u />Ritmo previsto</span>{ok(spy) && <span><em />SPY, {pc(spy)}</span>}</div>
    <p>{ahead} de {rows.length} van al ritmo que proyectaron o por delante. Con {snap.days} días de un plazo de {snap.horizon} años, la diferencia todavía es ruido: sirve para vigilar, no para concluir.</p></>;
}
