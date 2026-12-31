// Ejecuta una idea interpretada sobre el universo actual. Funciones puras (navegador y pruebas en Node).
import { passes } from "./history.js";
import { tokens } from "./text.js";
import { themeById } from "./themes.js";
import { getRank } from "../engine.js";
import { checkConcept, conceptMetrics } from "./concepts.js";

const ok = Number.isFinite;
const idsOf = (c) => (c.kind === "metric" || c.kind === "rel" ? [c.id] : c.kind === "concept" ? conceptMetrics(c.id) : c.kind === "any" ? c.parts.flatMap(idsOf) : []);
// métricas que hay que descargar antes de evaluar la idea
export const metricIds = (idea) => [...new Set([...idea.criteria.flatMap(idsOf), ...(idea.order ? [idea.order.id] : [])])];

// mediana de una métrica dentro de cada industria, con empresas de más de 100 M (mínimo 8 con dato)
const mids = new WeakMap();
export function industryMedian(D, id, ind) {
  let m = mids.get(D); if (!m) mids.set(D, (m = new Map()));
  if (!m.has(id)) {
    const col = D.cols[id], g = new Map(); if (!col) return NaN;
    for (let i = 0; i < D.n; i++) if (ok(col[i]) && D.cols.mcap[i] >= 1e8) (g.get(D.industry[i]) ?? g.set(D.industry[i], []).get(D.industry[i])).push(col[i]);
    m.set(id, new Map([...g].filter(([, a]) => a.length >= 8).map(([k, a]) => [k, a.sort((x, y) => x - y)[a.length >> 1]])));
  }
  return m.get(id).get(ind) ?? NaN;
}
export const conceptOf = (D, id, i) => checkConcept(id, D, i, (k, ind) => industryMedian(D, k, ind));

export function criterionMask(D, meta, c, themes) {
  const n = D.n, out = new Uint8Array(n);
  if (c.kind === "metric") { const col = D.cols[c.id]; if (col) for (let i = 0; i < n; i++) out[i] = passes(col[i], c) ? 1 : 0; return out; }
  if (c.kind === "concept") { const need = c.need; for (let i = 0; i < n; i++) { const r = conceptOf(D, c.id, i); out[i] = !r.blocked && r.pass >= need ? 1 : 0; } return out; }
  if (c.kind === "rel") { const col = D.cols[c.id]; if (col) for (let i = 0; i < n; i++) { const m = industryMedian(D, c.id, D.industry[i]); out[i] = ok(m) && passes(col[i], { ...c, a: m }) && col[i] !== m ? 1 : 0; } return out; }
  if (c.kind === "place") { const s = new Set(c.list); for (let i = 0; i < n; i++) out[i] = s.has(meta.countries[D.country[i]]) ? 1 : 0; }
  else if (c.kind === "exchange") { const s = new Set(c.list); for (let i = 0; i < n; i++) out[i] = s.has(meta.exchanges[D.exchange[i]]) ? 1 : 0; }
  else if (c.kind === "industry") {
    const a = new Set(c.industries || []), b = new Set(c.sectors || []);
    for (let i = 0; i < n; i++) out[i] = a.has(meta.industries[D.industry[i]]) || b.has(meta.sectors[D.sector[i]]) ? 1 : 0;
  } else if (c.kind === "theme") { const t = themes?.themes?.[c.id] || []; for (let k = 0; k < t.length; k += 2) out[t[k]] = 1; }
  else if (c.kind === "any") for (const p of c.parts) { const m = criterionMask(D, meta, p, themes); for (let i = 0; i < n; i++) if (m[i]) out[i] = 1; }
  else if (c.kind === "text") for (const i of c.hits?.keys() || []) out[i] = 1;
  if (c.neg) for (let i = 0; i < n; i++) out[i] ^= 1;
  return out;
}

// base: máscara de empresas admisibles (cotizadas, con liquidez y datos). Devuelve máscaras y conteos por criterio.
export function runIdea(D, meta, idea, base, themes) {
  const masks = idea.criteria.map((c) => criterionMask(D, meta, c, themes)), hits = [], near = [];
  const without = idea.criteria.map(() => 0);
  for (let i = 0; i < D.n; i++) {
    if (!base[i]) continue;
    let fail = -1, many = false;
    for (let k = 0; k < masks.length; k++) if (!masks[k][i]) { if (fail >= 0) { many = true; break; } fail = k; }
    if (many) continue;
    if (fail < 0) hits.push(i); else { without[fail]++; near.push([i, fail]); }
  }
  // relajar: cuántas empresas aparecerían si se quitara solo ese criterio
  const relax = idea.criteria.map((c, k) => ({ c, k, gain: without[k] })).filter((r) => r.gain > 0).sort((a, b) => b.gain - a.gain);
  // empresas sin el dato: no cumplen, pero tampoco se sabe si cumplirían
  const blind = idea.criteria.map((c) => { const col = c.kind === "metric" && D.cols[c.id]; if (!col) return 0; let k = 0; for (let i = 0; i < D.n; i++) if (base[i] && !ok(col[i])) k++; return k; });
  return { hits, masks, relax, near, blind };
}

