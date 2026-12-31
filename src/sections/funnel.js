// Embudo del universo a la cartera. Cada paso aplica una sola condición sobre los que quedan, con los filtros vigentes.
import { confidenceAll, passesFilters } from "../engine.js";
import { fmtUsd } from "../format.js";
const usd = (x) => fmtUsd(x);
export const STEPS = [
  { id: "all", name: "Todo el universo", text: (F, m) => `${m.exchanges.length} bolsas de ${m.countries.length} países`, why: () => "" },
  { id: "common", name: "Acciones comunes", text: () => "sin preferentes, fondos ni duplicados", test: (D, R, F, i) => !F.commonOnly || !!D.common[i], why: () => "No es la acción común principal de la empresa." },
  { id: "size", name: "Tamaño suficiente", text: (F) => `desde ${usd(F.mcapMin || 0)}${F.mcapMax ? " hasta " + usd(F.mcapMax) : ""}`, test: (D, R, F, i) => D.cols.mcap[i] > 0 && !(F.mcapMin && D.cols.mcap[i] < F.mcapMin) && !(F.mcapMax && D.cols.mcap[i] > F.mcapMax), why: (D, R, F, i) => `Vale ${usd(D.cols.mcap[i])}.` },
  { id: "liquid", name: "Se puede comprar y vender", text: (F) => `al menos ${usd(F.liqMin || 0)} negociados al día`, test: (D, R, F, i) => !F.liqMin || D.cols.liq_usd[i] >= F.liqMin, why: (D, R, F, i) => (Number.isFinite(D.cols.liq_usd[i]) ? `Negocia ${usd(D.cols.liq_usd[i])} al día.` : "No hay dato de volumen.") },
  { id: "sales", name: "Tiene ventas", text: () => "más de un millón de dólares al año", test: (D, R, F, i) => !F.requireRevenue || D.cols.revenue[i] > 1e6, why: () => "Aún no vende, o falta el dato." },
  { id: "data", name: "Datos íntegros", text: (F) => `integridad de ${Math.round(100 * (F.confMin || 0))} sobre 100 o más`, test: (D, R, F, i) => !F.confMin || confidenceAll(D)[i] >= F.confMin, why: (D, R, F, i) => `Su integridad es ${Math.round(100 * confidenceAll(D)[i])} de 100.` },
  { id: "sane", name: "Proyección válida", text: () => "sin alertas de balance ni cifras atípicas", test: (D, R, F, i) => !R.flagged[i] && Number.isFinite(R.E[i]), why: (D, R, F, i) => (R.flagged[i] ? "Está en revisión: su ficha explica la alerta." : "El modelo no puede proyectarla con estos datos.") },
  { id: "rank", name: "En el ranking", text: () => "tus filtros de sector, país y métricas", test: (D, R, F, i) => passesFilters(D, i, { ...F, search: "" }), why: () => "La deja fuera uno de tus filtros de sector, país, bolsa o métrica." },
  { id: "pick", name: "En la cartera", text: () => "las primeras, con tope por industria", why: () => "Está en el ranking, pero no entre las primeras o su industria ya está completa." },
];
export function funnel(D, R, F, ranked, picks) {
  const left = new Array(STEPS.length).fill(0), tests = STEPS.slice(1, 8);
  const stopOf = (i) => { for (let k = 0; k < tests.length; k++) if (!tests[k].test(D, R, F, i)) return k + 1; return 8; };
  for (let i = 0; i < D.n; i++) { const s = stopOf(i); for (let k = 0; k < s; k++) left[k]++; }
  left[8] = picks;
  return { rows: STEPS.map((s, k) => ({ id: s.id, n: left[k] })), ranked, stopOf: (i, inRank, inPick) => (inPick ? STEPS.length : stopOf(i)) };
}
