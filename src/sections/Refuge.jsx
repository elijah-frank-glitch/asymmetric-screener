import React, { useState } from "react";
import { Panel } from "../vista/Vista.jsx";
import "./sections.css";
import { Lines } from "../vista/Charts.jsx";
import { ALERTS, setInvestor, addAlert, removeAlert } from "../investor/store.js";
import { goalRate, futureValue } from "../investor/risk.js";
import { readPrice } from "../journal.js";
import { fmtUsd, money } from "../format.js";
import TopSearch from "../components/TopSearch.jsx";
import { pc, tone } from "./Positions.jsx";
const ok = Number.isFinite, date = (s) => new Date(s).toLocaleDateString("es", { day: "numeric", month: "long" }), UNIT = { price: (D, i) => (i >= 0 ? D.cur[i] : ""), score: () => "de 100", pct: () => "%", days: () => "días" };

function Alerts({ D, meta, vigil, setSel }) {
  const [i, setI] = useState(null), [kind, setKind] = useState("below"), [v, setV] = useState(""), value = readPrice(v);
  const save = (e) => { e.preventDefault(); if (i == null || !value) return; addAlert(D.sym[i], kind, value); setI(null); setV(""); };
  return <><form className="ps-form" onSubmit={save}>{i == null ? <TopSearch id="alert-hits" D={D} meta={meta} onOpen={setI} label="Empresa del aviso" placeholder="Empresa o símbolo…" /> : <button type="button" className="ps-chosen" onClick={() => setI(null)}><b>{D.ticker[i]}</b> {D.name[i]} <span aria-hidden="true">✕</span></button>}
      <label><span>Avisar cuando</span><select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(ALERTS).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}</select></label><label><span>Valor, {UNIT[ALERTS[kind].unit](D, i ?? -1) || "su moneda"}</span><input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder={i != null && ALERTS[kind].unit === "price" ? String(D.cols.price?.[i] ?? "") : ""} /></label><button className="btn primary" disabled={i == null || !value}>Crear aviso</button></form>
    {vigil.alerts.length ? <ul className="vg">{vigil.alerts.map((a) => <li key={a.id} className={a.hit ? "hit" : ""}><span className="vg-dot" aria-hidden="true">{a.hit ? "●" : "○"}</span><button className="vg-co" disabled={a.i < 0} onClick={() => setSel(a.i)}><b>{a.i >= 0 ? D.ticker[a.i] : a.sym}</b></button><span>{ALERTS[a.kind].label} {a.value.toLocaleString("es")} {UNIT[ALERTS[a.kind].unit](D, a.i)}</span><em>{a.hit ? "Se cumple" : ok(a.gap) ? "A " + pc(Math.abs(a.gap), 1) : "En espera"}{ok(a.now) && <small>ahora {a.now.toLocaleString("es", { maximumFractionDigits: 2 })}</small>}</em><button className="ps-x" aria-label="Borrar aviso" onClick={() => removeAlert(a.id)}>✕</button></li>)}</ul> : <p>Sin avisos todavía. Se revisan cada vez que abres la página, con el último corte de datos. No llegan al teléfono.</p>}</>;
}
function Changes({ D, vigil, setSel }) {
  const rows = vigil.changes.filter((c) => vigil.at.has(c.sym)).slice(0, 10);
  if (!vigil.since) return <p>En tu próxima visita con datos nuevos verás aquí qué cambió en las empresas que sigues o tienes. Este corte ya quedó guardado como punto de partida.</p>;
  return rows.length ? <><p>Desde el corte del {date(vigil.since)}.</p><div className="ps-scroll"><table className="ps-table"><thead><tr><th>Empresa</th><th>Precio</th><th>Cambio</th><th>Score</th></tr></thead><tbody>{rows.map((c) => { const i = vigil.at.get(c.sym); return <tr key={c.sym}><td><button className="ps-co" onClick={() => setSel(i)}><span><b>{D.ticker[i]}</b><small>{D.name[i]}</small></span></button></td><td>{money(D.cols.price?.[i], D.cur[i])}</td><td className={tone(c.dp)}>{pc(c.dp, 1, true)}</td><td className={tone(c.ds)}>{ok(c.ds) ? (c.ds > 0 ? "+" : c.ds < 0 ? "−" : "") + Math.abs(c.ds).toFixed(0) : "—"}</td></tr>; })}</tbody></table></div></> : <p>Nada cambió desde el {date(vigil.since)}.</p>;
}
function Goal({ investor, book }) {
  const g = investor.goal, set = (k) => (e) => setInvestor((s) => ({ goal: { ...s.goal, [k]: Math.max(0, Number(e.target.value) || 0) } })), [guess, setGuess] = useState(7), r = goalRate(g), n = Math.max(1, Math.round(g.years)), curve = (rate) => Array.from({ length: n + 1 }, (_, y) => (y ? futureValue(rate, { ...g, years: y }) : g.start)), end = futureValue(guess / 100, g);
  return <div className="gl"><div className="gl-in">{[["start", "Empiezo con, USD"], ["monthly", "Aporto al mes, USD"], ["target", "Quiero llegar a, USD"], ["years", "En años"]].map(([k, l]) => <label key={k}><span>{l}</span><input type="number" min="0" step={k === "years" ? 1 : 100} value={g[k]} onChange={set(k)} /></label>)}{book && <button className="btn small" onClick={() => setInvestor((s) => ({ goal: { ...s.goal, start: Math.round(book.total) } }))}>Usar el valor de mi cartera</button>}
      <label><span>Rendimiento supuesto <b>{guess} % anual</b></span><input type="range" min="0" max="25" step="0.5" value={guess} onChange={(e) => setGuess(+e.target.value)} /></label></div>
    <div><p className="gl-big">{r == null ? "Escribe una meta y un plazo." : r === Infinity ? "Haría falta más de 1.000 % anual." : r <= 0 ? <>Llegas solo con lo que aportas.</> : <>Necesitas <b>{(100 * r).toLocaleString("es", { maximumFractionDigits: 1 })} % anual</b> durante {n} años.</>}</p>
      <Lines label="Camino hasta la meta" x={Array.from({ length: n + 1 }, (_, y) => (y ? "año " + y : "hoy"))} base={g.target} format={fmtUsd} series={[...(r > 0 && r < 10 ? [{ name: "Para llegar", color: "var(--accent)", data: curve(r) }] : []), { name: `Al ${guess} %`, color: "var(--exp)", data: curve(guess / 100), dash: "5 4" }]} />
      <p>Al {guess} % anual tendrías {fmtUsd(end)}, {end >= g.target ? "suficiente para la meta" : `${fmtUsd(g.target - end)} menos que la meta`}. De eso, {fmtUsd(g.start + 12 * g.monthly * n)} serían tus aportes. Es aritmética: no descuenta inflación, impuestos ni comisiones, y nadie garantiza un rendimiento.</p></div></div>;
}
export default function Refuge({ D, meta, vigil, book, setSel }) {
  return <><div className="ps-two"><Panel id="home.alerts" title="Vigía" note={vigil.alerts.length ? `${vigil.hits} de ${vigil.alerts.length} se cumplen` : ""}><Alerts D={D} meta={meta} vigil={vigil} setSel={setSel} /></Panel><Panel id="home.since" title="Desde tu última visita"><Changes D={D} vigil={vigil} setSel={setSel} /></Panel></div>
    <Panel id="home.goal" title="Mi meta" note={vigil.investor.goal.target ? fmtUsd(vigil.investor.goal.target) + " en " + vigil.investor.goal.years + " años" : ""} open={false}><Goal investor={vigil.investor} book={book} /></Panel></>;
}