// Relevancia 0–1: qué tan central es el tema en la descripción y con cuánta holgura cumple cada condición numérica.
export function relevance(D, idea, i, themes) {
  let sum = 0, n = 0;
  for (const c of idea.criteria) {
    if (c.neg) continue;
    if (c.kind === "theme") { sum += 1.5 * (weightOf(themes, c.id, i) / 10); n += 1.5; }
    else if (c.kind === "any") { const w = c.parts.filter((p) => p.kind === "theme").map((p) => weightOf(themes, p.id, i)); if (w.length) { sum += 1.5 * (Math.max(...w) / 10); n += 1.5; } }
    else if (c.kind === "concept") { const r = conceptOf(D, c.id, i); sum += 1.5 * (r.pass / r.res.length); n += 1.5; }
    else if (c.kind === "text") { sum += 1.5 * ((c.hits?.get(i) || 0) / (c.max || 1)); n += 1.5; }
    else if (c.kind === "metric" && c.id !== "mcap") {
      const r = D.cols[c.id] ? getRank(D, c.id)[i] : NaN; // percentil orientado: 1 = lo favorable
      if (ok(r)) { sum += r; n++; }
    }
  }
  return n ? sum / n : 0;
}
const lookup = new WeakMap();
function weightOf(themes, id, i) {
  if (!themes) return 0;
  let m = lookup.get(themes);
  if (!m) lookup.set(themes, (m = new Map()));
  if (!m.has(id)) { const t = themes.themes[id] || [], x = new Map(); for (let k = 0; k < t.length; k += 2) x.set(t[k], t[k + 1]); m.set(id, x); }
  return m.get(id).get(i) || 0;
}
export const themesOf = (themes, i) => (themes ? Object.keys(themes.themes).map((id) => [id, weightOf(themes, id, i)]).filter(([, w]) => w >= 2).sort((a, b) => b[1] - a[1]).map(([id]) => themeById[id]).filter(Boolean) : []);

// Texto libre → Map(fila → BM25). fetchShard(prefijo) entrega { término: [Δi, impacto, …] }.
export async function textHits(word, fetchShard, shardOf) {
  const term = tokens(word)[0];
  if (!term) return null;
  const a = (await fetchShard(shardOf(term)))?.[term];
  if (!a) return null;
  const hits = new Map(); let i = 0, max = 0;
  for (let k = 0; k < a.length; k += 2) { i += a[k]; hits.set(i, a[k + 1]); max = Math.max(max, a[k + 1]); }
  return { hits, max };
}

// ---------- empresas parecidas
// Distancia euclídea entre percentiles de 9 rasgos, con preferencia por la misma industria y temas compartidos.
const TRAITS = ["mcap", "rev_g", "rev_cagr5", "gm", "om", "roic", "fcf_m", "ps", "bm"];
export function similarTo(D, i, base, themes, limit = 12) {
  const R = TRAITS.map((k) => getRank(D, k)), own = R.map((r) => r[i]);
  const mine = new Set(themesOf(themes, i).slice(0, 8).map((t) => t.id)), rows = [];
  for (let j = 0; j < D.n; j++) {
    if (j === i || !base[j]) continue;
    const near = D.industry[j] === D.industry[i] ? 0 : D.sector[j] === D.sector[i] ? 0.12 : 0.3;
    if (near === 0.3 && !mine.size) continue;
    let d = 0, n = 0;
    for (let k = 0; k < R.length; k++) if (ok(own[k]) && ok(R[k][j])) { d += (own[k] - R[k][j]) ** 2; n++; }
    if (n < 5) continue;
    rows.push([j, Math.sqrt(d / n) + near]);
  }
  rows.sort((a, b) => a[1] - b[1]);
  // los temas se comparan solo entre las 600 más cercanas (coste)
  const name = (j) => D.name[j].toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 9), seen = new Set([name(i)]);
  return rows.slice(0, 600).map(([j, d]) => {
    const shared = mine.size ? themesOf(themes, j).filter((t) => mine.has(t.id)) : [];
    return { i: j, d: d - 0.09 * Math.min(3, shared.length), shared };
  }).sort((a, b) => a.d - b.d).filter(({ i: j }) => { const k = name(j); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, limit).map((r) => ({ ...r, match: Math.max(0, Math.min(1, 1 - r.d)) }));
}
