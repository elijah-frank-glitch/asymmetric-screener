// Estados financieros de una empresa: une las fuentes que haya, calcula lo que se deduce de ellas y proyecta con supuestos explícitos.
// Funciones puras, compartidas por la preparación de datos, la ficha y las pruebas. Todo sale en dólares, del año más antiguo al más reciente.
const ok = Number.isFinite, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// orden de las columnas en los archivos de datos (ver scripts/fetch-statements.mjs y scripts/build-statements-us.mjs)
export const YEAR_IDS = ["rev", "gp", "eb", "ni", "eps", "fcf", "as", "debt", "dps"];
export const QUARTER_IDS = ["rev", "gp", "eb", "ni", "eps", "fcf", "as", "debt"];
export const LINE_IDS = ["rev", "gp", "rd", "sga", "oi", "eb", "ni", "eps", "cash", "ca", "gw", "as", "std", "ltd", "debt", "cl", "li", "te", "eq", "cfo", "cx", "cfi", "cff", "fcf", "div"];
export const US_IDS = ["rev", "cogs", "gp", "rd", "oi", "da", "int", "ni", "sh", "cash", "inv", "ca", "gw", "as", "cl", "ltd", "li", "re", "eq", "cfo", "cx", "div", "bb"];

// Cada línea: [id, nombre, tipo, explicación]. Tipos: in entra · out se resta · sum resultado · part detalle de otra línea · each por acción o en unidades
export const STATEMENTS = [
  { id: "pl", name: "Resultados", ask: "Cuánto vendió, en qué lo gastó y cuánto le quedó.", lines: [
    ["rev", "Ventas", "in", "Todo lo que facturó en el periodo."],
    ["cogs", "Costo de lo vendido", "out", "Lo que cuesta producir o comprar lo que vende. Se calcula como ventas menos utilidad bruta."],
    ["gp", "Utilidad bruta", "sum", "Lo que queda después de producir. Si crece más rápido que las ventas, cada venta le deja más."],
    ["rd", "Investigación y desarrollo", "out", "Lo que invierte hoy en productos que venderá después. Recortarlo mejora la utilidad de este año y puede costar la de los siguientes."],
    ["opx", "Ventas, administración y otros", "out", "Sueldos, publicidad, oficinas y demás gastos de operar. Se calcula por diferencia entre la utilidad bruta y la operativa."],
    ["oi", "Utilidad operativa", "sum", "Lo que gana el negocio en sí, antes de pagar a bancos y al Estado."],
    ["below", "Intereses, impuestos y otros", "out", "La diferencia entre la utilidad operativa y la neta. Si es negativa, algo ajeno a la operación sumó ganancias."],
    ["ni", "Utilidad neta", "sum", "Lo que queda para los dueños según la contabilidad."],
    ["eb", "EBITDA", "part", "Utilidad antes de intereses, impuestos y desgaste de activos. Sirve para comparar, pero ignora lo que cuesta reponer los equipos."],
    ["int", "Intereses pagados", "part", "Lo que cuesta su deuda en un año. Ya está incluido en la línea de intereses, impuestos y otros."],
    ["eps", "Utilidad por acción", "each", "La utilidad neta entre el número de acciones. Las divisiones de acciones pueden provocar saltos en años antiguos."],
  ] },
  { id: "bs", name: "Balance", ask: "Qué tiene, qué debe y qué es de los dueños.", lines: [
    ["csti", "Caja e inversiones a corto plazo", "part", "Dinero disponible y lo que puede convertir en dinero en menos de un año."],
    ["cash", "Efectivo", "part", "Solo dinero y equivalentes, sin inversiones a corto plazo."],
    ["inv", "Inventario", "part", "Mercancía sin vender. Si crece mucho más que las ventas, puede que le esté costando colocarla."],
    ["ca", "Activos corrientes", "in", "Lo que espera convertir en dinero en un año: caja, cobros pendientes e inventario."],
    ["nca", "Activos a largo plazo", "in", "Fábricas, equipos, marcas compradas e inversiones. Se calcula por diferencia."],
    ["gw", "Fondo de comercio", "part", "Lo que pagó de más al comprar otras empresas. Si esas compras fracasan, esta cifra se borra contra la utilidad."],
    ["as", "Activos totales", "sum", "Todo lo que tiene."],
    ["cl", "Pasivos corrientes", "out", "Lo que debe pagar en el próximo año."],
    ["ncl", "Pasivos a largo plazo", "out", "Lo que debe pagar más adelante. Se calcula por diferencia."],
    ["li", "Pasivos totales", "sum", "Todo lo que debe."],
    ["debt", "Deuda financiera", "part", "La parte de los pasivos que paga intereses."],
    ["eq", "Patrimonio", "sum", "Activos menos pasivos: lo que quedaría para los dueños según los libros."],
  ] },
  { id: "cf", name: "Flujo de caja", ask: "Cuánto dinero entró de verdad y a dónde fue.", lines: [
    ["ni", "Utilidad neta", "in", "El punto de partida: lo que dice la contabilidad."],
    ["adj", "Ajustes que no son dinero", "in", "Desgaste de activos, acciones entregadas a empleados y cambios en cobros, pagos e inventario. Se calcula por diferencia."],
    ["da", "Depreciación y amortización", "part", "El desgaste contable de sus activos. Forma parte de los ajustes."],
    ["cfo", "Caja de la operación", "sum", "Dinero que generó el negocio."],
    ["cx", "Inversión en activos", "out", "Lo que gastó en fábricas, equipos y tecnología."],
    ["fcf", "Caja libre", "sum", "Lo que queda para pagar deuda, repartir o guardar."],
    ["div", "Dividendos pagados", "out", "Dinero que entregó a sus accionistas."],
    ["bb", "Recompra de acciones", "out", "Dinero con el que compró sus propias acciones."],
    ["kept", "Caja que conserva", "sum", "Caja libre menos dividendos y recompras. Si es negativa, repartió más de lo que generó."],
  ] },
  { id: "eq", name: "Patrimonio", ask: "Por qué crece o se encoge la parte de los dueños.", lines: [
    ["eq0", "Patrimonio al empezar", "in", "El saldo con el que terminó el año anterior."],
    ["ni", "Utilidad neta", "in", "Lo ganado en el año se suma al patrimonio."],
    ["div", "Dividendos pagados", "out", "Lo repartido sale del patrimonio."],
    ["bb", "Recompra de acciones", "out", "Recomprar reduce el patrimonio y también el número de dueños entre los que se reparte."],
    ["eqo", "Otros movimientos", "in", "Acciones nuevas, pagos en acciones, tipos de cambio y ajustes. Se calcula por diferencia."],
    ["eq", "Patrimonio al terminar", "sum", "Lo que queda para los dueños según los libros."],
    ["re", "Utilidades acumuladas", "part", "Todo lo ganado desde que existe, menos lo repartido."],
    ["sh", "Acciones, contando las diluidas", "each", "Entre cuántas partes se reparte la empresa. Si sube, tu parte se achica. Una división de acciones la multiplica sin cambiar tu porcentaje."],
    ["bps", "Patrimonio por acción", "each", "La parte de los libros que toca a cada acción."],
  ] },
];
export const LINE = Object.fromEntries(STATEMENTS.flatMap((s) => s.lines.map((l) => [l[0], l])));
export const CALC = new Set(["cogs", "opx", "below", "nca", "ncl", "adj", "kept", "eq0", "eqo", "bps"]); // se deducen de otras líneas
export const COUNT = new Set(["sh"]), UNIT = new Set(["eps", "bps", "dps"]);

