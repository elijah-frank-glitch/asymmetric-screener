// Build completo en Vercel: datos frescos → archivos de la app → registro de predicciones → Excel → bundle.
// Si TradingView no responde, usa el snapshot comprimido del repo (data/universe.json.gz).
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const run = (c) => execSync(c, { stdio: "inherit" });
try {
  run("node scripts/fetch-universe.mjs");
} catch (e) {
  console.warn("⚠ No se pudo descargar el universo; usando snapshot del repo.");
  if (!existsSync("data/universe.json.gz")) throw e;
  writeFileSync("data/universe.json", gunzipSync(readFileSync("data/universe.json.gz")));
}
// Si falla, se usa el historial anual guardado en el repo
try { run("node scripts/fetch-annual.mjs"); } catch { console.warn("⚠ No se pudo actualizar el historial anual; usando el del repo."); }
// Trimestres, sorpresas y recomendaciones. Los estados anuales de EE. UU. salen de la SEC y ya están en el repo. Con tope de tiempo: un dato opcional no puede frenar la publicación
try { execSync("node scripts/fetch-statements.mjs --budgetMin 6", { stdio: "inherit", timeout: 10 * 60e3 }); } catch { console.warn("⚠ No se pudieron actualizar los estados ampliados; se usa el respaldo si existe."); }
run("node scripts/build-data.mjs");
run("node scripts/build-search.mjs");
// Registro de predicciones: evalúa snapshots contra precios actuales (nunca rompe el build)
try {
  run("node scripts/build-track.mjs");
} catch {
  console.warn("⚠ build-track falló; la app seguirá sin registro de predicciones.");
}
run("node scripts/build-excel.mjs");
run("npx vite build");
