import React, { useEffect, useRef, useState } from "react";
import "./journal.css";
import { useJournal, saveEntry, readPrice, gapTo, makeBackup, restoreBackup, MAX_NOTE, MAX_BACKUP } from "../journal.js";
import { money } from "../format.js";
import { avColor } from "./Screener.jsx";
import { useInvestor, addPosition, removePosition, addAlert, removeAlert } from "../investor/store.js";
import "../sections/sections.css";

// Nota y precio de compra: en la ficha se escriben, en Mi panel se ven juntos y ordenados por cercanía.
const write = (x) => (x == null ? "" : String(x).replace(".", ","));
const pct = (x) => Math.abs(x).toLocaleString("es", { maximumFractionDigits: Math.abs(x) < 10 ? 1 : 0 }) + " %";

// La posición y el aviso de esta empresa, sin salir de la ficha
function Own({ sym, price, cur, target }) {
  const s = useInvestor(), pos = s.positions.find((p) => p.sym === sym), alert = s.alerts.find((a) => a.sym === sym && a.kind === "below"), [qty, setQty] = useState(""), [cost, setCost] = useState(""), q = readPrice(qty);
  return <div className="jr-own">
    <span>{pos ? <>Tienes <b>{pos.qty.toLocaleString("es", { maximumFractionDigits: 4 })} acciones</b>{pos.cost && price > 0 ? <>, {price >= pos.cost ? "ganas" : "pierdes"} <b className={price >= pos.cost ? "good" : "bad"}>{pct(100 * (price / pos.cost - 1))}</b> sin dividendos</> : ""}.</> : "¿Ya la tienes?"}</span>
    {pos ? <button className="btn small" onClick={() => removePosition(sym)}>Quitar posición</button> : <form style={{ display: "contents" }} onSubmit={(e) => { e.preventDefault(); if (q) addPosition({ sym, qty: q, cost: readPrice(cost) }); setQty(""); setCost(""); }}><input inputMode="decimal" aria-label="Acciones que tienes" placeholder="Acciones" value={qty} onChange={(e) => setQty(e.target.value)} /><input inputMode="decimal" aria-label="Precio al que compraste" placeholder={"Compra, " + cur} value={cost} onChange={(e) => setCost(e.target.value)} /><button className="btn small" disabled={!q}>Guardar posición</button></form>}
    {alert ? <button className="btn small on" aria-pressed="true" onClick={() => removeAlert(alert.id)}>Aviso en {money(alert.value, cur)} ✕</button> : <button className="btn small" disabled={!target} title={target ? "" : "Escribe antes tu precio de compra"} onClick={() => addAlert(sym, "below", target)}>Avisarme en mi precio</button>}
  </div>;
}

export function JournalBox({ sym, price, cur }) {
  const all = useJournal(), saved = all.get(sym), [text, setText] = useState(() => write(saved?.price)), [note, setNote] = useState(saved?.note ?? ""), typing = useRef(false);
  // otra pestaña o una copia restaurada cambió la anotación
  useEffect(() => { if (typing.current) { typing.current = false; return; } setText(write(saved?.price)); setNote(saved?.note ?? ""); }, [saved]);
  const target = readPrice(text), gap = gapTo(price, target), bad = text.trim() && !target;
  const put = (patch) => { typing.current = true; saveEntry(sym, patch); };
  return (
    <section className="ov-card jr" aria-label="Mis anotaciones">
      <div className="jr-price"><label htmlFor="jr-price">Mi precio de compra</label>
        <span><input id="jr-price" inputMode="decimal" autoComplete="off" maxLength={18} value={text} placeholder="Sin definir" aria-invalid={!!bad} onChange={(e) => { setText(e.target.value); put({ price: readPrice(e.target.value) }); }} />{cur}</span>
        <p role="status">{bad ? "Escribe solo un número." : !target ? "Te mostraré cuánto le falta." : !Number.isFinite(gap) ? "No hay precio actual para comparar." : gap <= 0 ? <b className="good">Ya cotiza en tu precio o por debajo.</b> : <>Tendría que bajar <b>{pct(100 * (1 - target / price))}</b>.</>}</p></div>
      <div className="jr-note"><label htmlFor="jr-note">Mi nota</label>
        <textarea id="jr-note" rows={3} maxLength={MAX_NOTE} value={note} placeholder="Por qué me interesa y qué me haría cambiar de opinión" onChange={(e) => { setNote(e.target.value); put({ note: e.target.value }); }} />
        <p>{saved?.at ? `Guardado el ${new Date(saved.at).toLocaleDateString("es", { day: "numeric", month: "long" })}, solo en este navegador.` : "Se guarda solo, en este navegador."}</p></div>
      <Own sym={sym} price={price} cur={cur} target={target} />
    </section>
  );
}

