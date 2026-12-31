import React, { useMemo, useState } from "react";
import "./sections.css";
import { useFile } from "../ml/research.js";
import { setInvestor, addPosition, removePosition } from "../investor/store.js";
import { exposure, bookHistory } from "../investor/risk.js";
import { readPrice } from "../journal.js";
import { fmtUsd, money } from "../format.js";
import { countryEs } from "../countries.js";
import TopSearch from "../components/TopSearch.jsx";
import { Panel } from "../vista/Vista.jsx";
import { HBars, Lines } from "../vista/Charts.jsx";
import { positionSize } from "../investor/risk.js";
import { avColor } from "../components/Screener.jsx";

const ok = Number.isFinite, nf = (x, d = 0) => x.toLocaleString("es", { minimumFractionDigits: 0, maximumFractionDigits: d, useGrouping: "always" });
export const pc = (x, d = 0, sign) => (ok(x) ? (x < 0 ? "−" : sign && x > 0 ? "+" : "") + nf(Math.abs(100 * x), d) + " %" : "—"), tone = (x) => (x > 0 ? "good" : x < 0 ? "bad" : "");
const RULE = [["maxPos", "Mayor posición"], ["maxSector", "Mayor sector"], ["maxCountry", "Mayor país"], ["maxFall", "Caída que acepto"]];

export const bookReadouts = ({ book, eff, stress, rules }) => [["Valor", fmtUsd(book.total), book.missing ? `${book.missing} sin precio` : `${book.rows.length} posiciones`], ["Resultado", pc(book.gainPct, 1, true), ok(book.gain) && book.gain ? fmtUsd(book.gain) + ", sin dividendos" : "escribe tus precios de compra", tone(book.gainPct)], ["Diversificación real", nf(eff, 1), "posiciones iguales equivalentes"], ["Peor tormenta", pc(stress[0]?.loss), stress[0]?.name, "bad"], ["Tus reglas", rules.every((r) => r.ok) ? "Se cumplen" : `${rules.filter((r) => !r.ok).length} sin cumplir`, "las que tú escribiste", rules.every((r) => r.ok) ? "good" : "bad"]];

function AddForm({ D, meta }) {
  const [i, setI] = useState(null), [qty, setQty] = useState(""), [cost, setCost] = useState(""), q = readPrice(qty);
  const save = (e) => { e.preventDefault(); if (i == null || !q) return; addPosition({ sym: D.sym[i], qty: q, cost: readPrice(cost) }); setI(null); setQty(""); setCost(""); };
  return <form className="ps-form" onSubmit={save}>{i == null ? <TopSearch id="pos-hits" D={D} meta={meta} onOpen={setI} label="Empresa que tienes" placeholder="Empresa o símbolo…" /> : <button type="button" className="ps-chosen" onClick={() => setI(null)} title="Cambiar de empresa"><b>{D.ticker[i]}</b> {D.name[i]} <span aria-hidden="true">✕</span></button>}
    <label><span>Acciones</span><input inputMode="decimal" value={qty} placeholder="10" onChange={(e) => setQty(e.target.value)} /></label><label><span>Precio de compra{i != null ? ", " + D.cur[i] : ""}</span><input inputMode="decimal" value={cost} placeholder={i != null && D.cols.price?.[i] ? nf(D.cols.price[i], 2) : "opcional"} onChange={(e) => setCost(e.target.value)} /></label>
    <button className="btn primary" disabled={i == null || !q}>Añadir</button></form>;
}

