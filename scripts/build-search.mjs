// Índice de texto del buscador de ideas. Entrada: public/data (identidad) + data/profiles.json (descripciones en inglés).
//   public/data/search/themes.json   { builtAt, themes: { id: [i, peso, …] } }   temas de src/search/themes.js
//   public/data/search/t/<xx>.json   { término: [Δi, impacto, …] }               índice invertido por prefijo de 2 letras
// Los números de fila son los de core.bin.json del mismo builtAt.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { decodeCore } from "../src/corebin.js";
import { THEMES } from "../src/search/themes.js";
import { fold, tokens, shardOf } from "../src/search/text.js";

const root = new URL("../", import.meta.url), data = new URL("public/data/", root);
const meta = JSON.parse(readFileSync(new URL("meta.json", data)));
const core = decodeCore(readFileSync(new URL(meta.coreFile, data)));
const file = new URL("data/profiles.json", root);
const profiles = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
const out = new URL("search/", data), shards = new URL("t/", out);
rmSync(out, { recursive: true, force: true }); // solo el índice generado por este script
mkdirSync(shards, { recursive: true });

const n = meta.n, themes = Object.fromEntries(THEMES.map((t) => [t.id, []]));
const patterns = THEMES.map((t) => [t.id, new RegExp(`(?:${t.en.join("|")})`, "g")]);
const postings = new Map(), lengths = new Uint16Array(n);
let docs = 0, totalLen = 0;
const tf = Array(n);
for (let i = 0; i < n; i++) {
  const desc = profiles[core.sym[i]] || "";
  if (desc) docs++;
  const text = fold(desc);
  const first = text.slice(0, 260); // las primeras frases describen el negocio principal
  if (text) for (const [id, re] of patterns) {
    re.lastIndex = 0;
    let hits = 0;
    while (hits < 9 && re.exec(text)) hits++;
    if (!hits) continue;
    re.lastIndex = 0;
    // 1–10: cuántas veces aparece y si está en la presentación del negocio
    themes[id].push(i, Math.min(10, hits + (re.test(first) ? 4 : 0)));
  }
  const counts = new Map(), list = tokens(desc);
  for (const t of list) counts.set(t, (counts.get(t) || 0) + 1);
  for (const t of tokens(core.name[i])) counts.set(t, (counts.get(t) || 0) + 4);
  lengths[i] = list.length; totalLen += list.length;
  tf[i] = counts;
}
const avg = totalLen / Math.max(1, docs), df = new Map();
for (const c of tf) for (const t of c.keys()) df.set(t, (df.get(t) || 0) + 1);
for (let i = 0; i < n; i++) for (const [t, f] of tf[i]) {
  const d = df.get(t);
  if (d < 2 || d > n * 0.12) continue; // únicos y omnipresentes no ayudan a buscar
  // BM25 con impacto cuantizado (k1 = 1.2, b = 0.6)
  const idf = Math.log(1 + (n - d + 0.5) / (d + 0.5));
  const w = idf * (f * 2.2) / (f + 1.2 * (0.4 + 0.6 * lengths[i] / avg));
  if (!postings.has(t)) postings.set(t, []);
  postings.get(t).push(i, Math.max(1, Math.min(255, Math.round(w * 10))));
}
const groups = {};
for (const [t, a] of postings) {
  let last = 0;
  for (let k = 0; k < a.length; k += 2) { const v = a[k]; a[k] = v - last; last = v; }
  (groups[shardOf(t)] ??= {})[t] = a;
}
let bytes = 0, biggest = 0;
for (const [k, g] of Object.entries(groups)) { const s = JSON.stringify(g); bytes += s.length; biggest = Math.max(biggest, s.length); writeFileSync(new URL(k + ".json", shards), s); }
writeFileSync(new URL("themes.json", out), JSON.stringify({ builtAt: meta.builtAt, docs, shards: Object.keys(groups).sort(), themes }));
const empty = THEMES.filter((t) => !themes[t.id].length).map((t) => t.id);
if (docs > 1000 && empty.length) throw new Error("Temas sin ninguna empresa: " + empty.join(", "));
console.log(`OK build-search: ${docs} descripciones, ${postings.size} términos en ${Object.keys(groups).length} archivos (${(bytes / 1e6).toFixed(1)} MB, máx. ${(biggest / 1e3).toFixed(0)} KB), ${THEMES.length} temas`);