export function JournalCard({ D, ready, bySym, onOpen }) {
  const all = useJournal(), [n, setN] = useState(6);
  if (!all.size) return null;
  const rows = [...all].map(([sym, e]) => { const i = bySym.get(sym), now = ready && i != null ? D.cols.price[i] : NaN; return { sym, i, ...e, now, gap: gapTo(now, e.price) }; })
    .sort((a, b) => (Number.isFinite(a.gap) ? a.gap : 1e9) - (Number.isFinite(b.gap) ? b.gap : 1e9) || b.at - a.at);
  return (
    <section className="hm-card jr-card"><h3>Mis precios y notas</h3>
      <ul>{rows.slice(0, n).map(({ sym, i, note, price, now, gap }) => { const t = i == null ? sym.split(":").pop() : D.ticker[i]; return (
        <li key={sym} className={gap <= 0 ? "hit" : ""}><button disabled={i == null} onClick={() => onOpen(i)}>
          <span className="av" style={{ background: avColor(t) }}>{t.slice(0, 2)}</span>
          <span className="jr-co"><b>{t}</b><small>{i == null ? "Ya no está en los datos" : D.name[i]}</small></span>
          <span className="jr-gap">{price ? <><b>{!Number.isFinite(gap) ? "Sin precio actual" : gap <= 0 ? "En tu precio" : `Falta ${pct(100 * (1 - price / now))}`}</b><small>{Number.isFinite(now) ? money(now, D.cur[i]) + " hoy, " : ""}{money(price, i == null ? "" : D.cur[i])} tu precio</small></> : <small>Sin precio de compra</small>}</span>
          <span className="jr-text">{note || "Sin nota"}</span></button></li>); })}</ul>
      {rows.length > n && <button className="hm-show" onClick={() => setN(n + 20)}>Mostrar más ({rows.length - n})</button>}
    </section>
  );
}

export function Backup() {
  const file = useRef(null), [say, setSay] = useState("");
  const save = () => {
    const url = URL.createObjectURL(new Blob([makeBackup()], { type: "application/json" })), a = document.createElement("a");
    a.href = url; a.download = `asymmetric-copia-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); setSay("Copia guardada en tus descargas.");
  };
  const load = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    const r = f.size > MAX_BACKUP ? null : restoreBackup(await f.text().catch(() => ""));
    setSay(!r ? "Ese archivo no es una copia de Asymmetric. No cambié nada." : `Listo: sumé la copia a lo que ya tenías, con ${r.notes} ${r.notes === 1 ? "anotación" : "anotaciones"}${r.positions ? ` y ${r.positions} ${r.positions === 1 ? "posición" : "posiciones"}` : ""}.${r.skipped ? ` No cupieron ${r.skipped} listas.` : ""}`);
  };
  return (
    <section className="hm-card jr-backup"><div><h3>Copia de seguridad</h3><p>Tus listas, posiciones, avisos, notas y precios viven solo en este navegador. Guarda una copia para no perderlos o para llevarlos a otro equipo.</p>{say && <p role="status"><b>{say}</b></p>}</div>
      <div><button className="btn" onClick={save}>Guardar copia</button><button className="btn" onClick={() => file.current.click()}>Restaurar</button><input ref={file} type="file" accept="application/json,.json" hidden onChange={load} aria-label="Archivo de copia" /></div></section>
  );
}
