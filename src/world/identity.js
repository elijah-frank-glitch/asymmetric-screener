// De los datos de una empresa a su mundo: paleta, superficie, tipo de historia y titular. Funciones puras, iguales para todas.
// Nada es decorativo: LEGEND explica qué dato mueve cada rasgo, y si falta el dato el rasgo no aparece.
import { scatter } from "../cover/field.js";
const ok = Number.isFinite, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const nf = (x, d = 0) => x.toLocaleString("es", { minimumFractionDigits: 0, maximumFractionDigits: d, useGrouping: "always" });

// sector → [tono, saturación, superficie]. 0 roca · 1 océanos · 2 bandas de gas · 3 circuitos · 4 fuego · 5 hielo · 6 tejido vivo · 7 dunas · 8 ciudad
const SECTOR = {
  "Technology Services": [196, 0.7, 3], "Electronic Technology": [172, 0.72, 3], Finance: [42, 0.55, 2], "Health Technology": [338, 0.55, 6], "Health Services": [318, 0.42, 6], "Energy Minerals": [18, 0.8, 4],
  "Non-Energy Minerals": [28, 0.42, 0], "Producer Manufacturing": [212, 0.32, 0], "Process Industries": [92, 0.42, 7], "Consumer Non-Durables": [140, 0.5, 1], "Consumer Durables": [6, 0.55, 7], "Consumer Services": [286, 0.48, 8],
  "Retail Trade": [262, 0.52, 8], "Distribution Services": [228, 0.4, 7], "Commercial Services": [246, 0.45, 8], "Industrial Services": [32, 0.6, 0], Transportation: [204, 0.5, 1], Utilities: [186, 0.48, 5], Communications: [218, 0.62, 2], Miscellaneous: [60, 0.15, 0], Government: [215, 0.3, 5],
};
// algunas industrias tienen materia propia dentro de su sector
const INDUSTRY = {
  Semiconductors: [164, 0.8, 3], "Aerospace & Defense": [218, 0.35, 0], Biotechnology: [348, 0.62, 6], "Packaged Software": [204, 0.75, 3], "Internet Software/Services": [232, 0.68, 3], "Precious Metals": [46, 0.72, 0], Coal: [12, 0.25, 0], "Water Utilities": [200, 0.65, 1], "Alternative Power Generation": [52, 0.75, 4],
  "Real Estate Development": [24, 0.4, 8], "Real Estate Investment Trusts": [16, 0.45, 8], Homebuilding: [30, 0.5, 8], Airlines: [208, 0.6, 1], "Marine Shipping": [214, 0.6, 1], Restaurants: [14, 0.62, 8], "Beverages: Alcoholic": [344, 0.55, 2], "Beverages: Non-Alcoholic": [190, 0.6, 1], "Casinos/Gaming": [300, 0.6, 8],
  "Motor Vehicles": [2, 0.6, 7], "Medical Specialties": [326, 0.5, 5], "Chemicals: Specialty": [112, 0.5, 5], Steel: [210, 0.2, 0], Tobacco: [36, 0.45, 7], "Other Metals/Minerals": [22, 0.55, 0],
};
export const KINDS = ["roca", "océanos", "bandas de gas", "circuitos", "fuego", "hielo", "tejido vivo", "dunas", "ciudades"];