const sub = (a, b) => (ok(a) && ok(b) ? a - b : null), pos = (x) => (ok(x) ? Math.abs(x) : null);
// líneas que se deducen de otras. prev: patrimonio del periodo anterior; false si no aplica
function derive(c, prev) {
  const o = { ...c };
  if (!ok(o.gp) && ok(o.rev) && ok(o.cogs)) o.gp = o.rev - o.cogs;
  o.cogs = sub(o.rev, o.gp); if (ok(o.cogs) && o.cogs < 0) o.cogs = null;
  o.opx = ok(o.gp) && ok(o.oi) ? o.gp - o.oi - (o.rd || 0) : null; if (ok(o.opx) && o.opx < 0) o.opx = null;
  o.below = sub(o.oi, o.ni);
  if (!ok(o.cx) && ok(o.cfo) && ok(o.fcf)) o.cx = o.cfo - o.fcf >= 0 ? o.cfo - o.fcf : null;
  if (!ok(o.fcf)) o.fcf = sub(o.cfo, o.cx); if (!ok(o.cfo) && ok(o.fcf) && ok(o.cx)) o.cfo = o.fcf + o.cx;
  o.adj = sub(o.cfo, o.ni);
  if (!ok(o.li)) o.li = sub(o.as, o.eq); o.nca = sub(o.as, o.ca); o.ncl = sub(o.li, o.cl); for (const k of ["nca", "ncl"]) if (o[k] < 0) o[k] = null;
  const paid = ok(o.div) || ok(o.bb) ? (o.div || 0) + (o.bb || 0) : null; o.kept = ok(o.fcf) && paid != null ? o.fcf - paid : null;
  if (prev !== false) { o.eq0 = ok(prev) ? prev : null; o.eqo = ok(o.eq0) && ok(o.eq) && ok(o.ni) ? o.eq - o.eq0 - o.ni + (paid || 0) : null; }
  o.bps = ok(o.eq) && o.sh > 0 ? o.eq / o.sh : null;
  return o;
}

