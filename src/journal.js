// Diario personal: nota y precio de compra por empresa. Vive solo en este navegador (localStorage).
// También arma y restaura la copia de seguridad de todo lo personal: listas, recientes y diario.
import { useSyncExternalStore } from "react";
import { snapshotWatch, restoreWatch } from "./watch.js";
import { getInvestor, mergeInvestor } from "./investor/store.js";
const KEY = "asymmetric.journal.v1";
export const MAX_NOTE = 2000, MAX_ENTRIES = 1000, MAX_BACKUP = 3e6;

// Lo guardado puede venir roto, manipulado o de un archivo ajeno: se reconstruye campo por campo.
export function cleanJournal(x) {
  const out = new Map();
  if (!x || typeof x !== "object" || Array.isArray(x)) return out;
  for (const [sym, e] of Object.entries(x)) {
    if (out.size >= MAX_ENTRIES) break;
    if (!/^[^\s<>]{1,60}$/.test(sym) || sym === "__proto__" || !e || typeof e !== "object") continue;
    const note = typeof e.note === "string" ? e.note.slice(0, MAX_NOTE) : "";
    const price = typeof e.price === "number" && Number.isFinite(e.price) && e.price > 0 && e.price < 1e12 ? e.price : null;
    const at = typeof e.at === "number" && Number.isFinite(e.at) && e.at > 0 && e.at < 8e15 ? e.at : 0;
    if (note.trim() || price) out.set(sym, { note, price, at });
  }
  return out;
}
const read = () => { try { return cleanJournal(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return new Map(); } };
let state = null;
const listeners = new Set(), get = () => (state ??= read()), tell = () => listeners.forEach((f) => f());
function set(next) { state = next; try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(next))); } catch {} tell(); }
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) { state = read(); tell(); } });
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useJournal = () => useSyncExternalStore(subscribe, get, get);

export function saveEntry(sym, patch) {
  const all = Object.fromEntries(get()), next = cleanJournal({ ...all, [sym]: { ...all[sym], ...patch, at: Date.now() } });
  set(next);
}
// "1.234,56", "1,234.56", "12,5" y "12.5" son formas válidas de escribir un precio
export function readPrice(text) {
  let s = String(text ?? "").replace(/[^\d.,]/g, ""); if (!s) return null;
  const c = s.lastIndexOf(","), d = s.lastIndexOf(".");
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (c >= 0) s = s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (s.split(".").length > 2) s = s.replace(/\./g, "");
  const x = Number(s); return Number.isFinite(x) && x > 0 && x < 1e12 ? x : null;
}
// distancia hasta el precio de compra, en %: 0 o menos = ya llegó
export const gapTo = (now, target) => (now > 0 && target > 0 ? 100 * (now / target - 1) : NaN);

export const makeBackup = () => JSON.stringify({ app: "asymmetric", v: 1, saved: new Date().toISOString(), ...snapshotWatch(), journal: Object.fromEntries(get()), investor: { ...getInvestor(), seen: null } }, null, 1);
export function restoreBackup(text) {
  if (typeof text !== "string" || text.length > MAX_BACKUP) return null;
  let x; try { x = JSON.parse(text); } catch { return null; }
  if (!x || x.app !== "asymmetric" || x.v !== 1) return null;
  const journal = cleanJournal(x.journal);
  // la copia se suma a lo que ya hay; si una empresa está en ambos lados, gana la anotación más reciente
  const merged = new Map(get()); for (const [k, e] of journal) if (!(merged.get(k)?.at > e.at)) merged.set(k, e);
  set(cleanJournal(Object.fromEntries(merged)));
  return { ...restoreWatch(x), notes: journal.size, positions: mergeInvestor(x.investor) };
}
