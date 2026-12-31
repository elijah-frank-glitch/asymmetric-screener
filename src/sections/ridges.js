// Densidad del caso base (en log2) por sector. De atrás hacia delante: del que menos se duplica al que más.
export const LO = -1.6, HI = 3.4;
export function ridges(D, R, universe, { bins = 90, min = 60, limit = 14 } = {}) {
  const groups = new Map();
  for (const i of universe) { const b = R.base[i]; if (!(b > 0)) continue; const s = D.sector[i]; if (!groups.has(s)) groups.set(s, []); groups.get(s).push(b); }
  const kernel = Array.from({ length: 13 }, (_, k) => Math.exp(-((k - 6) ** 2) / 10)), sum = kernel.reduce((a, b) => a + b, 0), out = [];
  for (const [sector, a] of groups) {
    if (a.length < min) continue;
    // lo que cae fuera del dibujo no se pinta, pero sí cuenta en la mediana y en el porcentaje
    const h = new Float64Array(bins); for (const b of a) { const k = Math.round(((Math.log2(b) - LO) / (HI - LO)) * (bins - 1)); if (k >= 0 && k < bins) h[k] += 1 / a.length; }
    const y = Array.from(h, (_, k) => kernel.reduce((s, w, j) => s + w * (h[k + j - 6] ?? 0), 0) / sum);
    for (let k = 0; k < 8; k++) { y[k] *= k / 8; y[bins - 1 - k] *= k / 8; }
    a.sort((p, q) => p - q);
    out.push({ sector, n: a.length, y, peak: Math.max(...y), median: a[a.length >> 1], double: a.filter((b) => b >= 2).length / a.length });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, limit).sort((a, b) => a.double - b.double);
}
