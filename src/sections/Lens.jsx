import React, { useMemo } from "react";
import { portfolioDistribution } from "../model.js";
import { RF_ANNUAL } from "../calcore.js";
import { fmtX } from "../format.js";
const pc = (x) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(100 * x).toFixed(1).replace(".", ",") + " pts";
// La cordada: qué cambia si una de las empresas se suelta y su dinero queda en efectivo.
export default function Lens({ D, portfolio, H, setSel }) {
  const { picks, w, dist } = portfolio;
  const rows = useMemo(() => { if (picks.length < 2) return []; const cash = (1 + RF_ANNUAL) ** H, run = (v) => portfolioDistribution(picks, v, 4000, undefined, cash), all = run(w); return picks.map((p, k) => { const d = run(w.map((x, j) => (j === k ? 0 : x))); return { p, w: w[k], med: d.median - all.median, loss: d.pLoss - all.pLoss, low: d.p10 - all.p10 }; }).filter((r) => r.w > 0.001).sort((a, b) => a.med - b.med); }, [picks, w, H]);
  if (!rows.length) return <p>Hacen falta al menos dos empresas.</p>;
  return <><p>Se quita una empresa cada vez, su dinero pasa a efectivo y se repite la simulación. Arriba, la que más sostiene el resultado central, hoy de {fmtX(dist.median)}.</p>
    <div className="ps-scroll"><table className="ps-table"><thead><tr><th>Si sueltas</th><th>Peso</th><th>Mediana</th><th>Peor 10 %</th><th>Riesgo de perder</th></tr></thead><tbody>{rows.map((r) => <tr key={r.p.i}><td><button className="ps-co" onClick={() => setSel(r.p.i)}><span><b>{D.ticker[r.p.i]}</b><small>{D.name[r.p.i]}</small></span></button></td><td>{Math.round(100 * r.w)} %</td><td className={r.med < 0 ? "bad" : "good"}>{(r.med > 0 ? "+" : "−") + fmtX(Math.abs(r.med))}</td><td className={r.low < 0 ? "bad" : "good"}>{(r.low > 0 ? "+" : "−") + fmtX(Math.abs(r.low))}</td><td>{pc(r.loss)}</td></tr>)}</tbody></table></div>
    <p className="fine">Usa los mismos supuestos que la simulación de arriba, sin calibrar para el modelo adaptativo.</p></>;
}
