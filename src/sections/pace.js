const ok = Number.isFinite;
// Lo que cada estrategia esperaba llevar a estas alturas, según el retorno anual que proyectó al registrarse.
export function paceOf(snap, theories) {
  const t = snap?.days / 365.25; if (!(t > 0)) return [];
  return theories.map((th) => { const p = snap.theories?.[th.id]?.portfolio, picks = (p?.picks || []).filter((x) => x.weight > 0); if (!ok(p?.ret) || p.invalidWeights || !picks.length || !picks.every((x) => ok(x.expCagr))) return null;
    const cash = p.cash || 0, sum = picks.reduce((s, x) => s + x.weight, 0) + cash, plan = (picks.reduce((s, x) => s + x.weight * (1 + x.expCagr) ** t, 0) + cash * (1 + (p.cashRate ?? 0.03)) ** t) / sum - 1; return { id: th.id, name: th.name, now: p.ret, plan }; }).filter(Boolean);
}
