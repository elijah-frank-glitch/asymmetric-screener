// Funciones puras compartidas por el build y el registro local sin cotizaciones.
const DAY = 86400000;
const ok = Number.isFinite;
const round = (x) => ok(x) ? +x.toFixed(6) : null;
const average = (a) => a.length ? round(a.reduce((s, x) => s + x, 0) / a.length) : null;

export function portfolioEntries(theory) {
  return Array.isArray(theory.portfolio) ? theory.portfolio : (theory.portfolio?.picks || []);
}

export function maturity(date, horizon, asOf) {
  const start = Date.parse(date + "T00:00:00Z");
  const now = Date.parse(asOf);
  if (!ok(start) || !ok(now) || !Number.isInteger(horizon) || horizon <= 0) return null;
  const end = new Date(start);
  end.setUTCFullYear(end.getUTCFullYear() + horizon);
  const days = Math.max(0, Math.floor((now - start) / DAY));
  const span = Math.round((end - start) / DAY);
  return { due: end.toISOString().slice(0, 10), days, complete: days >= span, fraction: Math.min(1, days / span) };
}

export function usdReturn(entry, currency, price, thenFx, nowFx) {
  if (!(entry > 0) || !(price?.close > 0) || !currency || currency !== price?.currency) return null;
  const a = currency === "USD" ? 1 : thenFx?.[currency];
  const b = currency === "USD" ? 1 : nowFx?.[currency];
  if (!(a > 0) || !(b > 0)) return null;
  return round(price.close / entry * (b / a) - 1);
}

// Se conserva el efectivo explícito. Nunca se transfiere el peso de una
// posición sin cotización al resto para simular un retorno de la cartera.
export function portfolioReturn(picks, cash, days, cashRate = 0.03) {
  const total = picks.reduce((s, p) => s + p.weight, cash);
  const valid = ok(cash) && cash >= 0 && cash <= 1 && ok(days) && days >= 0 &&
    ok(cashRate) && cashRate > -1 && ok(total) && Math.abs(1 - total) <= 0.0004 &&
    picks.every((p) => ok(p.weight) && p.weight >= 0 && p.weight <= 1);
  const missing = picks.filter((p) => p.weight > 0 && !ok(p.ret)).length;
  const covered = picks.filter((p) => p.weight > 0 && ok(p.ret));
  const coverage = covered.reduce((s, p) => s + p.weight, cash);
  const cashRet = (1 + cashRate) ** (days / 365) - 1;
  const result = covered.reduce((s, p) => s + p.weight * p.ret, cash * cashRet);
  const coveredRet = valid && coverage > 0 ? round(result / coverage) : null;
  return {
    ret: valid && !missing ? coveredRet : null,
    coveredRet, missing, coverage: valid ? round(coverage / total) : null,
    cash, cashRate, cashRet: round(cashRet), invalidWeights: !valid, picks,
  };
}

export function evaluateSnapshot(s, prices, rates, asOf, benchmarks) {
  const days = maturity(s.date, s.horizon, asOf)?.days ?? null;
  const bench = Object.fromEntries(benchmarks.map(({ sym }) => {
    const b = s.benchmarks?.[sym];
    return [sym, usdReturn(b?.close, b?.currency || "USD", prices[sym], s.fx, rates)];
  }));
  const spy = bench["AMEX:SPY"];
  const theories = {};
  for (const [id, t] of Object.entries(s.theories || {})) {
    const entry = (r) => {
      const p = prices[r.sym];
      const ret = usdReturn(r.price, r.currency, p, s.fx, rates);
      return {
        rank: r.rank, sym: r.sym, ticker: r.ticker, name: r.name, country: r.country, currency: r.currency,
        entry: r.price, current: p?.currency === r.currency ? p?.close ?? null : null,
        ret, expCagr: r.cagr, missing: !ok(ret),
      };
    };
    const top = (t.top || []).map(entry);
    const bySym = new Map([...top, ...(t.extras || []).map(entry)].map((r) => [r.sym, r]));
    const picks = portfolioEntries(t).map(({ sym, weight }) => ({
      ...(bySym.get(sym) || { sym, missing: true, ret: null, entry: null, current: null }), weight,
    }));
    const priced = top.filter((r) => ok(r.ret));
    const coveredRet = average(priced.map((r) => r.ret));
    const full = priced.length === top.length && top.length === 20;
    theories[id] = {
      portfolio: portfolioReturn(picks, t.portfolio?.cash ?? t.cash ?? 0, days, t.portfolio?.cashRate ?? t.cashRate ?? 0.03),
      top20: {
        ret: full ? coveredRet : null, coveredRet,
        hitRate: full && ok(spy) ? priced.filter((r) => r.ret > spy).length / priced.length : null,
        n: top.length, missing: top.length - priced.length,
      },
      top,
    };
  }
  return { date: s.date, days, horizon: s.horizon, commit: s.commit, dataFetchedAt: s.dataFetchedAt, bench, theories };
}

export function trackSummary(snapshots, ids) {
  const summary = {};
  for (const id of ids) {
    const eligible = snapshots.filter((s) => s.days >= 1 && s.theories[id]);
    const rows = eligible.filter((s) => ok(s.theories[id].portfolio.ret));
    const t20 = eligible.map((s) => s.theories[id].top20.ret).filter(ok);
    const excess = rows.filter((s) => ok(s.bench["AMEX:SPY"]))
      .map((s) => s.theories[id].portfolio.ret - s.bench["AMEX:SPY"]);
    summary[id] = {
      snapshots: rows.length, top20Count: t20.length, pairs: excess.length,
      avgPortfolioRet: average(rows.map((s) => s.theories[id].portfolio.ret)),
      avgTop20Ret: average(t20), avgExcessVsSPY: average(excess),
      winRateVsSPY: excess.length ? round(excess.filter((x) => x > 0).length / excess.length) : null,
    };
  }
  return summary;
}