// Cuánto comprar para que, si sale mal, la pérdida sea la que decidiste antes
function Size({ total }) {
  const [v, set] = useState({ capital: String(Math.round(total) || 10000), risk: "1", entry: "", stop: "" }), n = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, readPrice(x)])), r = positionSize({ capital: n.capital, risk: n.risk / 100, entry: n.entry, stop: n.stop ?? 0 }), put = (k) => (e) => set({ ...v, [k]: e.target.value });
  return <div className="ps-calc"><div className="ps-form">{[["capital", "Capital, USD"], ["risk", "Acepto perder, %"], ["entry", "Precio de entrada, USD"], ["stop", "Vendería si baja a, USD"]].map(([k, l]) => <label key={k}><span>{l}</span><input inputMode="decimal" value={v[k]} onChange={put(k)} /></label>)}</div>
    <output>{r ? <><b>{nf(r.qty, r.qty < 100 ? 2 : 0)} acciones</b><br />{fmtUsd(r.amount)}, {pc(r.weight, 1)} del capital. Si sales en ese precio pierdes {fmtUsd(r.lose)}.{r.capped ? " El límite es tu capital." : ""}</> : "Escribe un precio de entrada mayor que el de salida."}</output>
    <p>Es aritmética: en una caída brusca podrías vender más abajo.</p></div>;
}

