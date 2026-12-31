// Frase → idea lista para ejecutar. Lo comparten el buscador, la galaxia y la portada.
import { ensureMetrics } from "../data.js";
import { DEFAULT_FILTERS, passesFilters } from "../engine.js";
import { parseIdea } from "./parse.js";
import { textHits, metricIds } from "./run.js";
import { shardOf } from "./text.js";
import { toEnglish } from "./glossary.js";

const shards = new Map();
const fetchShard = (meta) => (k) => {
  const url = `/data/search/t/${k}.json?v=${encodeURIComponent(meta.builtAt)}`;
  if (!shards.has(url)) shards.set(url, fetch(url).then((r) => (r.ok && /json/.test(r.headers.get("content-type") || "") ? r.json() : null)).catch(() => null));
  return shards.get(url);
};
export async function resolveIdea(D, meta, q) {
  const p = parseIdea(q, D, meta), get = fetchShard(meta), left = [];
  // palabras que la gramática no conoce → índice de texto (traducidas si hace falta)
  for (const w of p.unknown.slice(0, 6)) {
    const neg = p.excluded.includes(w), en = toEnglish(w), r = (en && await textHits(en, get, shardOf)) || await textHits(w, get, shardOf);
    if (r) p.criteria.push({ kind: "text", key: "t:" + w, neg, label: en && en !== w ? `${w} (${en})` : w, ...r }); else left.push(w);
  }
  p.unknown = [...left, ...p.unused];
  await ensureMetrics(D, metricIds(p)).catch(() => {});
  return p;
}
// universo de partida: liquidez y datos mínimos; baja el listón si la idea pide empresas muy pequeñas
export function baseMask(D, idea) {
  const cap = idea?.criteria.find((c) => c.kind === "metric" && c.id === "mcap"), small = cap && (cap.op === "<=" ? cap.a < 3e8 : cap.a < 1e8);
  const F = { ...DEFAULT_FILTERS, ...(small ? { mcapMin: 1e7, liqMin: 1e4 } : {}) }, m = new Uint8Array(D.n);
  for (let i = 0; i < D.n; i++) m[i] = passesFilters(D, i, F) ? 1 : 0;
  return m;
}
