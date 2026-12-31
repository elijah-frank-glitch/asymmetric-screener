// Lo personal del inversor: posiciones, alertas, reglas propias, meta y el último corte visto.
// Vive solo en este navegador (localStorage) y entra en la copia de seguridad del diario.
import { useSyncExternalStore } from "react";
const KEY = "asymmetric.investor.v1";
export const MAX_ANSWERS = 400, MAX_POSITIONS = 200, MAX_ALERTS = 200, MAX_SEEN = 600;
export const ALERTS = {
  below: { label: "Precio en o por debajo de", unit: "price" },
  above: { label: "Precio en o por encima de", unit: "price" },
  score: { label: "Score en o por debajo de", unit: "score" },
  move: { label: "Se mueve en un mes más de", unit: "pct" },
  earn: { label: "Presenta resultados en menos de", unit: "days" },
};
export const RULES = { maxPos: 20, maxSector: 40, maxCountry: 60, maxFall: 35 };
export const GOAL = { start: 10000, monthly: 200, target: 100000, years: 10 };

const num = (x, lo, hi) => (typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi ? x : null);
const validSym = (s) => typeof s === "string" && /^[^\s<>]{1,60}$/.test(s) && s !== "__proto__";
const fill = (x, base, lo, hi) => Object.fromEntries(Object.entries(base).map(([k, d]) => [k, num(x?.[k], lo, hi) ?? d]));

// Lo guardado puede venir roto, manipulado o de un archivo ajeno: se reconstruye campo por campo.
export function cleanInvestor(x) {
  const out = { positions: [], alerts: [], rules: { ...RULES }, goal: { ...GOAL }, cash: 0, seen: null, answers: {} };
  if (!x || typeof x !== "object" || Array.isArray(x)) return out;
  const had = new Set();
  for (const p of Array.isArray(x.positions) ? x.positions : []) {
    if (out.positions.length >= MAX_POSITIONS) break;
    const qty = num(p?.qty, 1e-9, 1e12), cost = num(p?.cost, 1e-9, 1e12);
    if (!validSym(p?.sym) || had.has(p.sym) || !qty) continue;
    had.add(p.sym); out.positions.push({ sym: p.sym, qty, cost, at: num(p.at, 1, 8e15) ?? 0 });
  }
  const seenA = new Set();
  for (const a of Array.isArray(x.alerts) ? x.alerts : []) {
    if (out.alerts.length >= MAX_ALERTS) break;
    const value = num(a?.value, 1e-9, 1e12); if (!validSym(a?.sym) || !Object.hasOwn(ALERTS, a.kind) || !value) continue;
    const id = a.sym + "|" + a.kind; if (seenA.has(id)) continue;
    seenA.add(id); out.alerts.push({ id, sym: a.sym, kind: a.kind, value });
  }
  out.rules = fill(x.rules, RULES, 1, 100); out.goal = fill(x.goal, GOAL, 0, 1e12); out.goal.years = Math.min(60, Math.max(1, out.goal.years));
  out.cash = num(x.cash, 0, 1e12) ?? 0;
  // respuestas a las preguntas de «Qué vigilar»: { empresa: { pregunta: texto } }
  let left = MAX_ANSWERS; for (const [sym, qs] of Object.entries(x.answers && typeof x.answers === "object" ? x.answers : {})) { if (!validSym(sym) || !qs || typeof qs !== "object") continue; const keep = Object.entries(qs).filter(([q, a]) => q.length <= 120 && q !== "__proto__" && typeof a === "string" && a.trim() && left-- > 0).map(([q, a]) => [q, a.slice(0, 1200)]); if (keep.length) out.answers[sym] = Object.fromEntries(keep); }
  const cut = (c) => {
    if (!c || typeof c.cut !== "string" || c.cut.length > 40 || !c.vals || typeof c.vals !== "object") return null;
    const vals = {}; let n = 0;
    for (const [k, v] of Object.entries(c.vals)) if (n < MAX_SEEN && validSym(k) && Array.isArray(v)) { vals[k] = [num(v[0], 0, 1e12), num(v[1], 0, 1)]; n++; }
    return { cut: c.cut, vals };
  };
  const now = cut(x.seen); if (now) out.seen = { ...now, prev: cut(x.seen.prev) };
  return out;
}
const read = () => { try { return cleanInvestor(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return cleanInvestor(null); } };
let state = null;
const listeners = new Set();
export const getInvestor = () => (state ??= read());
const tell = () => listeners.forEach((f) => f());
export function setInvestor(patch) {
  state = cleanInvestor({ ...getInvestor(), ...(typeof patch === "function" ? patch(getInvestor()) : patch) });
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  tell();
}
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) { state = read(); tell(); } });
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useInvestor = () => useSyncExternalStore(subscribe, getInvestor, getInvestor);

// Comprar más de lo que ya se tiene promedia el costo; `replace` corrige la posición.
export function addPosition({ sym, qty, cost }, replace = false) {
  const all = getInvestor().positions, old = all.find((p) => p.sym === sym);
  const merged = old && !replace ? { sym, qty: old.qty + qty, cost: old.cost && cost ? (old.cost * old.qty + cost * qty) / (old.qty + qty) : old.cost ?? cost } : { sym, qty, cost };
  setInvestor({ positions: [...all.filter((p) => p.sym !== sym), { ...merged, at: Date.now() }] });
}
export const setAnswer = (sym, q, text) => setInvestor((s) => ({ answers: { ...s.answers, [sym]: { ...s.answers[sym], [q]: text } } }));
export const removePosition = (sym) => setInvestor((s) => ({ positions: s.positions.filter((p) => p.sym !== sym) }));
export const addAlert = (sym, kind, value) => setInvestor((s) => ({ alerts: [{ sym, kind, value }, ...s.alerts.filter((a) => a.id !== sym + "|" + kind)] }));
export const removeAlert = (id) => setInvestor((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }));

// Foto de precio y score de lo que se sigue. Al llegar un corte nuevo, la anterior queda para comparar.
export function nextSeen(seen, cut, vals) {
  if (!seen) return { cut, vals, prev: null };
  if (seen.cut === cut) return { ...seen, vals: { ...seen.vals, ...vals } };
  return { cut, vals, prev: { cut: seen.cut, vals: seen.vals } };
}
export function noteCut(cut, vals) {
  const s = getInvestor(), next = nextSeen(s.seen, cut, vals);
  if (JSON.stringify(next) !== JSON.stringify(s.seen)) setInvestor({ seen: next });
}
// Al restaurar una copia se suma: lo que ya hay en este navegador gana.
export function mergeInvestor(x) {
  const add = cleanInvestor(x), s = getInvestor();
  if (!x || typeof x !== "object") return 0;
  setInvestor({ answers: { ...add.answers, ...s.answers }, positions: [...s.positions, ...add.positions], alerts: [...s.alerts, ...add.alerts], ...(s.positions.length ? {} : { rules: add.rules, goal: add.goal, cash: add.cash }) });
  return add.positions.length;
}
