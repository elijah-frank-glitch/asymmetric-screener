// Evalúa todos los snapshots de data/predictions contra precios actuales (retorno de precio en USD)
// y escribe public/data/track.json. Contrato: docs/TRACK_CONTRACT.md §2.
// Nunca rompe el build: si falla la red escribe un track.json válido con "error" y retornos null.
// Opcional: --dir <carpeta> (o PREDICTIONS_DIR) para leer snapshots de otro lado, --out <archivo> para otra salida.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateSnapshot, portfolioEntries, trackSummary } from "../src/trackEvidence.js";
import { BENCHMARKS, fetchCloses, fetchFx, predictionsDir } from "./tv-prices.mjs";

const root = new URL("../", import.meta.url);
const dir = predictionsDir(root);
const oi = process.argv.indexOf("--out");
const outPath = oi > 0 && process.argv[oi + 1] ? resolve(process.argv[oi + 1]) : fileURLToPath(new URL("public/data/track.json", root));
const now = new Date();
function write(obj) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(obj));
  console.log(`OK track: ${obj.snapshots.length} snapshots${obj.error ? ` (error: ${obj.error})` : ""} → ${outPath}`);
}

// ---------- 1) Leer snapshots
const snaps = [];
try {
  if (existsSync(dir))
    for (const f of readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse()) {
      try { snaps.push(JSON.parse(readFileSync(new URL(f, dir)))); } catch (e) { console.warn(`⚠ Snapshot inválido ${f}: ${e.message}`); }
    }
} catch (e) {
  console.warn(`⚠ No se pudo leer ${fileURLToPath(dir)}: ${e.message}`);
}

const theoryIds = [];
const theoryNames = {};
// Mostrar únicamente estrategias con al menos una predicción archivada.
for (const s of snaps) for (const [id, t] of Object.entries(s.theories || {})) if (!theoryNames[id]) { theoryIds.push(id); theoryNames[id] = t.name; }

// ---------- 2) Precios y tipos de cambio actuales
let error = null, cur = {}, fxNow = {};
if (snaps.length && process.argv.includes("--offline")) error = "Modo local sin precios de cierre posteriores.";
else if (snaps.length) {
  try {
    const syms = new Set(BENCHMARKS.map((b) => b.sym));
    const curs = new Set(["USD"]);
    for (const s of snaps) {
      for (const b of Object.keys(s.benchmarks || {})) syms.add(b);
      for (const t of Object.values(s.theories || {})) {
        for (const r of [...(t.top || []), ...(t.extras || [])]) { syms.add(r.sym); if (r.currency) curs.add(r.currency); }
        for (const r of portfolioEntries(t)) syms.add(r.sym);
      }
    }
    cur = await fetchCloses([...syms]);
    const r = await fetchFx([...curs]);
    fxNow = r.fx;
    if (r.missing.length) console.warn(`⚠ Sin tipo de cambio actual para: ${r.missing.join(", ")}`);
    if (!Object.keys(cur).length) throw new Error("TradingView no devolvió ningún precio");
  } catch (e) {
    error = e.message || String(e);
    cur = {}; fxNow = {};
    console.warn(`⚠ ${error}; se escribe track.json sin retornos.`);
  }
}

// ---------- 3) Evaluar
try {
  const asOf = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const out = snaps.map((s) => evaluateSnapshot(s, cur, fxNow, asOf, BENCHMARKS));
  const summary = trackSummary(out, theoryIds);
  write({
    version: 2,
    evaluatedAt: asOf,
    error,
    benchmarks: BENCHMARKS.map((b) => ({ sym: b.sym, label: b.label })),
    theories: theoryIds.map((id) => ({ id, name: theoryNames[id] })),
    snapshots: out,
    summary,
  });
} catch (e) {
  // Último recurso: nunca romper el build
  console.warn(`⚠ Error evaluando snapshots: ${e.stack || e}`);
  write({
    version: 2, evaluatedAt: now.toISOString().replace(/\.\d{3}Z$/, "Z"), error: `Error evaluando snapshots: ${e.message || e}`,
    benchmarks: BENCHMARKS.map((b) => ({ sym: b.sym, label: b.label })),
    theories: theoryIds.map((id) => ({ id, name: theoryNames[id] })),
    snapshots: [], summary: {},
  });
}
