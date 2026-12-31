import React, { useMemo, useState } from "react";
import { funnel, STEPS } from "./funnel.js";
import { fmtUsd, fmtX } from "../format.js";
import TopSearch from "../components/TopSearch.jsx";
const nf = (x) => x.toLocaleString("es", { useGrouping: "always" });
// La ruta: cuántas empresas quedan en cada campamento y dónde se detuvo la que elijas.
export default function Route({ D, R, meta, settings, ranked, rankPos, portfolio, setSel }) {
  const [i, setI] = useState(null), F = settings.filters, f = useMemo(() => funnel(D, R, F, ranked.length, portfolio?.picks.length ?? 0), [D, R, F, ranked, portfolio]), stop = i == null ? null : f.stopOf(i, rankPos[i] >= 0, portfolio?.picks.some((p) => p.i === i));
  const max = f.rows[0].n, W = (n) => Math.max(1.2, 100 * (Math.log(n + 1) / Math.log(max + 1)));
  return <div className="rt">
    <div className="rt-pick">{i == null ? <TopSearch id="route-hits" D={D} meta={meta} onOpen={setI} label="Empresa para seguir por la ruta" placeholder="Sigue a una empresa: NVDA, Coca-Cola…" /> : <button className="ps-chosen" onClick={() => setI(null)}><b>{D.ticker[i]}</b> {D.name[i]} <span aria-hidden="true">✕</span></button>}<span>{i == null ? "Elige una para ver hasta dónde llega y por qué se queda." : stop >= f.rows.length ? "Llega a la cumbre: está en la cartera del modelo." : <>No pasa de «{STEPS[stop].name}». {STEPS[stop].why(D, R, F, i)}</>}</span></div>
    <ol className="rt-list">{f.rows.map((r, k) => { const st = stop == null ? "" : k < stop ? "ok" : k === stop ? "stop" : "no"; return <li key={r.id} className={st}><span className="rt-name">{st === "ok" ? "✓ " : st === "stop" ? "✕ " : ""}{STEPS[k].name}<small>{STEPS[k].text(F, meta)}</small></span><span className="rt-bar"><i style={{ width: W(r.n) + "%" }} /></span><b>{nf(r.n)}<small>{k && f.rows[k - 1].n !== r.n ? "−" + nf(f.rows[k - 1].n - r.n) : ""}</small></b></li>; })}</ol>
    {i != null && Number.isFinite(R.E[i]) && <div className="rt-out"><dl>{[["Tamaño", fmtUsd(D.cols.mcap[i])], ["Caso bajista", fmtX(R.bear[i])], ["Caso base", fmtX(R.base[i])], ["Caso alcista", fmtX(R.bull[i])], ["Valor esperado", fmtX(R.E[i])], ["Score", Math.round(100 * R.score[i])], ["Puesto", rankPos[i] >= 0 ? "#" + nf(rankPos[i] + 1) : "fuera"]].map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl><button className="btn small" onClick={() => setSel(i)}>Abrir ficha</button></div>}
    <p className="fine">El ancho de cada barra usa escala logarítmica para que se vean los últimos campamentos. Cuentas con tus filtros actuales.</p>
  </div>;
}
