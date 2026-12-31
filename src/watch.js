// Listas de seguimiento y empresas recientes. Viven solo en este navegador (localStorage).
// La lista principal usa la misma clave que la estrella del Screener, así que lo que ya se seguía se conserva.
import { useSyncExternalStore } from "react";
const MAIN = "asymmetric.watch.v1", EXTRA = "asymmetric.lists.v1", RECENT = "asymmetric.recent.v1";
export const MAX_LISTS = 8, MAX_NAME = 30, MAX_SYMS = 500, MAX_RECENT = 8;
const syms = (x, max = MAX_SYMS) => (Array.isArray(x) ? [...new Set(x.filter((s) => typeof s === "string" && s.length <= 60))].slice(0, max) : []);
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
const write = (key, x) => { try { localStorage.setItem(key, JSON.stringify(x)); } catch {} };
const cleanName = (s) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_NAME);

function load() {
  const extra = read(EXTRA), ids = new Set(["main"]);
  const lists = [{ id: "main", name: "Seguimiento", syms: syms(read(MAIN)) }];
  for (const l of Array.isArray(extra) ? extra : []) {
    if (lists.length >= MAX_LISTS || !l || typeof l.id !== "string" || ids.has(l.id) || !cleanName(l.name)) continue;
    ids.add(l.id); lists.push({ id: l.id, name: cleanName(l.name), syms: syms(l.syms) });
  }
  return { lists, recent: syms(read(RECENT), MAX_RECENT) };
}
let state = null;
const listeners = new Set();
const get = () => (state ??= load());
function set(next) {
  state = next;
  write(MAIN, next.lists[0].syms); write(EXTRA, next.lists.slice(1)); write(RECENT, next.recent);
  listeners.forEach((f) => f());
}
// otra pestaña del navegador cambió las listas
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if ([MAIN, EXTRA, RECENT, null].includes(e.key)) { state = load(); listeners.forEach((f) => f()); } });
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useWatch = () => useSyncExternalStore(subscribe, get, get);

const edit = (id, f) => set({ ...get(), lists: get().lists.map((l) => (l.id === id ? { ...l, ...f(l) } : l)) });
export const toggleWatch = (sym, id = "main") => edit(id, (l) => ({ syms: l.syms.includes(sym) ? l.syms.filter((s) => s !== sym) : syms([sym, ...l.syms]) }));
export const addWatch = (sym, id) => edit(id, (l) => ({ syms: syms([sym, ...l.syms]) }));
export const renameList = (id, name) => { const n = cleanName(name); if (id !== "main" && n) edit(id, () => ({ name: n })); };
export const removeList = (id) => { if (id !== "main") set({ ...get(), lists: get().lists.filter((l) => l.id !== id) }); };
export function createList(name) {
  const s = get(), n = cleanName(name);
  if (!n || s.lists.length >= MAX_LISTS) return null;
  let k = 1; while (s.lists.some((l) => l.id === "l" + k)) k++;
  set({ ...s, lists: [...s.lists, { id: "l" + k, name: n, syms: [] }] });
  return "l" + k;
}
export const visit = (sym) => { const s = get(); if (s.recent[0] !== sym) set({ ...s, recent: syms([sym, ...s.recent], MAX_RECENT) }); };
// ---------- copia de seguridad: se suma a lo guardado, nunca borra listas
export const snapshotWatch = () => ({ main: get().lists[0].syms, lists: get().lists.slice(1).map(({ name, syms: s }) => ({ name, syms: s })), recent: get().recent });
export function restoreWatch(x) {
  const s = get(), lists = s.lists.map((l) => ({ ...l })); let skipped = 0;
  lists[0].syms = syms([...lists[0].syms, ...syms(x?.main)]);
  for (const l of Array.isArray(x?.lists) ? x.lists.slice(0, 50) : []) {
    const name = cleanName(l?.name); if (!name) continue;
    const same = lists.find((y) => y.id !== "main" && y.name === name);
    if (same) same.syms = syms([...same.syms, ...syms(l.syms)]);
    else if (lists.length < MAX_LISTS) { let k = 1; while (lists.some((y) => y.id === "l" + k)) k++; lists.push({ id: "l" + k, name, syms: syms(l.syms) }); }
    else skipped++;
  }
  set({ ...s, lists, recent: syms([...s.recent, ...syms(x?.recent)], MAX_RECENT) });
  return { lists: lists.length, skipped };
}