export default function Positions({ D, R, meta, state, rankPos, portfolio, setSel }) {
  const { investor, book, stress, rules } = state, { data: returns } = useFile("/returns-monthly.json", "2"), [gone, setGone] = useState(null);
  const past = useMemo(() => (book && returns ? bookHistory(D, book.rows, returns) : null), [D, book, returns]);
  const groups = useMemo(() => (book ? [["Sector", exposure(book.rows, (i) => meta.sectorEs[D.sector[i]])], ["País", exposure(book.rows, (i) => countryEs(meta.countries[D.country[i]]))], ["Moneda", exposure(book.rows, (i) => D.cur[i])]] : []), [book, D, meta]);
  const remove = (r) => { removePosition(r.sym); setGone(r); };
  if (!book) return <div className="ps"><section className="ps-empty"><h3>{investor.positions.length ? "Valorando tus posiciones…" : "Pon aquí lo que tienes"}</h3><p>Escribe tus acciones de cualquier país. Verás cuánto dependes de una sola empresa, sector o moneda, qué pasaría en una caída y si cumples tus propias reglas. Todo se queda en este navegador.</p>{!investor.positions.length && <AddForm D={D} meta={meta} />}</section></div>;
  const share = new Set(portfolio?.picks.map((p) => p.i)), outside = book.rows.filter((r) => r.i >= 0 && rankPos[r.i] < 0).length, inside = book.rows.filter((r) => share.has(r.i)).length, start = past && returns ? (() => { const end = returns.end; return Array.from({ length: past.months + 1 }, (_, k) => { const m = end - past.months + k; return new Date(Date.UTC(Math.floor(m / 12), m % 12, 15)).toLocaleDateString("es", { month: "short", year: "2-digit", timeZone: "UTC" }); }); })() : [];
  return <div className="ps">
    <Panel id="pos.list" title="Posiciones" note="Tipo de cambio deducido de los datos; el resultado usa el de hoy">
      <AddForm D={D} meta={meta} />
      {gone && <p className="ps-undo">Quitaste {D.ticker[gone.i] ?? gone.sym}. <button className="btn small" onClick={() => { addPosition(gone, true); setGone(null); }}>Deshacer</button></p>}
      <div className="ps-scroll"><table className="ps-table"><thead><tr><th>Empresa</th><th>Acciones</th><th>Compra</th><th>Precio</th><th>Valor</th><th>Peso</th><th>Resultado</th><th>Score</th><th><span className="sr">Quitar</span></th></tr></thead><tbody>
        {book.rows.map((r) => <tr key={r.sym}><td>{r.i >= 0 ? <button className="ps-co" onClick={() => setSel(r.i)}><i style={{ background: avColor(D.ticker[r.i]) }}>{D.ticker[r.i].slice(0, 2)}</i><span><b>{D.ticker[r.i]}</b><small>{D.name[r.i]}</small></span></button> : <span>{r.sym}<small>ya no está en los datos</small></span>}</td>
          <td>{nf(r.qty, 4)}</td><td>{r.cost ? money(r.cost, "") : "—"}</td><td>{r.i >= 0 ? money(r.price, D.cur[r.i]) : "—"}</td><td>{fmtUsd(r.usd)}</td><td><span className="ps-w"><i style={{ width: Math.min(100, 100 * (r.w || 0)) + "%" }} /></span>{pc(r.w, 1)}</td><td className={tone(r.ret)}>{pc(r.ret, 1, true)}</td><td>{ok(R.score[r.i]) ? Math.round(100 * R.score[r.i]) : "—"}{rankPos[r.i] >= 0 && <small>#{nf(rankPos[r.i] + 1)}</small>}</td><td><button className="ps-x" aria-label={"Quitar " + (D.ticker[r.i] ?? r.sym)} onClick={() => remove(r)}>✕</button></td></tr>)}
      </tbody></table></div>
      <div className="ps-foot"><label>Efectivo, USD <input inputMode="decimal" defaultValue={investor.cash || ""} placeholder="0" onBlur={(e) => setInvestor({ cash: readPrice(e.target.value) ?? 0 })} /></label><span>{inside ? `${inside} también ${inside === 1 ? "está" : "están"} en la cartera del modelo. ` : "Ninguna coincide con la cartera del modelo. "}{outside ? `${outside} no ${outside === 1 ? "pasa" : "pasan"} tus filtros del Screener.` : ""}</span></div>
    </Panel>
    <div className="ps-two">
      <Panel id="pos.storm" title="Tormentas" note="Supuestos, no pronósticos"><HBars label="Pérdida por escenario" format={(v) => pc(v)} rows={stress.map((s) => ({ key: s.id, name: s.name, value: s.loss, tone: s.loss < 0 ? "bad" : "good" }))} />{stress.slice(0, 1).map((s) => <p key={s.id}>En la peor, «{s.name}», perderías cerca de <b>{fmtUsd(-s.loss * book.total)}</b>. {s.note}</p>)}</Panel>
      <Panel id="pos.rules" title="Mis reglas" note="Tú pones el límite"><div className="ps-rules">{RULE.map(([k, l]) => { const r = rules.find((x) => x.id === k); return <div key={k} className={r && !r.ok ? "off" : ""}><label htmlFor={"rule-" + k}>{l}<b>{investor.rules[k]} %</b></label><input id={"rule-" + k} type="range" min="5" max="100" step="5" value={investor.rules[k]} onChange={(e) => setInvestor((s) => ({ rules: { ...s.rules, [k]: +e.target.value } }))} />{r && <small>{r.ok ? "✓ Dentro: " : "Pasa del límite: "}{r.who}, {Math.round(r.value)} %</small>}</div>; })}</div></Panel>
    </div>
    <Panel id="pos.expo" title="De qué dependes"><div className="ps-three">{groups.map(([l, g]) => <div key={l}><h4>{l}</h4><HBars label={l} max={1} format={(v) => pc(v)} rows={g.slice(0, 6).map((x) => ({ name: x.key || "Sin dato", value: x.w }))} /></div>)}</div></Panel>
    <Panel id="pos.size" title="Antes de comprar: cuánto" open={false}><Size total={book.total} /></Panel>
    <Panel id="pos.past" title="Cómo se habría movido" note={past ? `Cubre ${pc(past.covered)} de lo invertido` : ""}>{!past ? <p>{returns ? "Solo hay series mensuales de acciones de EE. UU. y ninguna de las tuyas tiene suficiente historia." : "Cargando series mensuales…"}</p> : <>
      <Lines label="Valor de tu cartera actual en los últimos años" x={start} base={1} format={(v) => nf(v, 2) + "×"} series={[{ name: "Tu cartera", color: "var(--accent)", data: past.book.path }, ...(past.spy ? [{ name: "SPY", color: "var(--exp)", data: past.spy.path, dash: "5 4" }] : [])]} />
      <p>Con tus pesos de hoy mantenidos cada mes, la peor caída habría sido de <b>{pc(-past.book.worst)}</b>{past.spy ? <> frente a {pc(-past.spy.worst)} del SPY</> : null}, y el peor mes, {pc(past.worstMonth, 1)}. {ok(past.corr) && <>La correlación media entre tus acciones es {nf(past.corr, 2)}. </>}Es una mirada atrás con acciones que elegiste hoy, así que se ve mejor de lo que habría sido.</p></>}</Panel>
  </div>;
}
