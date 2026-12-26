// Reglas comunes para leer un ratio, tanto al filtrar como al puntuar.
import { percentileRanks } from "./model.js";

// En estos ratios un valor negativo no significa "barato" ni "sano": sale de pérdidas, de utilidades que caen o de un
// patrimonio negativo. EV/ventas y EV/utilidad bruta no están aquí: ahí un negativo indica más caja que precio y sí es informativo.
export const NEEDS_POSITIVE = new Set(["peg", "pe", "pfcf", "ps", "pb", "de", "ev_ebitda", "payout"]);
export const meaningless = (id, x) => x < 0 && NEEDS_POSITIVE.has(id);

// Dirección usada al puntuar cuando el catálogo marca la métrica como neutral. Solo el modelo de Mayer pondera el payout,
// y lo que busca es que la empresa reinvierta: menos payout es mejor.
export const SCORE_DIRECTION = { payout: -1 };
export const directionOf = (D, id) => SCORE_DIRECTION[id] ?? D.dirs[id] ?? 1;

export function rankColumn(D, id) {
  const col = D.cols[id];
  return percentileRanks(NEEDS_POSITIVE.has(id) ? Array.from(col, (x) => (x < 0 ? null : x)) : col, directionOf(D, id));
}
