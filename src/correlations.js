import { DEFAULT_CORR, simulateScenarios } from "./model.js";

export const MIN_MONTHS = 24;
export const MAX_MONTHS = 60;
export const SIMULATIONS = 6000;
const SCALE = 1e6;

export function monthIndex(date) {
  return 12 * date.getUTCFullYear() + date.getUTCMonth();
}

export function monthLabel(index) {
  return String(index % 12 + 1).padStart(2, "0") + "/" + Math.floor(index / 12);
}

// Un retorno por mes natural, en millonésimas. Nunca saltar un mes sin precio
// ni contar dos veces la observación parcial que Yahoo suele añadir al final.
export function monthlyReturns({ t, a }, end, count = MAX_MONTHS) {
  const closes = new Map();
  for (let i = 0; i < t.length; i++) {
    const month = monthIndex(new Date(t[i] * 1000));
    if (month < end - count || month > end) continue;
    const value = a[i];
    closes.set(month, !closes.has(month) && Number.isFinite(value) && value > 0 ? value : null);
  }
  return Array.from({ length: count }, (_, i) => {
    const m = end - count + 1 + i;
    const from = closes.get(m - 1), to = closes.get(m);
    return from && to ? Math.round((to / from - 1) * SCALE) : null;
  });
}

export function monthlySeries(dataset, symbol, isin, windowSize) {
  const row = dataset?.rows[symbol];
  if (!isin || !row || row[0] !== isin) return null;
  return row[1].slice(-windowSize).map(v => Number.isFinite(v) ? v / SCALE : null);
}

// Pearson estable, acumulando la covarianza sólo en las observaciones compartidas.
export function correlation(a, b, minN = MIN_MONTHS) {
  let n = 0, first = -1, last = -1, meanX = 0, meanY = 0, xx = 0, xy = 0, yy = 0;
  if (a && b && a.length === b.length) {
    for (let i = 0; i < a.length; i++) {
      const x = a[i], y = b[i];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (!n) first = i;
      last = i;
      n++;
      const dx = x - meanX, dy = y - meanY;
      meanX += dx / n;
      meanY += dy / n;
      xx += dx * (x - meanX);
      yy += dy * (y - meanY);
      xy += dx * (y - meanY);
    }
  }
  const r = n >= minN && xx > 0 && yy > 0 ? Math.min(1, Math.max(-1, xy / Math.sqrt(xx * yy))) : null;
  return { r, n, first, last };
}

export function correlationMatrix(series, minN = MIN_MONTHS) {
  const matrix = series.map(() => []);
  const pairs = [];
  for (let i = 0; i < series.length; i++) {
    for (let j = i; j < series.length; j++) {
      const cell = correlation(series[i], series[j], minN);
      matrix[i][j] = matrix[j][i] = cell;
      if (j !== i && cell.r !== null) pairs.push({ i, j, ...cell });
    }
  }
  return { matrix, pairs };
}

// Repetir la misma realización de portfolioDistribution (semilla, cópula,
// muestras y orden), para medir la correlación de los múltiplos resultantes.
export function simulationMatrix(picks) {
  const multiples = simulateScenarios(picks, SIMULATIONS, 999);
  const columns = picks.map((_, i) =>
    Float64Array.from({ length: SIMULATIONS }, (_, k) => multiples[k * picks.length + i])
  );
  return { ...correlationMatrix(columns, SIMULATIONS), columns };
}

// Mismos pesos, efectivo y orden de suma que portfolioDistribution. Los límites
// se aplican por la izquierda, de modo que exactamente 2× cuenta como duplicar.
export const BUCKETS = ["<0,5×", "0,5 a <1×", "1 a <2×", "2 a <5×", "5 a <10×", "≥10×"];
export function simulatedRisk(columns, weights, cashValue) {
  const counts = Array(BUCKETS.length).fill(0);
  const samples = new Float64Array(SIMULATIONS);
  for (let k = 0; k < SIMULATIONS; k++) {
    let total = cashValue;
    for (let i = 0; i < columns.length; i++) total += columns[i][k] * weights[i];
    samples[k] = total;
    counts[total < .5 ? 0 : total < 1 ? 1 : total < 2 ? 2 : total < 5 ? 3 : total < 10 ? 4 : 5]++;
  }
  samples.sort();
  const q = p => samples[Math.floor(p * SIMULATIONS)];
  const tail = samples.subarray(0, Math.floor(.05 * SIMULATIONS));
  return {
    counts,
    low: q(.025),
    high: q(.975),
    worstMean: tail.reduce((s, v) => s + v, 0) / tail.length,
    pLoss: (counts[0] + counts[1]) / SIMULATIONS,
    p2x: (counts[3] + counts[4] + counts[5]) / SIMULATIONS
  };
}

// Dependencia extrema por ordenación conjunta. Utilizar los mismos resultados
// marginales evita atribuir al cambio de dependencia el ruido de otro muestreo.
export function commonShock(columns, weights, cashValue) {
  if (weights.filter(w => w > 1e-6).length < 2) return null;
  const together = columns.map(values => values.slice().sort((a, b) => a - b));
  return simulatedRisk(together, weights, cashValue);
}

export function latentCorrelation(a, b) {
  if (a === b) return 1;
  const has = x => x != null && x >= 0;
  const sameSector = has(a.sec) && a.sec === b.sec;
  if (has(a.ind) && a.ind === b.ind && (sameSector || (!has(a.sec) && !has(b.sec)))) return DEFAULT_CORR.ind;
  return sameSector ? DEFAULT_CORR.sec : DEFAULT_CORR.mkt;
}
