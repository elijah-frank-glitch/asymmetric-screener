// Divide cada año en cinco grupos iguales por el valor de una métrica y mide qué parte alcanzó la meta.
// Ordenar dentro del año evita premiar a una métrica solo porque unos años fueron mejores.
import { meaningless } from "../ratios.js";
export function quintiles(H, id, h, target, groups = 5) {
  const col = H.cols[id], m = H.m[h]; if (!col || !m) return false;
  const years = new Map();
  for (let i = 0; i < m.length; i++) { const x = col[i]; if (m[i] == null || !Number.isFinite(x) || meaningless(id, x)) continue; if (!years.has(H.year[i])) years.set(H.year[i], []); years.get(H.year[i]).push(i); }
  const rows = Array.from({ length: groups }, () => ({ n: 0, hits: 0, lost: 0 })); let n = 0;
  for (const a of years.values()) { if (a.length < groups * 10) continue; a.sort((p, q) => col[p] - col[q] || p - q); a.forEach((i, k) => { const r = rows[Math.min(groups - 1, Math.floor((k * groups) / a.length))]; r.n++; n++; if (m[i] >= target * 1000) r.hits++; if (m[i] < 1000) r.lost++; }); }
  if (!n) return false;
  const out = rows.map((r) => ({ ...r, hit: r.hits / r.n, loss: r.lost / r.n }));
  return { n, rows: out, max: Math.max(...out.map((r) => r.hit), 0.01) };
}
