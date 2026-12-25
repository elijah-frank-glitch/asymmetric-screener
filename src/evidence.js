// Intervalo binomial bilateral por inversión de colas. Solo se aplica a las
// pocas carteras por fecha de este backtest, nunca a títulos correlacionados.
function upperLimit(k, n) {
  if (k === n) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 55; i++) {
    const p = (lo + hi) / 2;
    let term = (1 - p) ** n, cdf = term;
    for (let j = 1; j <= k; j++) {
      term *= ((n - j + 1) / j) * (p / (1 - p));
      cdf += term;
    }
    if (cdf > 0.025) lo = p;
    else hi = p;
  }
  return (lo + hi) / 2;
}

export function exact95(k, n) {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n < 1 || k < 0 || k > n) return null;
  return [1 - upperLimit(n - k, n), upperLimit(k, n)];
}

// El panel tiene una selección anual cada 30 de abril. Se agrupan por
// calendario, no por índice de fila, para no alterar las ventanas si hay huecos.
export function cohortEvidence(rows, horizon, key = "top20", multiple = 2) {
  if (!Number.isInteger(horizon) || horizon < 1 || !["top20", "top5"].includes(key)) return null;
  const dated = rows.filter((r) => r?.partial === false && /^\d{4}-04-30$/.test(r.date)).sort((a, b) => a.date.localeCompare(b.date));
  const good = dated.filter((r) => Number.isFinite(r[key]) && Number.isFinite(r.spy) &&
    r.missingTop20 === 0 && r.nRanked >= 20 && r[key] >= -1 && r.spy >= -1);
  if (!good.length || new Set(dated.map((r) => r.date)).size !== dated.length) return null;
  const year = (r) => +r.date.slice(0, 4);
  const first = year(dated[0]);
  const count = (v) => v.filter((r) => r >= multiple - 1).length;
  const groups = Array.from({ length: horizon }, (_, offset) => {
    const group = good.filter((r) => (year(r) - first) % horizon === offset);
    const hits = count(group.map((r) => r[key]));
    return { offset, years: group.map(year), n: group.length, hits, spyHits: count(group.map((r) => r.spy)), ci: exact95(hits, group.length) };
  }).filter((g) => g.n);
  const picks = good.flatMap((r) => r.picks || []).filter((p) => Number.isFinite(p?.ret));
  return {
    n: good.length, excluded: dated.length - good.length, hits: count(good.map((r) => r[key])),
    spyHits: count(good.map((r) => r.spy)), groups, positions: picks.length,
    positionHits: count(picks.map((p) => p.ret)), tickers: new Set(picks.map((p) => p.ticker)).size,
  };
}

export function weightedCagr(picks, horizon) {
  if (!(horizon > 0) || !picks.length || picks.some((p) => !Number.isFinite(p?.weight) || p.weight < 0 ||
      (p.weight > 0 && (!Number.isFinite(p.expCagr) || p.expCagr < -1)))) return null;
  const invested = picks.reduce((n, p) => n + p.weight, 0);
  if (invested <= 0 || invested > 1.001) return null;
  const terminal = picks.reduce((m, p) => m + (p.weight ? p.weight * (1 + p.expCagr) ** horizon : 0), 0);
  return (terminal / invested) ** (1 / horizon) - 1;
}

export function adaptiveSummary(rows, horizon) {
  const complete = rows.filter((r) => [r.top20, r.neutral, r.spy].every(Number.isFinite));
  if (complete.length === 0) return null;
  const avg = (field) => Math.expm1(complete.reduce((s, r) => s + Math.log1p(r[field]), 0) / complete.length / horizon);
  const picks = rows.flatMap((r) => r.picks);
  const observed = picks.filter((p) => Number.isFinite(p.ret));
  const closed = complete.map((r) => ({
    ...r, partial: false, nRanked: r.eligible, missingTop20: r.picks.length - r.observed,
  }));
  const cohorts = cohortEvidence(closed, horizon);
  const withoutBest = complete.map((r) => {
    if (r.picks.length < 2 || r.picks.some((p) => !Number.isFinite(p.ret))) return null;
    const terminal = r.picks.map((p) => 1 + p.ret);
    return (terminal.reduce((s, x) => s + x, 0) - Math.max(...terminal)) / (terminal.length - 1);
  });
  return {
    count: complete.length, years: complete.map((r) => r.date.slice(0, 4)),
    annual: avg("top20"), benchmark: avg("spy"), neutral: avg("neutral"),
    withoutBest: withoutBest.every(Number.isFinite) ? Math.expm1(withoutBest.reduce((s, m) => s + Math.log(m), 0) / complete.length / horizon) : null,
    wins: complete.filter((r) => r.top20 > r.spy).length,
    events: complete.filter((r) => r.top20 >= 1).length,
    unchanged: complete.filter((r) => r.overlap === 20).length,
    total: picks.length, observed: observed.length, names: new Set(observed.map((p) => p.cik)).size,
    doubles: observed.filter((p) => p.ret >= 1).length, losses: observed.filter((p) => p.ret < 0).length,
    groups: cohorts?.groups || [],
  };
}
