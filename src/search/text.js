// Texto compartido por el índice (Node) y el navegador: ambos deben producir exactamente los mismos términos.
export const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const STOP = new Set(("a an and or the of in on at to for from by with as is are was were be been it its their this that these those which who whom " +
  "company companies inc ltd corp corporation limited plc group holding holdings co sa ag nv se llc lp together subsidiaries subsidiary through " +
  "provides provide provided offers offer engages engaged engage operates operate operated business businesses segment segments products product " +
  "services service solutions solution related various other also including include includes well such under names name brand brands well based " +
  "headquartered founded incorporated formerly known changed was addition worldwide internationally international global states united " +
  "primarily principally mainly used uses use customers customer market markets develops develop development manufactures manufacture " +
  "manufacturing sells sell sale sales distributes distribution activities activity new has have had it's not into two three four five one all " +
  "between during over than more most each both any can may will via per within while where when what since serves serving wide range").split(" "));

// Raíz muy ligera: solo plurales ingleses regulares, para que "robots" y "robot" coincidan.
export function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && /(?:sses|shes|ches|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}
export function tokens(s) {
  const out = [];
  for (const m of fold(s).matchAll(/[a-z0-9]+/g)) {
    const w = m[0];
    if (w.length < 3 || w.length > 24 || STOP.has(w) || /^\d+$/.test(w)) continue;
    out.push(stem(w));
  }
  return out;
}
export const shardOf = (t) => t.slice(0, 2).replace(/[^a-z0-9]/g, "_");
