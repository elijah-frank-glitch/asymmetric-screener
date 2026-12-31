// Une lo personal (posiciones, avisos, listas, diario) con los datos cargados. Se llama una sola vez, en App,
// y el resultado baja a la barra de la terminal, a Portafolio y a Mi panel.
import { useEffect, useMemo, useState } from "react";
import { ensureMetrics } from "../data.js";
import { useInvestor, noteCut } from "./store.js";
import { valueBook, effectiveN, storms, checkRules, checkAlert, changes, DAY } from "./risk.js";
import { useWatch } from "../watch.js";
import { useJournal } from "../journal.js";
const ok = Number.isFinite, BOOK = ["price", "shares", "beta"], VIGIL = ["price", "perf_1m", "next_earn"];

function useMetrics(D, ids, when) {
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!D || !when) return; let on = true; ensureMetrics(D, ids).then(() => on && setReady(true)).catch(() => {}); return () => { on = false; }; }, [D, when]);
  return ready;
}
export function useBook(D, R, meta) {
  const investor = useInvestor(), active = investor.positions.length > 0, ready = useMetrics(D, BOOK, active);
  return useMemo(() => {
    if (!D || !R || !ready || !active) return { investor, book: null };
    const book = valueBook(D, investor.positions, investor.cash), stress = storms(D, R, meta, book.rows, book.cashW);
    return { investor, book, stress, eff: effectiveN(book.rows), rules: checkRules(D, meta, book, investor.rules, stress.find((s) => s.id === "market")?.loss) };
  }, [D, R, meta, investor, ready, active]);
}
// Avisos evaluados y cambios desde el corte anterior
export function useVigil(D, R, meta, settings) {
  const investor = useInvestor(), watch = useWatch(), journal = useJournal();
  const mine = useMemo(() => [...new Set([...investor.positions.map((p) => p.sym), ...watch.lists.flatMap((l) => l.syms), ...investor.alerts.map((a) => a.sym), ...journal.keys()])], [investor.positions, investor.alerts, watch.lists, journal]);
  const ready = useMetrics(D, VIGIL, mine.length > 0);
  const at = useMemo(() => { const want = new Set(mine), m = new Map(); if (D && want.size) for (let i = 0; i < D.n && m.size < want.size; i++) if (want.has(D.sym[i])) m.set(D.sym[i], i); return m; }, [D, mine]);
  // el score solo se compara entre visitas si el modelo es el mismo: el que viene por defecto
  const standard = settings.preset === "adaptive" && settings.horizon === 5;
  useEffect(() => {
    if (!D || !R || !ready || !at.size) return;
    const vals = {}; for (const [s, i] of at) vals[s] = [ok(D.cols.price?.[i]) ? D.cols.price[i] : null, standard && ok(R.score[i]) ? Math.round(1e4 * R.score[i]) / 1e4 : null];
    noteCut(meta.fetchedAt, vals);
  }, [D, R, ready, at, meta, standard]);
  const alerts = useMemo(() => (D && R && ready ? investor.alerts.map((a) => { const i = at.get(a.sym) ?? -1; return { ...a, i, ...checkAlert(D, R, i, a, Date.now()) }; }).sort((x, y) => y.hit - x.hit) : []), [D, R, ready, investor.alerts, at]);
  const next = useMemo(() => { let best = null; if (ready) for (const i of at.values()) { const d = Math.ceil((D.cols.next_earn[i] * 1000 - Date.now()) / DAY); if (d >= 0 && d < 120 && (!best || d < best.days)) best = { i, days: d }; } return best; }, [D, ready, at]);
  const moved = useMemo(() => changes(investor.seen), [investor.seen]);
  return { investor, alerts, hits: alerts.filter((a) => a.hit).length, at, next, changes: moved, since: investor.seen?.prev?.cut ?? null };
}
