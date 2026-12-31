// Qué vistas y paneles dejaste plegados. Solo guarda verdadero o falso y un número acotado.
const KEY = "asymmetric.view.v1";
const load = () => { try { const x = JSON.parse(localStorage.getItem(KEY) || "null"); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; } catch { return {}; } };
export function readView(id, fallback) { const v = load(); return Object.hasOwn(v, id) && typeof v[id] === typeof fallback && (typeof fallback !== "number" || Number.isFinite(v[id])) ? v[id] : fallback; }
export function saveView(id, value) { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), [id]: value })); } catch {} }
