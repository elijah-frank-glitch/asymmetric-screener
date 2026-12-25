// Reproducible sin red después de npm run backtest:prices y la generación de public/data.
// Ejecutar con node scripts/build-correlations.mjs. Sólo consume las series locales.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { decodeCore } from "../src/corebin.js";
import { MAX_MONTHS, MIN_MONTHS, monthIndex, monthLabel, monthlyReturns } from "../src/correlations.js";

const url = path => new URL("../" + path, import.meta.url);
const read = path => JSON.parse(readFileSync(url(path)));
const meta = read("public/data/meta.json");
const core = decodeCore(readFileSync(url("public/data/" + meta.coreFile)));
const sec = read("data/backtest/raw/tickers.json").data;
const files = new Set(readdirSync(url("data/backtest/prices")));
const venues = {
  Nasdaq: ["NASDAQ"], NYSE: ["NYSE", "AMEX"],
  AMEX: ["AMEX"], "NYSE American": ["AMEX"], "NYSE MKT": ["AMEX"],
};
const exchange = new Map(sec.filter(row => venues[row[3]]).map(row => [row[2], venues[row[3]]]));
const prices = new Map();
const latest = [];
for (const [i, symbol] of core.sym.entries()) {
  const ticker = core.ticker[i].replaceAll(".", "-");
  const venue = symbol.split(":")[0];
  if (!exchange.get(ticker)?.includes(venue) || !files.has(ticker + ".json")) continue;
  if (!core.isin[i] || core.cur[i] !== "USD") continue;
  const data = read("data/backtest/prices/" + ticker + ".json");
  if (!data.a?.length || !data.t?.length) continue;
  prices.set(symbol, [core.isin[i], data]);
  latest.push(monthIndex(new Date(data.t.at(-1) * 1000)));
}
if (!prices.size) throw new Error("No se encontraron precios de las acciones del universo.");
latest.sort((a, b) => a - b);
// Excluir el mes de captura incluso si la actualización de fundamentales es más reciente.
const end = Math.min(monthIndex(new Date(meta.fetchedAt)), latest[Math.floor(latest.length / 2)]) - 1;
const rows = {};
let covered = 0;
for (const [symbol, [isin, data]] of prices) {
  const returns = monthlyReturns(data, end);
  const available = returns.filter(Number.isFinite).length;
  if (!available) continue;
  if (available >= MIN_MONTHS) covered++;
  rows[symbol] = [isin, returns];
}
const spy = files.has("SPY.json") ? monthlyReturns(read("data/backtest/prices/SPY.json"), end) : null;
const out = { version: 1, end, months: MAX_MONTHS, spy, rows };
writeFileSync(url("public/returns-monthly.json"), JSON.stringify(out));
console.log("Yahoo Finance · USD", monthLabel(end - MAX_MONTHS + 1), "–", monthLabel(end),
  "· símbolos con retornos", Object.keys(rows).length, "· al menos", MIN_MONTHS, "meses", covered);
