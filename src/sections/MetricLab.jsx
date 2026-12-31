import React, { useEffect, useMemo, useState } from "react";
import { ensureMetrics } from "../data.js";
import { histogram } from "../terminal/commands.js";
import { fmtMetric } from "../format.js";
import { inHistory, loadHistory } from "../search/history.js";
import { quintiles } from "./quintiles.js";
import { Relief } from "../vista/Charts.jsx";
import { useWatch } from "../watch.js";
import { useInvestor } from "../investor/store.js";
const COMMON = ["fcf_yield", "roic", "rev_g", "gm", "pe", "ps", "de", "perf_1y"], pc = (x) => (Number.isFinite(x) ? Math.round(100 * x) + " %" : "—");

export default function MetricLab({ D, meta, ranked, id, setId, setSel }) {
  const m = meta.catalog.find((x) => x.id === id) ?? meta.catalog[0], [ready, setReady] = useState(""), [bin, setBin] = useState(null), [past, setPast] = useState(null), watch = useWatch(), investor = useInvestor();
  useEffect(() => { let on = true; setBin(null); setPast(null); ensureMetrics(D, [m.id]).then(() => on && setReady(m.id)).catch(() => {}); if (inHistory(m.id)) loadHistory().then((H) => on && setPast(quintiles(H, m.id, 5, 2))).catch(() => on && setPast(false)); return () => { on = false; }; }, [D, m.id]);
  const h = useMemo(() => (ready === m.id && ranked.length ? histogram(D.cols[m.id], ranked, m.id) : null), [ready, m.id, D, ranked]), f = (v) => fmtMetric(v, m.id, m.unit);
  const mine = useMemo(() => { const want = new Set([...investor.positions.map((p) => p.sym), ...watch.lists.flatMap((l) => l.syms)]); if (!want.size) return []; const out = []; for (let i = 0; i < D.n && out.length < 8; i++) if (want.has(D.sym[i])) out.push(i); return out; }, [D, investor.positions, watch.lists]);
  const marks = h ? mine.filter((i) => Number.isFinite(D.cols[m.id][i])).map((i) => ({ x: D.cols[m.id][i], label: D.ticker[i], i })) : [];
  const inside = useMemo(() => { if (!h || bin == null) return []; const a = h.at(bin / h.bins.length), b = h.at((bin + 1) / h.bins.length), last = bin === h.bins.length - 1; return ranked.filter((i) => { const v = D.cols[m.id][i]; return v >= a && (last ? v <= b : v < b); }); }, [h, bin, ranked, D, m.id]);
  return <div className="lab">
    <div className="lab-pick"><select aria-label="Métrica" value={m.id} onChange={(e) => setId(e.target.value)}>{meta.categories.map((c) => <optgroup key={c} label={c}>{meta.catalog.filter((x) => x.cat === c).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>)}</select>
      <div className="chips">{COMMON.map((k) => meta.catalog.find((x) => x.id === k)).filter(Boolean).map((x) => <button key={x.id} className={"chip" + (x.id === m.id ? " on" : "")} aria-pressed={x.id === m.id} onClick={() => setId(x.id)}>{x.label}</button>)}</div></div>
    <p className="lab-desc"><b>{m.label}.</b> {m.desc}</p>
    <div className="lab-grid"><div>
      {!h ? <div className="lab-wait">{ready === m.id ? "Hay muy pocos datos de esta métrica en tu ranking." : "Midiendo…"}</div> : <><Relief h={h} format={f} marks={marks} picked={bin} onPick={(k) => setBin(k === bin ? null : k)} />
        <p className="fine">{h.n.toLocaleString("es")} empresas de tu ranking. La línea punteada es la mediana, {f(h.q(0.5))}. {marks.length ? "Las marcas son empresas que sigues o tienes." : "Cuando sigas empresas, aparecerán marcadas aquí."} Se recorta el 1 % de cada extremo.</p></>}
      {bin != null && inside.length > 0 && <div className="lab-in"><b>{inside.length.toLocaleString("es")} {inside.length === 1 ? "empresa" : "empresas"} en esta ladera</b>{inside.slice(0, 14).map((i) => <button key={i} title={D.name[i]} onClick={() => setSel(i)}>{D.ticker[i]}<small>{f(D.cols[m.id][i])}</small></button>)}</div>}
    </div>
    <div className="lab-past"><h4>¿Sirvió en el pasado?</h4>{!inHistory(m.id) ? <p>No hay historial de esta métrica, así que no se puede comprobar.</p> : past === false ? <p>No se pudo cargar el historial.</p> : !past ? <p>Revisando el archivo…</p> : <>
      <div className="lab-q">{past.rows.map((q, k) => <div key={k}><b>{pc(q.hit)}</b><i style={{ height: Math.max(3, (88 * q.hit) / past.max) + "px" }} /><span>{["Más baja", "Baja", "Media", "Alta", "Más alta"][k]}</span></div>)}</div>
      <p>De cada grupo de acciones de EE. UU. según su {m.label}, cuántas al menos se duplicaron en cinco años. {past.n.toLocaleString("es")} casos. El archivo favorece a las que sobrevivieron.</p></>}</div></div>
  </div>;
}
