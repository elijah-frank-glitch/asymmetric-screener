// Ajuste de las probabilidades del ML a lo que realmente ocurrió en la prueba fuera de muestra (public/ml-study.json).
// El modelo crudo promete demasiado en el extremo del ranking: a 5 años pronosticó 38 % de 2× para su top 20 y ocurrió 15 %.
// Regresión isotónica sobre los tramos de fiabilidad: conserva el orden (nunca lo invierte) y corrige el nivel.
const POOL = { US: ["US", "USX"], CN: ["CN"], IN: ["IN", "US", "USX", "CN"], other: ["US", "USX", "CN", "IN"] };
const cache = new WeakMap();
export function calibrator(study, market, h, j) {
  let m = cache.get(study);
  if (!m) cache.set(study, (m = new Map()));
  const key = market + h + ":" + j;
  if (m.has(key)) return m.get(key);
  const pts = [];
  let n = 0, hits = 0;
  for (const k of POOL[market] ?? POOL.other) {
    const r = study.results[`${k}-all-${h}`]?.reliability?.[j];
    if (!r?.n) continue;
    n += r.n; hits += r.n * r.actual;
    // cada mercado pesa como máximo 1.500 observaciones, para que China (12.389) no decida por los demás
    const w = Math.min(r.n, 1500) / r.n;
    for (const b of r.bins) if (b.n) pts.push({ x: b.forecast, y: b.actual, w: b.n * w });
  }
  if (!pts.length) { m.set(key, null); return null; }
  // ancla con la tasa base: equivale a 60 observaciones, suaviza los tramos con pocos casos
  const tot = pts.reduce((s, p) => s + p.w, 0), base = pts.reduce((s, p) => s + p.w * p.y, 0) / tot;
  pts.forEach((p) => { p.y = (p.y * p.w + base * 60) / (p.w + 60); });
  pts.sort((a, b) => a.x - b.x);
  const blocks = [];
  for (const p of pts) {
    blocks.push({ x: p.x * p.w, y: p.y * p.w, w: p.w });
    while (blocks.length > 1 && blocks.at(-2).y / blocks.at(-2).w >= blocks.at(-1).y / blocks.at(-1).w) {
      const b = blocks.pop(), a = blocks.at(-1);
      a.x += b.x; a.y += b.y; a.w += b.w;
    }
  }
  const X = blocks.map((b) => b.x / b.w), Y = blocks.map((b) => b.y / b.w);
  const map = (p) => {
    if (!Number.isFinite(p)) return NaN;
    if (p <= X[0]) return Y[0];
    if (p >= X.at(-1)) return Y.at(-1);
    let k = 0; while (X[k + 1] < p) k++;
    return Y[k] + (Y[k + 1] - Y[k]) * (p - X[k]) / (X[k + 1] - X[k]);
  };
  const out = { map, base, n, lo: Y[0], hi: Y.at(-1), steps: blocks.length };
  m.set(key, out);
  return out;
}
// Las seis salidas quedan coherentes: P(5×) ≤ P(3×) ≤ P(2×), P(<0,5×) ≤ P(<1×) y P(≥2×) + P(<1×) ≤ 1.
export function calibrated(study, market, h, p) {
  const f = p.map((v, j) => calibrator(study, market, h, j)?.map(v) ?? v);
  f[1] = Math.min(f[0], f[1]); f[2] = Math.min(f[1], f[2]); f[4] = Math.min(f[3], f[4]);
  f[3] = Math.min(f[3], 1 - f[0]); f[4] = Math.min(f[3], f[4]);
  return f;
}

// ¿El modelo separa unas empresas de otras para esta meta? Si entre la peor y la mejor hay menos de un punto porcentual,
// la cifra describe al mercado entero y no a la empresa: se muestra la tasa del grupo y no se usa para ordenar.
// India y los mercados sin prueba se ajustan con una mezcla de países, y esa mezcla crea diferencias que no son del modelo:
// ahí se exige además que separe dentro de EE. UU. o dentro de China, los dos mercados con muestra grande.
const spread = (study, market, h, j) => { const c = calibrator(study, market, h, j); return c ? c.hi - c.lo : 0; };
export function separates(study, market, h, j) {
  return spread(study, market, h, j) >= 0.01 && (market === "US" || market === "CN" || ["US", "CN"].some((k) => spread(study, k, h, j) >= 0.01));
}
export function adjusted(study, market, h, p) {
  const same = p.map((_, j) => !separates(study, market, h, j));
  return { same, adj: calibrated(study, market, h, p).map((v, j) => (same[j] ? calibrator(study, market, h, j)?.base ?? v : v)) };
}
