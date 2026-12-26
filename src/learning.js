import { PRESETS, computeScores } from "./model.js";
import { rankColumn } from "./ratios.js";

export const experts = ["value", "quality", "mayer", "disrupt", "adn"];
export const profiles = ["presión financiera", "expansión", "rentable", "transición"];
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function profile(C, i) {
  if (C.fcf_m[i] < 0 || C.bm[i] < 0 || C.net_cash[i] < -C.mcap[i]) return 0;
  if (C.rev_g[i] > 15 && C.gm[i] > 30) return 1;
  if (C.nm[i] > 0 && C.roic[i] > 8) return 2;
  return 3;
}

// Cada experto conserva sus propios factores y dirección. Se penaliza la falta
// de cobertura por separado, incluso cuando falta una columna histórica completa.
export function expertFactors(D, rank) {
  const ranks = {};
  return experts.map(id => {
    const w = PRESETS[id].weights, keys = Object.keys(w);
    const total = Object.values(w).reduce((a,b)=>a+b,0);
    const coverage = new Float32Array(D.n);
    for (const k of keys) {
      if (!ranks[k]) ranks[k] = D.cols[k] ? (rank ? rank(D,k) : rankColumn(D,k)) : new Float32Array(D.n).fill(NaN);
      for (let i=0;i<D.n;i++) if (Number.isFinite(ranks[k][i])) coverage[i] += w[k]/total;
    }
    return { score:computeScores(D.n,ranks,w), coverage };
  });
}

// Remuestreo de cohortes anuales completas con pesos exponenciales. Usamos
// las mismas extracciones para cada empresa, para que reordenar la tabla o abrir
// otra ficha nunca cambie la evidencia. No son años independientes ni un IC.
export function fitEvidence(years, seed = 39281, draws = 96) {
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)+0.5)/4294967296;
  return profiles.map((label, g) => {
    const rows = years.map(y=>y.groups[g]).filter(Boolean);
    const samples = [];
    for (let d=0; d<draws; d++) {
      const ic = experts.map(()=>0);
      let mass=5; // contracción hacia correlación 0, equivalente a cinco cohortes
      for (const {rho} of rows) {
        const w = -Math.log(rand());
        mass += w;
        for(let j=0;j<ic.length;j++) ic[j]+=w*rho[j];
      }
      const raw = ic.map(v=>Math.exp(4*v/mass));
      const total = raw.reduce((a,b)=>a+b,0);
      samples.push(raw.map(x=>x/total));
    }
    const mean = experts.map((_,j)=>samples.reduce((s,r)=>s+r[j],0)/samples.length);
    return { label, mean, samples, cohorts:rows.length, observations:rows.reduce((a,b)=>a+b.n,0) };
  });
}