export function hsl(h, s, l) { h = (((h % 360) + 360) % 360) / 30; const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }
const css = (rgb) => "#" + rgb.map((x) => Math.round(255 * clamp(x)).toString(16).padStart(2, "0")).join("");
const lum = (rgb) => { const f = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
// mismo tono, con la luz necesaria para leerse sobre un fondo dado (contraste mínimo 4,8)
function legible(h, s, bg, up) { let l = up ? 0.6 : 0.42; for (let k = 0; k < 40; k++) { const c = hsl(h, s, l), [a, b] = [lum(c), lum(bg)].sort((x, y) => y - x); if ((a + 0.05) / (b + 0.05) >= 4.8) return css(c); l += up ? 0.012 : -0.012; } return css(hsl(h, s, up ? 0.9 : 0.15)); }

// bancos y aseguradoras trabajan con dinero ajeno: su deuda no se lee como la de una fábrica
export const lender = (D, i) => D.sectors[D.sector[i]] === "Finance" && !/^Real Estate/.test(D.industries[D.industry[i]]);

// El color y la materia dependen de la actividad; el matiz exacto, la inclinación y el dibujo, de la propia empresa.
export function lookOf(D, i, v) {
  const [h0, s0, kind] = INDUSTRY[D.industries[D.industry[i]]] ?? SECTOR[D.sectors[D.sector[i]]] ?? [210, 0.2, 0], r = (k) => scatter(i, 40 + k);
  const h = h0 + (r(0) - 0.5) * 72, s = clamp(s0 * (0.82 + 0.36 * r(1))), twist = (r(2) < 0.5 ? -1 : 1) * (26 + 46 * r(3)), dark = 0.24 + 0.12 * r(4);
  return { seed: 3 + r(5) * 60, tilt: (r(6) - 0.5) * 1.1, kind, hue: h, lit: h + twist * 0.25, sat: s, ...vitals(v, lender(D, i)),
    a: hsl(h, s * 0.85, dark), b: hsl(h + twist * 0.5, s * 0.8, 0.42 + 0.12 * r(7)), c: hsl(h + twist, clamp(s + 0.12), 0.66), glow: hsl(h + twist * 0.25, clamp(s + 0.15), 0.64) };
}
// tono de su estrella en la galaxia: el mismo que tendrá su mundo
export function tintOf(D, i) {
  const [h0, s0] = INDUSTRY[D.industries[D.industry[i]]] ?? SECTOR[D.sectors[D.sector[i]]] ?? [210, 0.12], r = scatter(i, 40);
  return hsl(h0 + (r - 0.5) * 72, clamp(s0 + 0.14, 0, 0.9), 0.66);
}
// rasgos que dependen de cifras y que cambian al mover el año
export function vitals(v, bank = false) {
  const g = v("gm"), nc = v("net_cash_pct"), nd = v("nd_ebitda"), de = v("de"), ro = v("roic"), be = v("beta"), owe = bank ? 0 : ok(nd) && nd > 0 ? (nd - 1) / 6 : ok(de) && !ok(nd) ? (de - 0.5) / 3 : 0;
  return { atm: ok(g) ? clamp(g / 85, 0.06, 1) : 0.1, ring: ok(nc) && nc > 3 ? clamp(Math.sqrt(nc / 60), 0.12, 1) : 0, crack: owe > 0.12 ? clamp(owe) : 0, light: ok(ro) && ro > 4 ? clamp(ro / 40, 0.1, 1) : 0, storm: ok(be) ? clamp((be - 0.55) / 1.6) : 0.25 };
}
export const LEGEND = [
  ["Tamaño", "ventas del año que elijas, frente a su mejor año"], ["Aire", "margen bruto: cuanto más denso, más se queda de cada venta"], ["Anillos", "tiene más caja que deuda"], ["Grietas", "deuda alta frente a lo que gana"],
  ["Luces en la noche", "rentabilidad sobre el capital"], ["Nubes", "cuánto se mueve su acción"], ["Giro", "ritmo de crecimiento de las ventas"], ["Color y suelo", "a qué se dedica"],
];

// ---------- tipo de historia: decide la composición de la ficha y qué capítulo va primero
const STORIES = {
  rocket: ["Crecimiento acelerado", "climb"], machine: ["Máquina de caja", "right"], fortress: ["Fortaleza financiera", "orbit"], giant: ["Gigante", "horizon"], payer: ["Reparte dividendo", "orbit"],
  promise: ["Promesa sin utilidades", "eclipse"], repair: ["En reparación", "eclipse"], indebted: ["Cargada de deuda", "right"], steady: ["Paso firme", "right"], keeper: ["Administra dinero", "horizon"], estate: ["Vive de sus inmuebles", "right"], unknown: ["Poca información", "eclipse"],
};
export function storyOf(D, i, v) {
  const g = v("rev_g"), min = v("rev_min5"), nm = v("nm"), f = v("fcf_m"), ro = v("roic"), nc = v("net_cash_pct"), nd = v("nd_ebitda"), dy = v("div_yield"), cap = v("mcap"), fin = lender(D, i), estate = /^Real Estate/.test(D.industries[D.industry[i]]);
  const id = !ok(g) && !ok(nm) ? "unknown" : cap >= 2e11 && !(g >= 35) ? "giant" : fin && !(g >= 30) ? "keeper" : estate ? "estate" : nm < -3 && g >= 15 ? "promise" : nm < -3 || g <= -12 ? "repair" : g >= 25 || min >= 15 ? "rocket" : nd >= 4 ? "indebted"
    : f >= 18 || (f >= 12 && ro >= 20) ? "machine" : nc >= 15 && ro >= 8 ? "fortress" : dy >= 3 ? "payer" : "steady";
  return { id, label: STORIES[id][0], stage: STORIES[id][1] };
}

// ---------- titular: el dato más raro de esta empresa frente a todas las demás, dicho en una frase
const cents = (x) => (x >= 99.5 ? "casi todo" : `${nf(x)} centavos`), YEARS = ["cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once"];
const FACTS = [
  ["rev_min5", (x) => x >= 15, (x) => 0.93 + x / 600, (x) => [`Ningún año reciente creció menos de ${nf(Math.floor(x))} %`, "Es el peor de sus últimos ejercicios seguidos."], "growth"],
  ["rev_streak", (x) => x >= 8, (x) => 0.8 + x * 0.013, (x) => [`${x >= 11 ? "Once años o más" : YEARS[x][0].toUpperCase() + YEARS[x].slice(1) + " años"} seguidos vendiendo más`, "Sin una sola caída de ventas en ese tiempo."], "growth"],
  ["gm", (x, v) => x >= 62 && v("revenue") > 5e6 && x <= 99.9, (x) => 0.72 + (x - 60) / 190, (x) => [`De cada dólar que vende, le quedan ${cents(x)}`, "Es su margen bruto, antes de sueldos, marketing e impuestos."], "cash"],
  ["fcf_m", (x, v) => x >= 24 && x <= 95 && v("revenue") > 5e6, (x) => 0.76 + x / 330, (x) => [`${nf(x)} centavos de cada dólar terminan en su caja`, "Es caja libre: lo que queda después de operar e invertir."], "cash"],
  ["roic", (x) => x >= 28 && x <= 200, (x) => 0.77 + Math.min(x, 90) / 480, (x) => [`Gana ${nf(x)} dólares al año por cada cien que usa`, "Es su retorno sobre el capital invertido."], "cash"],
  ["net_cash_pct", (x) => x >= 30 && x <= 100, (x) => 0.74 + x / 420, (x) => [`${nf(x)} % de su precio es dinero en caja`, "Descontando toda su deuda."], "debt"],
  ["nd_ebitda", (x) => x >= 5 && x <= 40, (x) => 0.78 + Math.min(x, 20) / 130, (x) => [`Debe ${nf(x, 1)} años de sus ganancias operativas`, "Deuda neta frente a EBITDA. Es el dato que manda aquí."], "debt"],
  ["runway", (x, v) => x > 0 && x < 2 && v("nm") < 0, (x) => 0.97 - x * 0.05, (x) => [x < 1 ? `Le queda caja para unos ${nf(Math.max(1, x * 12))} meses` : `Le queda caja para año y ${x > 1.6 ? "medio largo" : "poco"}`, "Al ritmo al que la consume hoy, si no consigue más dinero."], "debt"],
  ["perf_5y", (x) => x >= 400 && x <= 20000, (x) => 0.82 + Math.log10(x) / 28, (x) => [`Un dólar de hace cinco años hoy son ${nf(1 + x / 100, 1)}`, "Es pasado: no dice nada de los próximos cinco."], "price"],
  ["off_high", (x) => x <= -60, (x) => 0.8 - x / 700, (x) => [`Perdió ${nf(-x)} % desde su máximo del año`, "Lo que importa es si también cambió el negocio."], "price"],
  ["div_growth_years", (x) => x >= 15, (x) => 0.83 + Math.min(x, 60) / 420, (x) => [`Lleva ${nf(x)} años subiendo su dividendo`, "Sin saltarse ninguno, según los datos de mercado."], "cash"],
  ["buyback", (x) => x >= 6 && x <= 40, (x) => 0.78 + x / 170, (x) => [`En un año recompró ${nf(x, 1)} % de lo que vale`, "Quien no vende termina con una parte mayor."], "cash"],
  ["rev_g", (x, v) => x >= 45 && x < 1500 && v("revenue") > 5e6, (x) => 0.79 + Math.min(x, 200) / 1300, (x) => [x >= 95 && x < 130 ? "Duplicó sus ventas en un año" : `Vende ${nf(x)} % más que hace un año`, "Compara los últimos doce meses con los anteriores."], "growth"],
  ["rev_g", (x) => x <= -20, (x) => 0.8 - x / 500, (x) => [`Vende ${nf(-x)} % menos que hace un año`, "La pregunta es si toca fondo o sigue cayendo."], "growth"],
  ["ps", (x, v) => x > 0 && x <= 0.3 && v("revenue") > 2e7, (x) => 0.86 - x / 6, (x) => [`Compras un dólar de sus ventas por ${nf(x * 100)} centavos`, "Barato por alguna razón: aquí se ve cuál puede ser."], "price"],
  ["ps", (x) => x >= 25 && x < 2000, (x) => 0.8 + Math.min(x, 100) / 900, (x) => [`Cuesta ${nf(x)} años de sus ventas`, "El precio ya da por hecho un futuro extraordinario."], "price"],
  ["founder", (x) => x >= 0.5, () => 0.735, () => ["Quien la fundó sigue al mando", "Según los cargos que publica la empresa."], "growth"],
  ["pe", (x) => x > 0 && x <= 7, (x) => 0.77 - x / 100, (x) => [`Cuesta ${nf(x, 1)} años de sus utilidades`, "Un número tan bajo suele esconder una duda del mercado."], "price"],
];
// medidas de una empresa que fabrica o vende: en un banco no significan lo mismo
const OPERATING = new Set(["gm", "fcf_m", "roic", "net_cash_pct", "nd_ebitda", "runway", "ps"]);
// lo que hay que tener cargado para que una empresa tenga la misma cara en toda la app
export const IDENTITY_IDS = [...new Set([...FACTS.map((f) => f[0]), "mcap", "revenue", "nm", "de", "beta", "div_yield"])];
// avoid: datos que ya están a la vista (por ejemplo, porque son la condición buscada)
export function catchOf(D, i, v, story, avoid = []) {
  let best = null; const bank = lender(D, i);
  for (const [id, when, weight, say, lens] of FACTS) {
    if (avoid.includes(id) || (bank && OPERATING.has(id))) continue; const x = v(id); if (!ok(x) || !when(x, v)) continue; const w = weight(x); if (!best || w > best.w) best = { w, id, lens, say: say(x) }; }
  const cap = v("mcap");
  if (cap >= 5e11 && (!best || best.w < 0.87)) { const k = smaller(D, cap); if (k > 100) best = { w: 1, id: "mcap", lens: best?.lens ?? "cash", say: [`Vale tanto como las ${nf(k)} empresas más pequeñas de aquí, juntas`, "Suma de capitalizaciones de los datos de esta aplicación."] }; }
  if (best) return { title: best.say[0], note: best.say[1], id: best.id, lens: best.lens };
  const g = v("rev_g"), nm = v("nm");
  const line = ok(g) && ok(nm) ? `Vende ${nf(Math.abs(g), 1)} % ${g >= 0 ? "más" : "menos"} y ${nm >= 0 ? `gana ${nf(nm, 1)} centavos por dólar` : `pierde ${nf(-nm, 1)} centavos por dólar`}` : ok(g) ? `Vende ${nf(Math.abs(g), 1)} % ${g >= 0 ? "más" : "menos"} que hace un año` : "Aún no hay cifras suficientes para contar su historia";
  return { title: line, note: story.id === "unknown" ? "Faltan ventas o utilidades en la fuente." : "Ningún dato suyo es extremo. Su historia está en los detalles.", id: "rev_g", lens: story.id === "keeper" ? "price" : "growth" };
}
const sums = new WeakMap();
function smaller(D, cap) { let a = sums.get(D); if (!a) { const s = Array.from(D.cols.mcap).filter((x) => x > 0).sort((x, y) => x - y); let t = 0; sums.set(D, (a = s.map((x) => (t += x)))); } let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= cap) lo = m + 1; else hi = m; } return lo; }

export function identityOf(D, i, vals, avoid) {
  const v = (id) => D.cols[id]?.[i] ?? vals?.[id] ?? NaN, look = lookOf(D, i, v), story = storyOf(D, i, v);
  return { look, story, catch: catchOf(D, i, v, story, avoid), v,
    css: { "--w-lit": legible(look.lit, clamp(look.sat, 0.35, 0.8), [0.035, 0.055, 0.09], true), "--w-ink": legible(look.lit, clamp(look.sat, 0.4, 0.85), [1, 1, 1], false), "--w-deep": css(hsl(look.hue, look.sat * 0.6, 0.06)), "--w-mid": css(hsl(look.hue, look.sat * 0.65, 0.15)), "--w-c": css(look.c), "--w-glow": css(look.glow) } };
}
