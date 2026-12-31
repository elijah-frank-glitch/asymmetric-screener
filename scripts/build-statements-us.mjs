// Estados financieros anuales completos de las empresas de EE. UU., a partir de los cortes de la SEC que ya están en el disco
// (data/backtest/raw/, ver scripts/backtest/fetch-sec.mjs). No descarga nada.
// Salida: data/statements-us.json.gz → { rows: { "NASDAQ:NVDA": [último ejercicio, { id: [valores del más reciente al más antiguo] }] } }, en dólares.
// Cada empresa se comprueba contra la historia anual de TradingView: si la utilidad neta no coincide año a año, no se incluye.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { US_IDS } from "../src/statements.js";

const root = new URL("../", import.meta.url), raw = new URL("data/backtest/raw/", root), LAST = 2025, KEEP = 12;
// para cada línea, los conceptos XBRL por orden de preferencia; I = saldo a fin de año, D = suma del ejercicio
const LINES = {
  rev: ["D", "Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "SalesRevenueNet"], cogs: ["D", "CostOfRevenue", "CostOfGoodsAndServicesSold"], gp: ["D", "GrossProfit"], rd: ["D", "ResearchAndDevelopmentExpense"], oi: ["D", "OperatingIncomeLoss"],
  da: ["D", "DepreciationDepletionAndAmortization", "DepreciationAndAmortization"], int: ["D", "InterestExpense"], ni: ["D", "NetIncomeLoss"], sh: ["D", "WeightedAverageNumberOfDilutedSharesOutstanding"],
  cash: ["I", "CashAndCashEquivalentsAtCarryingValue"], inv: ["I", "InventoryNet"], ca: ["I", "AssetsCurrent"], gw: ["I", "Goodwill"], as: ["I", "Assets"], cl: ["I", "LiabilitiesCurrent"], ltd: ["I", "LongTermDebtNoncurrent", "LongTermDebt"], li: ["I", "Liabilities"], re: ["I", "RetainedEarningsAccumulatedDeficit"], eq: ["I", "StockholdersEquity"],
  cfo: ["D", "NetCashProvidedByUsedInOperatingActivities"], cx: ["D", "PaymentsToAcquirePropertyPlantAndEquipment"], div: ["D", "PaymentsOfDividends", "PaymentsOfDividendsCommonStock"], bb: ["D", "PaymentsForRepurchaseOfCommonStock"],
};
if (US_IDS.some((id) => !LINES[id])) throw new Error("Línea sin concepto de la SEC");
const cut = {}; const read = (c, y, kind) => { const k = `${c}_CY${y}${kind === "I" ? "Q4I" : ""}.json`; return (cut[k] ??= existsSync(new URL(k, raw)) ? JSON.parse(readFileSync(new URL(k, raw))) : {}); };
const uni = JSON.parse(readFileSync(new URL("data/universe.json", root))), annual = JSON.parse(gunzipSync(readFileSync(new URL("data/annual.json.gz", root)))).rows;
const clean = (t) => String(t).toUpperCase().replace(/[.\-/]/g, ""), cik = new Map(JSON.parse(readFileSync(new URL("tickers.json", raw))).data.map(([c, , t]) => [clean(t), c]));
const ok = Number.isFinite, short = (x) => (ok(x) ? Number(x.toPrecision(4)) : null), rows = {}; let seen = 0, off = 0;
for (const [sym] of uni.rows) {
  if (!/^(NASDAQ|NYSE|AMEX):/.test(sym)) continue; const id = cik.get(clean(sym.split(":")[1])), tv = annual[sym]; if (!id || !tv) continue; seen++;
  const row = {};
  for (const line of US_IDS) { const [kind, ...names] = LINES[line]; const a = Array.from({ length: KEEP }, (_, k) => { for (const c of names) { const v = read(c, LAST - k, kind)[id]?.[0]; if (ok(v)) return short(v); } return null; }); while (a.length && a.at(-1) == null) a.pop(); if (a.length) row[line] = a; }
  // misma empresa y mismos ejercicios: la utilidad neta debe coincidir en casi todos los años comunes. Quien cierra a mitad de año
  // puede llevar la etiqueta del ejercicio corrida uno: se prueba también con ese desfase.
  const [last, , ni] = tv, fit = [0, 1, -1].map((shift) => { const pairs = (row.ni ?? []).map((x, k) => [x, ni[last - (LAST + shift - k)]]).filter(([a, b]) => ok(a) && ok(b)); return { shift, n: pairs.length, share: pairs.filter(([a, b]) => Math.abs(a - b) <= 0.03 * Math.max(Math.abs(a), Math.abs(b), 1)).length / (pairs.length || 1) }; }).sort((a, b) => b.share - a.share)[0];
  if (fit.n < 2 || fit.share < 0.6) { off++; continue; }
  rows[sym] = [LAST + fit.shift, row];
}
const gz = gzipSync(JSON.stringify({ rows }), { level: 9 }); writeFileSync(new URL("data/statements-us.json.gz", root), gz);
console.log(`OK estados EE. UU.: ${Object.keys(rows).length} de ${seen} empresas (${off} no coinciden con la otra fuente), ${(gz.length / 1e6).toFixed(1)} MB`);