export function splitShares({ sh, ni, eps }) {
  if (!(sh > 0) || !ok(ni) || !ok(eps) || Math.abs(eps) < 1e-9 || !ok(ni / eps) || ni / eps <= 0) return sh;
  const r = ni / eps / sh; return r >= 1.7 ? sh * Math.round(r) : r <= 0.6 ? sh / Math.round(1 / r) : sh;
}
// v: lector de métricas de la ficha (dólares) · raw: historia anual corta · us: estados de la SEC · st: estados ampliados
export function buildStatements({ v, raw = null, us = null, st = null }) {
  const fxRaw = raw && v("revenue_fy") > 0 && raw[1]?.[0] > 0 ? v("revenue_fy") / raw[1][0] : null, fx = ok(st?.[7]) ? st[7] : fxRaw;
  const last = Math.max(...[us?.[0], raw?.[0], st?.[0]].filter(ok)), by = {}, put = (y, id, x) => { if (ok(x) && ok(y)) { const c = (by[y] ??= {}); if (!ok(c[id])) c[id] = x; } };
  if (us) for (const [id, a] of Object.entries(us[1])) a.forEach((x, k) => put(us[0] - k, id, x));
  if (raw && fxRaw) ["rev", "ni", "fcf", "gp", "debt"].forEach((id, p) => raw[p + 1]?.forEach((x, k) => put(raw[0] - k, id, ok(x) ? x * fxRaw : null)));
  if (st?.[1] && fx) YEAR_IDS.forEach((id, p) => st[1][p]?.forEach((x, k) => put(st[0] - k, id, ok(x) ? x * fx : null)));
  if (st?.[3] && fx) LINE_IDS.forEach((id, p) => { const x = st[3][p]; if (ok(x)) put(st[0], id === "cash" ? "csti" : id, (id === "rd" || id === "sga" || id === "cx" || id === "div" ? Math.abs(x) : x) * fx); });
  // divisiones de acciones: la utilidad por acción ya viene ajustada y el número de acciones de la SEC no. Se llevan a la misma base.
  for (const c of Object.values(by)) c.sh = splitShares(c);
  const years = Object.keys(by).map(Number).filter((y) => y > last - 12 && ok(by[y].rev ?? by[y].ni ?? by[y].as)).sort((a, b) => a - b);
  const cols = years.map((y) => derive(by[y], by[y - 1]?.eq ?? null));
  // últimos doce meses y último balance: cifras que la ficha ya usa en el resto de la página
  const rev = v("revenue"), pct = (id) => (ok(v(id)) && ok(rev) ? (v(id) * rev) / 100 : null), cr = v("cr"), wc = v("wc"), cl = ok(cr) && ok(wc) && Math.abs(cr - 1) > 0.03 && wc / (cr - 1) > 0 ? wc / (cr - 1) : null;
  const more = st?.[4] && fx ? Object.fromEntries(LINE_IDS.map((id, p) => [id, ok(st[4][p]) ? st[4][p] * fx : null])) : {}, first = (...a) => a.find(ok) ?? null;
  const now = derive({ rev: first(rev), gp: first(v("gp")), rd: pos(first(v("rd"))), oi: first(more.oi, pct("om")), ni: first(v("ni")), eb: first(v("ebitda")), eps: first(v("eps_ttm")), csti: first(v("cash")), ca: first(more.ca, cl == null ? null : cl * cr), cl: first(more.cl, cl), gw: first(v("goodwill")), as: first(v("assets")), li: first(v("liab")), eq: first(v("equity")), debt: first(v("debt")),
    cfo: first(v("cfo")), cx: pos(first(v("capex"))), fcf: first(v("fcf")), div: pos(more.div), sh: first(v("shares")) }, false);
  const q = st?.[2] && fx ? quarters(st, fx) : null;
  return { years, cols, now, quarters: q, us: !!us, wide: !!us || !!st, at: (id) => cols.map((c) => (ok(c[id]) ? c[id] : null)), lines: (sheet) => STATEMENTS.find((s) => s.id === sheet).lines.filter(([id]) => cols.some((c) => ok(c[id])) || ok(now[id])) };
}
// trimestres con etiqueta solo si la fuente la da: si no, "hace n trimestres"
function quarters(st, fx) {
  const n = Math.max(0, ...st[2].map((l) => l.length)); if (n < 4) return null;
  const told = (st[5] ?? []).filter((r) => r[3] != null), end = told.at(-1), same = end && ok(st[2][0][0]) && Math.abs(end[3] / st[2][0][0] - 1) < 0.05 ? end[0] : null;
  const name = (k) => { if (!same) return k ? `−${k}` : "Último"; let [y, q] = same.split("-Q").map(Number); q -= k; while (q < 1) { q += 4; y--; } return `T${q} ${String(y).slice(2)}`; };
  return Array.from({ length: n }, (_, k) => ({ label: name(k), ...derive(Object.fromEntries(QUARTER_IDS.map((id, p) => [id, ok(st[2][p]?.[k]) ? st[2][p][k] * fx : null])), false) })).reverse();
}

// ---------- supuestos: cuatro palancas por estado, aplicadas siempre con las mismas reglas
export const YEARS_AHEAD = 5;
const mid = (a) => { const s = a.filter(ok).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const round = (x, step = 0.5) => Math.round(x / step) * step;
export const KNOBS = [
  ["g1", "Crecimiento el primer año", -30, 80, 1, "%"], ["g5", "Crecimiento el quinto año", -20, 50, 1, "%"], ["nm", "Margen neto al que llega", -20, 60, 0.5, "%"], ["fm", "Caja libre sobre ventas a la que llega", -20, 60, 0.5, "%"],
  ["pay", "Parte de la caja que reparte", 0, 100, 5, "%"], ["pe", "Precio sobre utilidad al final", 4, 60, 1, "×"],
];
const fit = (id, x) => { const [, , a, b, s] = KNOBS.find((k) => k[0] === id); return clamp(round(x, s), a, b); };
export function growthOf(S) { const r = S.at("rev"); return S.years.map((y, k) => ({ y, g: k && S.years[k - 1] === y - 1 && r[k - 1] > 0 && ok(r[k]) ? 100 * (r[k] / r[k - 1] - 1) : null })).filter((x) => ok(x.g)); }
export const shareOf = (S, id) => S.cols.map((c, k) => ({ y: S.years[k], x: c.rev > 0 && ok(c[id]) ? (100 * c[id]) / c.rev : null })).filter((x) => ok(x.x));
export function presets(S, v, { indNM = 7, indPE = 16 } = {}) {
  const { rev, ni, fcf } = S.now; if (!(rev > 0)) return [];
  const g = growthOf(S).slice(-5).map((x) => x.g), nmNow = ok(ni) ? (100 * ni) / rev : NaN, fmNow = ok(fcf) ? (100 * fcf) / rev : NaN, nmPast = mid(shareOf(S, "ni").slice(-5).map((x) => x.x)), fmPast = mid(shareOf(S, "fcf").slice(-5).map((x) => x.x));
  const pick = (...a) => a.find(ok), pe = ok(v("pe")) && v("pe") > 0 ? v("pe") : NaN, paid = S.cols.slice(-3).map((c) => (c.fcf > 0 && ok(c.kept) ? (100 * (c.fcf - c.kept)) / c.fcf : NaN)), pay = fit("pay", clamp(pick(mid(paid), ok(v("payout")) ? v("payout") : NaN, 0), 0, 100)), out = [];
  const make = (id, name, why, s) => out.push({ id, name, why, s: Object.fromEntries(KNOBS.map(([k]) => [k, fit(k, s[k])])) });
  if (g.length >= 3) make("past", "Repite su historia", `Empieza con el crecimiento del año típico de sus últimos ${g.length}, con tope de 40 %, y lo va reduciendo a la mitad. Margen y caja, los medianos de esos años.`, { g1: Math.min(mid(g), 40), g5: Math.min(mid(g), 40) / (mid(g) > 0 ? 2 : 1), nm: pick(nmPast, nmNow, indNM), fm: pick(fmPast, fmNow, 0), pay, pe: pick(pe, indPE) });
  const f = v("rev_fwd_g"), ef = v("eps_fwd"), rf = v("rev_fwd"), sh = v("shares"), nmF = ok(ef) && rf > 0 && sh > 0 ? (100 * ef * sh) / rf : NaN;
  if (ok(f)) make("street", "Lo que esperan los analistas", "El primer año usa su estimación de ventas y de utilidad. La fuente no da más años: después el crecimiento se acerca a un ritmo de entre 2 % y 4 %.", { g1: f, g5: clamp(f, 2, 4), nm: Math.abs(nmF) < 60 ? nmF : pick(nmNow, indNM), fm: pick(fmNow, fmPast, 0), pay, pe: pick(pe, indPE) });
  const gNow = pick(v("rev_g"), mid(g), 4), own = Math.min(...[nmNow, nmPast].filter(ok), 60), low = own > indNM ? (own + indNM) / 2 : own;
  make("cool", "Se enfría", "Crece la mitad que hoy, o lo que esperan los analistas si es menos, y termina en 2 %. Su margen cae a medio camino del típico de su industria y el mercado paga el múltiplo de la industria, o el suyo si es menor.", { g1: gNow > 0 ? Math.min(gNow / 2, ok(f) && f > 0 ? f : 40, 40) : gNow, g5: 2, nm: low, fm: Math.min(pick(fmNow, 0), pick(fmPast, fmNow, 0)) * 0.7, pay, pe: Math.min(indPE, pick(pe, indPE)) });
  return out;
}
// Reglas: el crecimiento va del primer al quinto año en línea recta; los márgenes viajan de hoy al destino; la deuda no cambia;
// la caja sube con la caja libre no repartida y el patrimonio con la utilidad no repartida.
export function project(S, s, mcap) {
  const b = S.now; if (!(b.rev > 0)) return null; const nm0 = ok(b.ni) ? (100 * b.ni) / b.rev : s.nm, fm0 = ok(b.fcf) ? (100 * b.fcf) / b.rev : s.fm, rows = []; let rev = b.rev, cash = b.csti, eq = b.eq, short = 0;
  for (let t = 1; t <= YEARS_AHEAD; t++) {
    const k = t / YEARS_AHEAD, g = s.g1 + ((s.g5 - s.g1) * (t - 1)) / (YEARS_AHEAD - 1); rev *= 1 + g / 100;
    const ni = (rev * (nm0 + (s.nm - nm0) * k)) / 100, fcf = (rev * (fm0 + (s.fm - fm0) * k)) / 100, paid = Math.max(0, fcf) * (s.pay / 100); if (ok(cash)) { cash += fcf - paid; short = Math.min(short, cash); } if (ok(eq)) eq += ni - paid;
    rows.push({ t, g, rev, ni, fcf, div: paid, kept: fcf - paid, csti: ok(cash) ? cash : null, debt: ok(b.debt) ? b.debt : null, eq: ok(eq) ? eq : null });
  }
  const end = rows.at(-1), worth = end.ni > 0 && mcap > 0 ? end.ni * s.pe : null;
  return { rows, short: short < 0 ? -short : 0, worth, times: worth ? worth / mcap : null, cagr: worth ? 100 * ((worth / mcap) ** (1 / YEARS_AHEAD) - 1) : null };
}
// ¿Alguna vez lo ha hecho? Cuántos años de su propia historia superan el supuesto.
export function precedent(S, id, x) {
  const list = id === "g1" || id === "g5" ? growthOf(S).map((r) => r.g) : id === "nm" ? shareOf(S, "ni").map((r) => r.x) : id === "fm" ? shareOf(S, "fcf").map((r) => r.x) : null;
  return list && list.length >= 3 ? { hit: list.filter((a) => a >= x).length, of: list.length } : null;
}
