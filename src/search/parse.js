// Intérprete de ideas de inversión en español. Convierte una frase libre en criterios explícitos que el usuario ve y edita.
// No usa un modelo de lenguaje: es una gramática determinista. Lo que no entiende se devuelve en `unknown`, nunca se inventa.
import { fold } from "./text.js";
import { THEMES } from "./themes.js";
import { CONCEPTS } from "./concepts.js";
import { countryEs } from "../countries.js";

export const MAX_QUERY = 600;
const num = "(-?\\d{1,3}(?:[.,]\\d{3})+(?![\\d])|-?\\d+(?:[.,]\\d+)?)";
export function toNumber(s) {
  if (/^-?\d{1,3}(?:[.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  return Number(s.replace(",", "."));
}
const money = (x) => (x >= 1e12 ? `$${+(x / 1e12).toFixed(2)}T` : x >= 1e9 ? `$${+(x / 1e9).toFixed(2)}B` : `$${+(x / 1e6).toFixed(1)}M`);

// ---------- métricas con número: [id, unidad, etiqueta, alias, escala]
export const METRICS = [
  ["rev_min5", "%", "Ventas: peor de los últimos 5 años", "peor ano (?:de|en) ventas"],
  ["rev_min3", "%", "Ventas: peor de los últimos 3 años", "(?!)"],
  ["rev_min10", "%", "Ventas: peor de los últimos 10 años", "(?!)"],
  ["fcf_pos5", "%", "Años con caja libre positiva", "(?!)"],
  ["ni_pos5", "%", "Años con utilidad", "(?!)"],
  ["rev_streak", "", "Años seguidos vendiendo más", "anos (?:seguidos )?(?:creciendo|de crecimiento)"],
  ["rev_fwd_g", "%", "Crecimiento esperado de ventas", "crecimiento (?:esperado|estimado|proyectado|futuro)(?: de(?: las)? ventas)?"],
  ["ni_g", "%", "Crecimiento de la utilidad", "crecimiento (?:de|del|en)(?: la| las| los)? (?:utilidad(?:es)?|beneficios?|ganancias?)(?: netas?)?"],
  ["fcf_g", "%", "Crecimiento de la caja libre", "crecimiento (?:de|del|en)(?: la| el)? (?:flujo(?: de caja)?|caja)(?: libre)?"],
  ["rev_cagr5", "%", "Crecimiento de ventas a 5 años", "crecimiento (?:de (?:las )?)?ventas (?:a|de|en) (?:5|cinco) anos|ventas a (?:5|cinco) anos|cagr"],
  ["rev_g", "%", "Crecimiento de ventas", "crecimiento(?: anual)?(?: de(?: las| los)? (?:ventas|ingresos))?|(?:ventas|ingresos) crec(?:en|iendo)|cre(?:cen|ciendo|cer|ce|zcan)"],
  ["gm", "%", "Margen bruto", "margen(?:es)? brutos?"],
  ["om", "%", "Margen operativo", "margen(?:es)? operativos?"],
  ["fcf_m", "%", "Margen de flujo libre", "margen(?:es)? (?:de )?(?:fcf|flujo(?: de caja)? libre|caja libre)"],
  ["ebitda_m", "%", "Margen EBITDA", "margen(?:es)? ebitda"],
  ["nm", "%", "Margen neto", "margen(?:es)? netos?|rentabilidad neta"],
  ["roic", "%", "ROIC", "roic|retorno sobre (?:el )?capital(?: invertido)?"],
  ["roce", "%", "ROCE", "roce"],
  ["roe", "%", "ROE", "roe|retorno sobre (?:el )?patrimonio"],
  ["roa", "%", "ROA", "roa|retorno sobre activos"],
  ["fcf_yield", "%", "Rendimiento de flujo libre", "fcf yield|(?:rendimiento|yield) (?:de |del )?(?:fcf|flujo(?: de caja)? libre)"],
  ["div_yield", "%", "Dividendo", "(?:rendimiento (?:por|de|del) )?dividendos?|dividend yield"],
  ["nd_ebitda", "x", "Deuda neta / EBITDA", "deuda(?: neta)? ?(?:/|sobre|a) ?ebitda"],
  ["ev_ebitda", "x", "EV/EBITDA", "ev ?/? ?ebitda"],
  ["ps", "x", "Precio / ventas", "p ?/ ?s|ps|precio ?(?:/|sobre|a) ?ventas"],
  ["pfcf", "x", "Precio / caja libre", "p ?/ ?fcf|precio ?(?:/|sobre|a) ?(?:caja|flujo(?: de caja)?) libre"],
  ["pe", "x", "P/E", "p ?/ ?e|pe|per|precio ?(?:/|sobre|a) ?(?:beneficios?|utilidad(?:es)?|ganancias?)"],
  ["pb", "x", "Precio / valor en libros", "p ?/ ?(?:b|vl)|pb|precio ?(?:/|sobre|a) ?(?:valor en )?libros"],
  ["peg", "x", "PEG", "peg"],
  ["de", "x", "Deuda / patrimonio", "deuda ?(?:/|sobre|a) ?(?:patrimonio|capital)|apalancamiento"],
  ["cr", "x", "Liquidez a corto plazo", "liquidez corriente|current ratio|razon corriente"],
  ["capex_rev", "%", "Inversión / ventas", "capex(?: ?(?:/|sobre) ?ventas)?"],
  ["payout", "%", "Reparto de utilidad", "payout"],
  ["div_growth_years", "", "Años subiendo el dividendo", "anos (?:aumentando|subiendo|incrementando)(?: el| su)? dividendo"],
  ["employees", "", "Empleados", "empleados|trabajadores"],
  ["rd_rev", "%", "I+D / ventas", "i ?\\+ ?d|investigacion y desarrollo|r ?& ?d"],
  ["insider_pct", "%", "Insiders", "insiders?|directivos"],
  ["inst_pct", "%", "Institucionales", "institucionales|fondos institucionales"],
  ["short_pct", "%", "Vendido en corto", "short interest|(?:vendid[ao]s?|posiciones?) en corto|short"],
  ["shares_g3", "%", "Dilución anual (EE. UU.)", "dilucion"],
  ["buyback", "%", "Recompras", "recompras?(?: de acciones)?"],
  ["piotroski", "", "Piotroski", "piotroski|f-?score"],
  ["altman", "", "Altman Z", "altman(?: z)?"],
  ["beta", "", "Beta", "beta"],
  ["off_high", "%", "Distancia al máximo de 52 semanas", "(?:caida|distancia) (?:desde|al?|del) (?:su |el )?maximo"],
  ["perf_1y", "%", "Precio a 1 año", "(?:rendimiento|retorno|subida) (?:del ultimo ano|en un ano|a un ano|a 1 ano)"],
  ["revenue", "$", "Ventas", "ventas|ingresos|facturacion"],
  ["mcap", "$", "Capitalización", "capitalizacion(?: de mercado| bursatil)?|market cap|valor de mercado|valgan|valor bursatil|cap\\.?"],
].map(([id, unit, label, alias]) => ({ id, unit, label, alias }));
const byId = Object.fromEntries(METRICS.map((m) => [m.id, m]));

const GE = "(?:>=?|≥|no (?:sean? |esten? )?(?:menor(?:es)?|inferior(?:es)?)(?: a| al| que| de| del)?|no menos (?:de|del|que)|(?:mayor(?:es)?|superior(?:es)?)(?: o igual)?(?: a| al| que| de| del)?|(?:por )?(?:encima|arriba) (?:de|del)|mas (?:de|del|que)|sobre|minimo(?: de| del)?|(?:de )?al menos|de por lo menos|por lo menos|desde|supere?n? (?:el |los )?)";
const LE = "(?:<=?|≤|(?:menor(?:es)?|inferior(?:es)?)(?: o igual)?(?: a| al| que| de| del)?|(?:por )?debajo (?:de|del)|menos (?:de|del|que)|maximo(?: de| del)?|como maximo|hasta|no mas (?:de|del)|(?:que )?no supere?n?(?: el| los)?|no (?:sean? |esten? )?(?:mayor(?:es)?|superior(?:es)?)(?: a| al| que| de| del)?)";
const UNIT = "\\s*(%|por ?ciento|x\\b|veces|mil millones|mil m\\b|billones|billon|trillones|bn\\b|b\\b|t\\b|millones|millon|mm\\b|m\\b|k\\b|mil\\b)?(?:\\s*(?:de )?(?:dolares|usd|us\\$|\\$))?";
const SCALE = { "mil millones": 1e9, "mil m": 1e9, billones: 1e12, billon: 1e12, trillones: 1e12, t: 1e12, bn: 1e9, b: 1e9, millones: 1e6, millon: 1e6, mm: 1e6, m: 1e6, k: 1e3, mil: 1e3 };
const cash = (v, u) => (SCALE[u] ? v * SCALE[u] : v < 1e5 ? v * 1e6 : v); // "ventas > 500" se lee como millones

// ---------- frases cualitativas → condición explícita (umbral visible y editable)
// [patrón, condiciones, etiqueta, contraria]. "contraria" es lo que significa la frase negada ("que no paguen dividendo"):
//   sin indicar → se invierte la comparación si hay una sola condición; null → no tiene un contrario claro y se avisa.
const c = (id, op, a, b) => ({ id, op, a, b });
const QUAL = [
  ["(?:sin(?: nada de)?|con cero|cero) deudas?(?! (?:excesiv|elevad|alt|grand))|deuda cero|libres? de deuda|caja neta|mas (?:caja|efectivo) que deuda|no (?:tengan?|tienen?) (?:nada de )?deudas?(?! (?:excesiv|elevad|alt|grand))", [c("net_cash_pct", ">=", 0)], "Más caja que deuda"],
  ["(?:poca o (?:ninguna|nada de)|poca|baja|escasa|apenas|bajo nivel de) deuda|deuda (?:baja|moderada|escasa|controlada)|poco endeudad[ao]s?|bajo (?:endeudamiento|apalancamiento)|(?:balance|finanzas) (?:solido|solidas|sano|sanas|fuerte)s?", [c("de", "<=", 0.5)], "Poca deuda"],
  ["(?:(?:muy|altamente|demasiado|tan) )?endeudad[ao]s?|(?:mucha|tanta|demasiada|alta|gran|excesiva) deuda|deuda (?:alta|elevada|excesiva|grande)|(?:alto|mucho|demasiado) (?:endeudamiento|apalancamiento)", [c("de", ">=", 1.5)], "Muy endeudadas"],
  ["(?:tengan?|tienen?|tener) deudas?|(?<=ni )deudas?(?! (?:excesiv|elevad|alt|grand))", [c("net_cash_pct", "<=", 0)], "Más deuda que caja"],
  ["(?:muy|super|ultra) barat[ao]s?|(?:gangas?|infravalorad[ao]s?|subvaluad[ao]s?|subvalorad[ao]s?)", [c("ev_ebitda", "between", 0, 8), c("fcf_yield", ">=", 6)], "Muy baratas", null],
  ["barat[ao]s?|precio razonable|value|buen precio|a descuento", [c("ps", "<=", 2), c("fcf_yield", ">=", 4)], "Baratas", null],
  ["(?:muy )?(?:car[ao]s|sobrevalorad[ao]s?|sobrevaluad[ao]s?)", [], "Caras", null],
  ["(?:poco|bajo|escaso|lento) crecimiento|crecimiento (?:bajo|lento|escaso|debil)|cre(?:cen|cer|ciendo|ce|zcan) (?:poco|lento|lentamente)", [c("rev_g", "<=", 5)], "Crecimiento bajo"],
  ["(?:hiper ?crecimiento|cre(?:cen|cer|ciendo|ce|zcan) (?:muy|super) rapid[ao](?:mente)?|crecimiento (?:explosivo|muy alto|acelerado))", [c("rev_g", ">=", 30)], "Hipercrecimiento"],
  ["(?:crecimiento|cre(?:cen|cer|ciendo|ce|zcan)) (?:a |de |en )?(?:un )?(?:ritmo de )?dos digitos|(?:crecimiento|cre(?:cen|cer|ciendo|ce|zcan)) (?:a |de |en )?(?:un )?(?:ritmo de )?doble digito", [c("rev_g", ">=", 10)], "Crecimiento de doble dígito"],
  ["(?:alto|fuerte|gran|buen) crecimiento|crecimiento (?:alto|fuerte|elevado)|cre(?:cen|cer|ciendo|ce|zcan) (?:rapid[ao](?:mente)?|mucho|bien|fuerte)|de crecimiento|growth", [c("rev_g", ">=", 15)], "Crecimiento alto"],
  ["crecimiento (?:estable|constante|sostenido)|cre(?:cen|cer|ciendo|ce|zcan) (?:de forma )?(?:estable|constante|sostenid[ao])(?:mente)?", [c("rev_cagr5", ">=", 8), c("rev_g", ">=", 5)], "Crecimiento sostenido", null],
  ["(?:que )?(?:hayan?|han) crecido(?: (?:en|sus|las|de))*(?: (?:ventas|ingresos))?|(?:que )?(?:aument|increment)(?:en|an|ado|ando) (?:sus |las )?(?:ventas|ingresos)|(?:hayan?|han) (?:aumentado|incrementado|subido) (?:sus |las )?(?:ventas|ingresos)", [c("rev_g", ">=", 5)], "En crecimiento"],
  ["en crecimiento|(?:que )?(?:crezcan|crecen)(?! (?:mas|menos|muy|a |al |entre|por|un ))", [c("rev_g", ">=", 5)], "En crecimiento"],
  ["(?:bajo|bajos|poco|escaso) margen(?:es)?(?: brutos?)?|margen(?:es)? (?:brutos? )?(?:bajo|escaso)s?", [c("gm", "<=", 20)], "Margen bruto bajo"],
  ["(?:(?:alto|altos|buen|buenos|gran|grandes) margen(?:es)?(?: brutos?)?|margen(?:es)? (?:brutos? )?(?:alto|elevado|bueno)s?)", [c("gm", ">=", 50)], "Margen bruto alto"],
  ["poco rentables?|(?:baja|poca|escasa) rentabilidad", [c("roic", "<=", 5)], "Baja rentabilidad sobre capital"],
  ["(?:alta|buena|gran) rentabilidad|muy rentables?|alta calidad|(?:de )?calidad|compounders?", [c("roic", ">=", 15)], "Alta rentabilidad sobre capital"],
  ["sin perdidas|rentables?|con (?:ganancias|utilidades|beneficios)|(?:que )?(?:gan(?:en|an|ando|ar)) dinero", [c("nm", ">=", 0)], "Con utilidad neta"],
  ["(?:con|en|tengan?|tienen?|den|dan|registren|registran) perdidas|(?<=ni )perdidas|(?:que )?(?:pierd(?:en|an)|perd(?:iendo|er|ido)) dinero", [c("nm", "<=", 0)], "Con pérdidas"],
  ["(?:que )?gener(?:an|en|adoras? de|ando|a|e|ar) (?:caja|efectivo|flujo(?: de caja)?)(?: libre)? positiv[ao]s?|(?:caja|efectivo)(?: libre)? positiv[ao]s?", [c("fcf_m", ">=", 0)], "Caja libre positiva"],
  ["(?:cumpl\\w+ )?(?:con )?(?:la )?regla del (?:40|cuarenta)|rule of 40", [c("rule40", ">=", 40)], "Regla del 40"],
  ["dividendos? (?:creciente|que (?:crec|sub)\\w+)s?|(?:que )?(?:aument|sub|increment)\\w+ (?:el |su |sus )?dividendos?", [c("div_growth_years", ">=", 5)], "Dividendo creciente (5 años o más)"],
  ["(?:(?:que )?(?:esten? |se esten? )?aceler\\w+(?: (?:sus?|las|el) (?:ventas|crecimiento))?|crecimiento acelerad[ao])", [c("accel", ">=", 0)], "Ventas acelerando"],
  ["(?:que )?gener(?:an|en|adoras? de|ando|a|e|ar) (?:mucha |buena )?(?:caja|efectivo|flujo(?: de caja)?)(?: libre)?|flujo(?: de caja)?(?: libre)? positivo", [c("fcf_m", ">=", 5)], "Generan caja", [c("fcf_m", "<=", 0)]],
  ["(?:que )?quem(?:an|en|a|e|ar|ando) (?:caja|efectivo|dinero)|flujo(?: de caja)?(?: libre)? negativo", [c("fcf_m", "<=", 0)], "Queman caja"],
  ["(?:decrec\\w+|crecimiento (?:de ventas )?negativo|(?:ventas|ingresos) (?:cayendo|en caida|a la baja|decrecientes))", [c("rev_g", "<=", 0)], "Ventas en caída"],
  ["(?:sin|que no|no) (?:diluci?o?n?|diluy?[ae]n?(?: (?:al accionista|a (?:los|sus) accionistas))?|emit[ae]n acciones)", [c("buyback", ">=", 0)], "No emiten acciones en neto"],
  ["(?:que )?dilu(?:yan|yen|ya|ye|ir)(?: (?:al accionista|a (?:los|sus) accionistas))?|diluciones|dilucion", [c("buyback", "<=", 0)], "Emiten acciones en neto"],
  ["(?:que )?recompr(?:an|en|a|ando)(?: (?:sus )?acciones)?|(?:con )?recompras(?: de acciones)?", [c("buyback", ">=", 1)], "Recompran acciones"],
  ["sin dividendos?", [c("div_yield", "<=", 0.01)], "Sin dividendo"],
  ["(?:poco|bajo|escaso) dividendo|dividendo (?:bajo|escaso|pequeno)", [c("div_yield", "between", 0.01, 2)], "Dividendo bajo", null],
  ["(?:con|que (?:paguen|pagan|den|repartan|reparten)) (?:buen(?:os)? |altos? )?dividendos?|(?:buen(?:os)? |altos? )?dividendos?|dividenderas?", [c("div_yield", ">=", 2)], "Pagan dividendo", [c("div_yield", "<=", 0.01)]],
  ["(?:(?:dirigid[ao]s? por|con|lideradas? por) )?(?:su |sus |el |un )?fundador(?:es)?(?: al mando)?|fundador(?:es)? al mando|founder[- ]led", [c("founder", ">=", 1)], "Dirigida por su fundador", [c("founder", "<=", 0)]],
  ["(?:con )?(?:piel en el juego|skin in the game|insiders? (?:altos?|comprometidos?|con participacion)|directivos? (?:accionistas?|con acciones))", [c("insider_pct", ">=", 10)], "Directivos con ≥10%"],
  ["(?:poco (?:conocid[ao]s?|seguid[ao]s?|descubiert[ao]s?)|desconocid[ao]s?|olvidad[ao]s?|bajo el radar|under the radar|joyas? ocultas?)", [c("inst_pct", "<=", 20)], "Poca presencia institucional"],
  ["cerca de (?:sus? )?minimos?(?: de (?:52 semanas|un ano))?|en minimos", [c("off_low", "<=", 15)], "Cerca de mínimos de 52 semanas"],
  ["(?:que hayan caido|hayan caido|que cayeron|muy caid[ao]s?|castigad[ao]s?|golpead[ao]s?|desplomad[ao]s?)(?: mucho)?", [c("off_high", "<=", -40)], "Caída ≥40% desde máximos"],
  ["(?:con )?momentum|en tendencia alcista|(?:que )?(?:esten|estan|vienen) subiendo", [c("perf_1y", ">=", 25)], "Precio al alza"],
  ["(?:analistas|estimados|estimaciones) (?:subiendo|al alza|mejorando)|revisiones? al alza", [c("eps_rev30", ">=", 1)], "Analistas suben estimados"],
  ["(?:alta|mucha|fuerte) (?:inversion en )?(?:i ?\\+ ?d|innovacion|investigacion)|innovador[ae]s?|innovadores|disruptiv[ao]s?", [c("rd_rev", ">=", 10)], "Alta inversión en I+D"],
  ["(?:poco volatiles?|baja volatilidad|defensiv[ao]s?|estables?)", [c("beta", "<=", 0.8)], "Baja volatilidad"],
  ["(?:muy )?volatil(?:es)?|(?:alta|mucha) volatilidad", [c("beta", ">=", 1.3)], "Alta volatilidad"],
];

// ---------- tamaño (USD)
const SIZE = [
  ["nano ?caps?", c("mcap", "<=", 5e7), "Nano caps"],
  ["micro ?caps?|muy pequen[ao]s?|diminut[ao]s?", c("mcap", "<=", 3e8), "Micro caps (hasta $300M)"],
  ["small (?:y|and|&|o) mid ?caps?|small[ /-]mid ?caps?|smid", c("mcap", "between", 3e8, 1e10), "Small y mid caps"],
  ["small ?caps?|(?:empresas |companias |acciones )?(?:pequen[ao]s?|chic[ao]s?)", c("mcap", "between", 3e8, 2e9), "Small caps ($300M–$2B)"],
  ["mid ?caps?|(?:empresas |companias |acciones )?median[ao]s?", c("mcap", "between", 2e9, 1e10), "Mid caps ($2B–$10B)"],
  ["mega ?caps?|gigantes?", c("mcap", ">=", 2e11), "Mega caps (≥$200B)"],
  ["(?:large|big) ?caps?|(?:empresas |companias |acciones )?grandes?|blue ?chips?", c("mcap", ">=", 1e10), "Grandes (≥$10B)"],
];

// ---------- lugares
const PLACES = {
  "United States": "estados unidos|ee ?\\.? ?uu ?\\.?|eeuu|usa|us|estadounidenses?|norteamerican[ao]s?|american[ao]s?", China: "china|chin[ao]s?", India: "india|indi[ao]s|hindues?",
  Japan: "japon|japones(?:es|as|a)?", "South Korea": "corea(?: del sur)?|corean[ao]s?|surcorean[ao]s?", Taiwan: "taiwan|taiwanes(?:es|as|a)?", "Hong Kong": "hong ?kong",
  Singapore: "singapur|singapurenses?", Indonesia: "indonesia|indonesi[ao]s", Malaysia: "malasia|malasi[ao]s", Thailand: "tailandia|tailandes(?:es|as|a)?", Vietnam: "vietnam|vietnamitas?", Philippines: "filipinas?",
  Australia: "australia|australian[ao]s?", "New Zealand": "nueva zelanda|neozelandes(?:es|as|a)?", Canada: "canada|canadienses?", Mexico: "mexico|mexican[ao]s?", Brazil: "brasil|brasilen[ao]s?",
  Chile: "chile|chilen[ao]s?", Colombia: "colombia|colombian[ao]s?", Peru: "peru|peruan[ao]s?", Argentina: "argentina|argentin[ao]s", Venezuela: "venezuela|venezolan[ao]s?",
  "United Kingdom": "reino unido|uk|inglaterra|britanic[ao]s?|ingles(?:es|as|a)?", Germany: "alemania|aleman(?:es|as|a)?", France: "francia|frances(?:es|as|a)?", Spain: "espana|espanol(?:es|as|a)?", Italy: "italia|italian[ao]s?",
  Netherlands: "holanda|paises bajos|holandes(?:es|as|a)?", Switzerland: "suiza|suiz[ao]s", Sweden: "suecia|suec[ao]s", Norway: "noruega|norueg[ao]s", Denmark: "dinamarca|danes(?:es|as|a)?", Finland: "finlandia|finlandes(?:es|as|a)?",
  Poland: "polonia|polac[ao]s", Portugal: "portugal|portugues(?:es|as|a)?", Belgium: "belgica|belgas?", Austria: "austria|austriac[ao]s", Ireland: "irlanda|irlandes(?:es|as|a)?", Greece: "grecia|grieg[ao]s", Turkey: "turquia|turc[ao]s",
  Israel: "israel|israelies?", "Saudi Arabia": "arabia saudita|saudi(?:es|tas?)?", "United Arab Emirates": "emiratos(?: arabes)?|dubai", "South Africa": "sudafrica|sudafrican[ao]s?", Egypt: "egipto|egipci[ao]s", Nigeria: "nigeria|nigerian[ao]s?", Pakistan: "pakistan|pakistanies?",
};
const EU = ["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czech Republic", "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Iceland", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Malta", "Netherlands", "Norway", "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain", "Sweden", "Switzerland", "United Kingdom"];
const LATAM = ["Argentina", "Brazil", "Chile", "Colombia", "Mexico", "Peru", "Panama", "Uruguay", "Venezuela", "Dominican Republic", "El Salvador"];
const SEA = ["Indonesia", "Malaysia", "Philippines", "Singapore", "Thailand", "Vietnam", "Cambodia"];
const ASIA = ["China", "India", "Japan", "South Korea", "Taiwan", "Hong Kong", ...SEA, "Pakistan", "Bangladesh", "Sri Lanka", "Macau", "Kazakhstan"];
const REGIONS = [
  ["sudeste asiatico", "Sudeste asiático", SEA], ["europa|europe[ao]s?|union europea", "Europa", EU], ["(?:paises )?nordic[ao]s?|escandinav(?:ia|[ao]s?)", "Nórdicos", ["Sweden", "Norway", "Denmark", "Finland", "Iceland"]],
  ["latinoamerica(?:n[ao]s?)?|america latina|latam|sudamerica(?:n[ao]s?)?", "Latinoamérica", LATAM], ["asia|asiatic[ao]s?", "Asia", ASIA], ["norteamerica|america del norte", "Norteamérica", ["United States", "Canada"]],
  ["africa|african[ao]s?", "África", ["South Africa", "Egypt", "Nigeria", "Kenya", "Morocco", "Ghana", "Botswana", "Tunisia", "Uganda", "Zambia", "Ivory Coast", "Rwanda"]],
  ["medio oriente|oriente medio", "Medio Oriente", ["Israel", "Saudi Arabia", "United Arab Emirates", "Qatar", "Kuwait", "Oman", "Bahrain", "Jordan"]],
  ["(?:mercados? |paises )?emergentes", "Emergentes", ["China", "India", "Taiwan", "South Korea", "Brazil", "Mexico", "Chile", "Colombia", "Peru", "South Africa", "Egypt", "Turkey", "Poland", "Greece", "Hungary", "Czech Republic", "Saudi Arabia", "United Arab Emirates", "Qatar", "Kuwait", ...SEA.filter((x) => x !== "Singapore")]],
];

// ---------- industrias (nombres de TradingView en meta.industries / meta.sectors)
const INDUSTRIES = [
  ["semiconductores?|chips|microchips", "Semiconductores", ["Semiconductors", "Electronic Production Equipment"]],
  ["software", "Software", ["Packaged Software", "Internet Software/Services"]],
  ["biotecnologicas?|biotecnologia|biotech", "Biotecnología", ["Biotechnology"]],
  ["farmaceuticas?|farma|pharma", "Farmacéuticas", ["Pharmaceuticals: Major", "Pharmaceuticals: Other", "Pharmaceuticals: Generic", "Biotechnology"]],
  ["bancos?|bancari[ao]s?", "Bancos", ["Major Banks", "Regional Banks", "Savings Banks"]],
  ["aseguradoras?", "Aseguradoras", ["Life/Health Insurance", "Multi-Line Insurance", "Property/Casualty Insurance", "Specialty Insurance", "Insurance Brokers/Services"]],
  ["(?:empresas )?mineras?|mineria", "Minería", ["Precious Metals", "Other Metals/Minerals", "Coal", "Steel", "Aluminum"]],
  ["aerolineas?", "Aerolíneas", ["Airlines"]], ["automotrices|automotriz|fabricantes? de (?:autos?|coches?|carros?)|autopartes", "Automotriz", ["Motor Vehicles", "Auto Parts: OEM", "Automotive Aftermarket"]],
  ["restaurantes?", "Restaurantes", ["Restaurants"]], ["supermercados?", "Supermercados", ["Food Retail", "Discount Stores"]],
  ["retail|minoristas?|tiendas?", "Minoristas", ["Apparel/Footwear Retail", "Department Stores", "Discount Stores", "Specialty Stores", "Internet Retail", "Food Retail", "Drugstore Chains", "Electronics/Appliance Stores", "Home Improvement Chains", "Catalog/Specialty Distribution"]],
  ["ropa|moda|calzado|textil(?:es)?", "Ropa y calzado", ["Apparel/Footwear", "Apparel/Footwear Retail", "Textiles"]],
  ["alimentos?|alimentarias?|comida", "Alimentos", ["Food: Major Diversified", "Food: Meat/Fish/Dairy", "Food: Specialty/Candy", "Food Distributors", "Agricultural Commodities/Milling"]],
  ["bebidas?", "Bebidas", ["Beverages: Alcoholic", "Beverages: Non-Alcoholic"]],
  ["telecom(?:unicaciones)?|telefonicas?", "Telecomunicaciones", ["Major Telecommunications", "Specialty Telecommunications", "Wireless Telecommunications", "Telecommunications Equipment"]],
  ["inmobiliarias?", "Inmobiliarias", ["Real Estate Development", "Real Estate Investment Trusts", "Homebuilding"]],
  ["electricas?|utilities|servicios publicos", "Servicios públicos", ["Electric Utilities", "Gas Distributors", "Water Utilities", "Alternative Power Generation"]],
  ["quimicas?", "Químicas", ["Chemicals: Agricultural", "Chemicals: Major Diversified", "Chemicals: Specialty"]],
  ["maquinaria|industriales", "Maquinaria e industria", ["Industrial Machinery", "Trucks/Construction/Farm Machinery", "Industrial Specialties", "Electrical Products", "Metal Fabrication"]],
  ["tecnologi(?:a|cas?)|tech", "Tecnología", null, ["Technology Services", "Electronic Technology"]],
  ["(?:sector )?salud|sanitarias?|healthcare", "Salud", null, ["Health Services", "Health Technology"]],
  ["financieras?|finanzas", "Finanzas", null, ["Finance"]], ["energeticas?|(?:sector )?energia", "Energía", null, ["Energy Minerals", "Utilities"]],
  ["consumo", "Consumo", null, ["Consumer Durables", "Consumer Non-Durables", "Consumer Services", "Retail Trade"]],
];

const FILL = new Set(("a al algo algun alguna algunas acciones accion alto alta altos asi aunque buen buena buenas buenos busca buscame buscar busco cada casi como con compania companias cosas cual cuales cuando cuya cuyas cuyo cuyos dame de del " +
  "desde donde el ella ellas ellos empresa empresas en encuentra encuentrame entre es esa esas ese eso esos esta estan estas este esten esto estos fabrican fabriquen fabricantes haga hagan hacen hacer hay idea ideas invertir inversion la las le les lo los " +
  "lista listame mas me mercado mercados mejor mejores mis mucha muchas mucho muchos muestra muestrame mundo mundial muy necesito negocio negocios ni no nos o otra otras otro otros para pero pequeno poder podria podrian pueda puedan pueden por porque " +
  "aparezcan aparezca salgan muestren positivo positiva positivos positivas anual anuales anualmente mensual vigente vigentes rescatar actual actuales ademas tambien tipo estilo etc entonces quisiera gustaria deseo deberian debe deben gente dias epoca era ante frente " +
  "posible potencial presencia probabilidad proximo proximas proxima productoras productores que quiero relacionadas relacionados sea sean sector ser si sin sobre solo son su sus tal tambien tan te tenga tengan tienen tiene tipo toda todas todo todos trabajen trabajan " +
  "un una unas uno unos vea vendan venden vende y ya yo e u se expuestas expuestos dedicadas dedicadan dedican dediquen dedicados cotizan cotizadas cotice coticen bolsa bolsas horizonte plazo largo corto medio relacion relaciones exposicion vinculo vinculos contacto anos ano ganar dinero dolares usd nivel niveles industria industrias").split(" "));
// Una negación alcanza a la condición si entre ambas solo hay palabras de enlace: "que no | paguen | dividendo".
const NEGATOR = "sin|no(?! solo| obstante)|ni|nunca|tampoco|nada(?: de)?|excepto|salvo|menos|fuera de|evit\\w*|exclu\\w+|descart\\w+";
const LINK = "quiero|quisiera|queremos|busco|deseo|me|interes\\w+|gust\\w+|sea|sean|son|es|este|esten|esta|estan|tenga|tengan|tiene|tienen|tener|haya|hayan|han|hay|sigan?|siguen?|pagado|tenido|repartido|pague|paguen|paga|pagan|pagar|repart\\w+|den|dan|dar|ofre\\w+|registr\\w+|invert\\w+|inviert\\w+|incluy\\w+|incluir|cotic\\w+|cotiz\\w+|vengan|vienen|operen?|" +
  "sector|paises|pais|industria|industrias|empresas?|companias?|acciones|accion|negocios?|firmas?|valores|que|de|del|en|con|a|al|la|las|los|el|lo|un|una|unas|unos|su|sus|ningun[ao]?|exposicion|relacion|relaciones|vinculos?|contacto|historial|presencia|politica|todavia|aun|ya|muy|tan|demasiad[ao]s?|excesiv[ao]s?";
const NEG = new RegExp(`(?<![a-z0-9])(?:${NEGATOR})\\s+(?:(?:${LINK}|ni)\\s+)*$`);
// Hay una negación en la misma frase, pero con palabras que no conozco en medio ("que no dependan de China", "sin caer en
// mínimos"): aplicar la condición podría devolver justo lo contrario, así que no se aplica y se avisa.
const FAR = new RegExp(`(?<![a-z0-9])(?:(?:no|nunca|tampoco|ni|evit\\w*|exclu\\w+|descart\\w+)(?! (?:solo|obstante))|sin(?= [a-z]+[aei]r(?:se)? ))((?:\\s+(?!(?:y|e|o|u|pero|aunque|sino)\\s)[a-z0-9./&+-]+){1,6})\\s+$`);
const ONLY = new RegExp(`(?<![a-z0-9])no (?:solo|solamente|unicamente)\\s+(?:(?:${LINK})\\s+)*$`);
const REJECT = /(?<![a-z0-9])(?:no (?:quiero|busco|queremos|me (?:interes\w+|gust\w+))|evit\w*|exclu\w+|descart\w+)(?![a-z0-9])/;
// palabras financieras sueltas: buscarlas en la descripción de la empresa no dice nada, así que se avisa
const FINANCE = /^(?:mayor(?:es)?|menor(?:es)?|superior(?:es)?|inferior(?:es)?|crec\w*|crezca\w*|deudas?|caja|dividendos?|margen(?:es)?|ventas|ingresos|utilidad(?:es)?|beneficios?|perdidas?|ganancias?|rentab\w*|recompra\w*|subid[ao]s?|subir|caido|precio|riesgo|digitos?|doble)$/;
const FLIP = { ">=": "<=", "<=": ">=" };
const YEARS = { un: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20 };
const B = "(?<![a-z0-9])", E = "(?![a-z0-9])";
const rx = (s, f = "") => new RegExp(B + "(?:" + s + ")" + E, f);
const compiled = {
  metric: METRICS.map((m) => {
    const link = "(?:\\s+(?:de|del|sea|es|esta|este|que sea|anual|este|a|al))*\\s*";
    return { m, rules: [
      [new RegExp(`${B}(?:${m.alias})${link}(?:de )?entre(?: el| los)?\\s*\\$?${num}${UNIT}\\s*(?:y|a|-)(?: el| los)?\\s*\\$?${num}${UNIT}`), "between"],
      [new RegExp(`${B}(?:${m.alias})${link}${GE}\\s*\\$?${num}${UNIT}\\s*(?:,|y|e|pero)?\\s*(?:que )?${LE}\\s*\\$?${num}${UNIT}`), "between"],
      [new RegExp(`${B}(?:${m.alias})${link}${GE}\\s*\\$?${num}${UNIT}`), ">="],
      [new RegExp(`${B}(?:${m.alias})${link}${LE}\\s*\\$?${num}${UNIT}`), "<="],
      [new RegExp(`${GE}\\s*\\$?${num}${UNIT}\\s+(?:de |del |en )(?:el |la |los |las )?(?:${m.alias})${E}`), ">="],
      [new RegExp(`${LE}\\s*\\$?${num}${UNIT}\\s+(?:de |del |en )(?:el |la |los |las )?(?:${m.alias})${E}`), "<="],
      ...(m.id === "mcap" || m.id === "pe" || m.id === "ps" ? [] : [[new RegExp(`${B}(?:${m.alias})${link}\\s*${num}\\s*%`), ">="]]),
    ] };
  }),
  qual: QUAL.map(([p, conds, label, opposite]) => ({ re: rx(p), conds, label, opposite: opposite !== undefined ? opposite : conds.length === 1 && FLIP[conds[0].op] ? [{ ...conds[0], op: FLIP[conds[0].op] }] : null })),
  size: SIZE.map(([p, cond, label]) => ({ re: rx(p), cond, label })),
  themes: THEMES.map((t) => ({ t, re: rx(t.es.join("|")), len: Math.max(...t.es.map((x) => x.length)) })).sort((a, b) => b.len - a.len),
  regions: REGIONS.map(([p, label, list]) => ({ re: rx(p), label, list })),
  places: Object.entries(PLACES).map(([name, p]) => ({ re: rx(p), name })),
  industries: INDUSTRIES.map(([p, label, industries, sectors]) => ({ re: rx(p), label, industries, sectors })),
};

const concepts = CONCEPTS.map((x) => ({ ...x, re: rx(x.es.join("|")) }));

export function conditionLabel(x) {
  const m = byId[x.id], u = m?.unit ?? (["net_cash_pct","off_low","eps_rev30","rule40","accel"].includes(x.id) ? "%" : "");
  const f = (v) => (u === "$" ? money(v) : `${+(+v).toFixed(2)}${u === "%" ? "%" : u === "x" ? "×" : ""}`);
  const name = x.name ?? m?.label ?? ({ net_cash_pct: "Caja neta / capitalización", founder: "Fundador al mando", off_low: "Sobre su mínimo de 52 semanas", rule40: "Crecimiento + margen de caja", accel: "Aceleración de ventas", eps_rev30: "Revisión de estimados a 30 días" })[x.id] ?? x.id;
  if (x.kind === "rel") return `${name} ${x.op === ">=" ? "por encima" : "por debajo"} de su industria`;
  if (/^(?:fcf|ni)_pos5$/.test(x.id) && x.op === ">=" && x.a === 100) return x.id === "fcf_pos5" ? "Caja libre positiva cada año (últimos 5)" : "Con utilidad cada año (últimos 5)";
  if (/^rev_min/.test(x.id) && x.op === ">=") return `Ventas ${x.a > 0 ? `+${f(x.a)} o más` : x.a === 0 ? "al alza" : `${f(x.a)} o mejor`} en cada uno de los últimos ${x.id.slice(7)} años`;
  if (x.op === ">=" && x.a === 0 && x.id === "fcf_m") return "Genera caja libre";
  if (x.id === "founder") return x.op === "<=" ? "Sin fundador al mando" : name;
  return `${name} ${x.op === "between" ? `${f(x.a)} – ${f(x.b)}` : `${x.op === ">=" ? "≥" : "≤"} ${f(x.a)}`}`;
}

// nombre corto de cualquier criterio
export const criterionLabel = (c) => (c.kind === "metric" || c.kind === "rel" ? conditionLabel(c) : c.label);

const N = `(\\d{1,2}|${Object.keys(YEARS).join("|")})`;
const TAIL = "(?: (?:vigentes|disponibles|recientes|seguidos|consecutivos|posibles|pasados|que (?:haya|hay|existan?|tengan?|se (?:pued[ae]n?|logren?) \\w+)(?: (?:de )?(?:datos?|registros?|informacion|historial|disponibles?))?))*";
// "cada año": exige que se cumpla en todos, no en promedio
const EVERY = rx(`(?:(?:en|durante|por|de) )?(?:(?:todos(?: y cada uno de)?|cada uno de)(?: los| sus| esos)?(?: ultimos)?(?: ${N})? (?:anos|ejercicios)|cada (?:ano|ejercicio)|ano (?:tras|con|a) ano|(?:los |sus )?(?:ultimos )?${N} (?:anos|ejercicios) (?:seguidos|consecutivos)|(?:los|sus) (?:ultimos )?(?:${N} )?(?:anos|ejercicios) (?:vigentes|disponibles|recientes))${TAIL}`);
const LATEST = rx(`(?:(?:en|durante|de) )?(?:los |sus )?ultimos ${N} (?:anos|ejercicios)`);
const VS = "(?: (?:de|del|que|a|al))*(?: (?:la|el|los|las))?(?: (?:media|mediana|promedio|resto|de|del|la|el|los))*(?: su| sus)? (?:industria|sector|rivales|competidores|competencia|pares)";
const UP = "(?:mas alt[ao]s?|mayor(?:es)?|superior(?:es)?|mejor(?:es)?|(?:por )?encima|mas)", DOWN = "(?:mas baj[ao]s?|menor(?:es)?|inferior(?:es)?|(?:por )?debajo|menos)";
const MORE = [["rentables?", "roic", ">="], ["barat[ao]s?", "ps", "<="], ["endeudad[ao]s?", "de", ">="], ["eficientes?", "gp_assets", ">="], ["rapid[ao]s?", "rev_g", ">="]];
const TOP = [["grandes", "mcap", -1, "más grandes"], ["pequen[ao]s|chic[ao]s", "mcap", 1, "más pequeñas"], ["barat[ao]s", "ps", 1, "más baratas por ventas"], ["rentables", "roic", -1, "más rentables"], ["(?:crecen|crecieron|rapid[ao]s)", "rev_g", -1, "que más crecen"], ["(?:generan caja|caja generan)", "fcf_m", -1, "con más caja libre"], ["(?:pagan dividendos?|dividendos? pagan)", "div_yield", -1, "con más dividendo"], ["recompran", "buyback", -1, "que más recompran"]];

// D y meta son opcionales (solo hacen falta para "parecidas a X", bolsas y nombres de empresa).
export function parseIdea(input, D, meta) {
  const raw = String(input ?? "").slice(0, MAX_QUERY);
  let s = " " + fold(raw).replace(/[−–]/g, "-").replace(/[“”"'()¿?¡!;:]/g, " ").replace(/,(?!\d)/g, " , ").replace(/\s+/g, " ") + " ";
  const said = s; // copia intacta: `s` se va tachando sin cambiar de longitud, así las posiciones siguen valiendo
  const out = { raw, criteria: [], goal: null, horizon: null, similar: null, unknown: [], excluded: [], unused: [], notes: [] };
  const note = (x) => { if (!out.notes.includes(x)) out.notes.push(x); };
  const blank = (from, to, mark) => { s = s.slice(0, from) + (mark + " ".repeat(to - from)).slice(0, to - from) + s.slice(to); };
  const eat = (m) => blank(m.index, m.index + m[0].length, "|");
  const negated = (m) => {
    const n = s.slice(0, m.index).match(NEG);
    if (n) blank(n.index, m.index, "");
    return !!n;
  };
  const add = (x) => { const k = JSON.stringify([x.kind, x.id, x.op, x.a, x.b, x.label, !!x.neg]); if (!out.criteria.some((y) => y.key === k)) out.criteria.push({ ...x, key: k }); };
  const metric = (x, label, src, at, end) => {
    const prev = out.criteria.findIndex((y) => y.kind === "metric" && y.id === x.id && (y.op === x.op || y.op === "between" || x.op === "between"));
    if (prev >= 0) return; // lo primero que se dijo manda
    add({ kind: "metric", ...x, label: label ?? null, src, at, end });
  };
  const unclear = (src) => note(`No apliqué «${src}» porque no sé qué quieres excluir exactamente. Escríbelo con un número, por ejemplo «margen neto mayor a 5%».`);
  // "no quiero empresas chinas que paguen dividendo": no se sabe si el rechazo alcanza también a lo segundo
  const doubtful = (start) => REJECT.test(said.slice(0, start).split(/ , | pero | aunque | sino | y /).at(-1));
  let m;
  // "las 10 más baratas": orden y límite, no una condición
  for (const [p, id, dir, label] of TOP) if ((m = s.match(rx(`(?:las |los )?(\\d{1,3}) (?:empresas |acciones |companias )?(?:que )?mas (?:${p})`)))) { out.order = { id, dir, label, n: Math.min(500, Math.max(1, +m[1])) }; eat(m); break; }
  // ideas abstractas: antes que nada, porque "resistente a la IA" no es "de inteligencia artificial"
  for (const x of concepts) if ((m = s.match(x.re))) {
    const src = m[0].trim(), start = m.index, end = start + m[0].length, no = negated(m); eat(m);
    if (no || doubtful(start)) { unclear(src); continue; }
    add({ kind: "concept", id: x.id, need: x.need, label: x.label, src, at: start, end });
  }
  // "margen bruto por encima de su industria", "más baratas que sus rivales"
  const versus = (id, op, re) => { if (!(m = s.match(re))) return; const start = m.index, src = m[0].trim(), no = negated(m); eat(m); add({ kind: "rel", id, op: no ? FLIP[op] : op, src, at: start, end: start + src.length + 1 }); };
  for (const d of METRICS) { versus(d.id, ">=", new RegExp(`${B}(?:${d.alias}) (?:(?:sea|es|esta|este) )?${UP}${VS}${E}`)); versus(d.id, "<=", new RegExp(`${B}(?:${d.alias}) (?:(?:sea|es|esta|este) )?${DOWN}${VS}${E}`)); }
  for (const [p, id, op] of MORE) { versus(id, op, rx(`mas ${p} que${VS}`)); versus(id, FLIP[op], rx(`menos ${p} que${VS}`)); }
  const every = [];
  while ((m = s.match(EVERY))) { const w = m.slice(1).find(Boolean); every.push({ at: m.index, n: w ? YEARS[w] ?? +w : 0 }); eat(m); }
  while ((m = s.match(LATEST))) { const n = YEARS[m[1]] ?? +m[1]; if (every.length && !every.at(-1).n) every.at(-1).n = n; else every.push({ at: m.index, n, loose: true }); eat(m); }
  // horizonte
  if ((m = s.match(new RegExp(`${B}(?:en|a|dentro de|plazo de|horizonte de) (?:los proximos )?(\\d{1,2}|${Object.keys(YEARS).join("|")}) anos?${E}`)))) {
    const before = s.slice(Math.max(0, m.index - 30), m.index), asked = YEARS[m[1]] ?? +m[1];
    if (asked > 0 && !/(?:crecimiento|ventas|cagr|retorno|rendimiento|subida)[a-z ]*$/.test(before)) {
      out.horizon = asked <= 1 ? 1 : asked <= 3 ? 3 : 5; eat(m);
      if (out.horizon !== asked) note(`Pediste ${asked} años. El historial solo permite comprobar 1, 3 y 5 años, así que lo de abajo corresponde a ${out.horizon} ${out.horizon === 1 ? "año" : "años"} y no responde a tu plazo.`);
    }
  }
  // parecidas a X
  if (D && (m = s.match(/(?<![a-z0-9])(?:parecid[ao]s? a|similar(?:es)? a|del estilo de|tipo|como|la proxima|el proximo|la siguiente|proxima)(?: la| el| una?)? ([a-z0-9.&-]{2,20}(?: [a-z0-9.&-]{2,20})?)(?![a-z0-9])/))) {
    const strict = /parecid|similar|estilo/.test(m[0]);
    for (const name of [m[1], m[1].split(" ")[0]]) {
      const hit = findCompany(D, name, strict);
      if (hit != null) { out.similar = hit; eat({ index: m.index, 0: m[0].slice(0, m[0].indexOf(m[1]) + name.length) }); break; }
    }
  }
  // métricas con número
  for (const { m: def, rules } of compiled.metric) for (const [re, op] of rules) {
    if (!(m = s.match(re))) continue;
    const read = (v, u) => { const x = toNumber(v), k = (u || "").trim(); return def.unit === "$" ? cash(x, k) : x; };
    const g = m.slice(1);
    let x;
    if (op === "between") { let a = read(g[0], g[1] || g[3]), b = read(g[2], g[3]); if (a > b) [a, b] = [b, a]; x = c(def.id, "between", a, b); }
    else x = c(def.id, op, read(g[0], g[1]));
    if (!Number.isFinite(x.a) || (op === "between" && !Number.isFinite(x.b))) continue;
    const src = m[0].trim(), end = m.index + m[0].length, neg = negated(m); eat(m);
    if ((neg && op === "between") || (!neg && doubtful(m.index))) unclear(src);
    else metric(neg ? { ...x, op: FLIP[x.op] } : x, null, src, m.index, end);
    break;
  }
  // objetivo (después de las métricas: el "8x" de "EV/EBITDA menor a 8x" no es una meta)
  if ((m = s.match(rx("(?:que )?(?:puedan? |podrian? |con potencial (?:de|para) |para )?(?:hacer|llegar a|multiplicar(?:se)?(?: por)?|ser|dar|subir|un)?\\s*(?<![.,\\d])(\\d{1,3}) ?(?:x|veces)(?! (?:las? |los? |el |sus? )?(?:utilidad|beneficio|ganancia|venta|ingreso|ebitda|valor|flujo|caja|deuda))|multiplicar(?:se)? por (\\d{1,3})")))) {
    const v = +(m[1] || m[2]);
    if (v >= 2) { out.goal = v >= 5 ? 5 : v >= 3 ? 3 : 2; eat(m); if (v !== out.goal) note(`Pediste ${v}×. El historial solo permite comprobar 2×, 3× y 5×, así que lo de abajo corresponde a ${out.goal}×, una meta más fácil que la tuya.`); }
  } else if ((m = s.match(rx("(?:que )?(?:puedan? |podrian? |para )?(duplicar(?:se)?|dupliquen|triplicar(?:se)?|tripliquen|quintuplicar(?:se)?|multibaggers?|ten ?baggers?|100 ?baggers?)(?: (?:mi|el|su) (?:dinero|capital|valor|precio))?")))) {
    out.goal = /^dup/.test(m[1]) ? 2 : /^tri/.test(m[1]) ? 3 : 5; eat(m);
    const v = /^ten/.test(m[1]) ? 10 : /^100/.test(m[1]) ? 100 : 0;
    if (v) note(`Pediste ${v}×. El historial solo permite comprobar 2×, 3× y 5×, así que lo de abajo corresponde a 5×, una meta más fácil que la tuya.`);
  }

  // Primero se localiza todo, después se decide a qué alcanza cada negación y al final se crean los criterios.
  const items = [];
  const find = (group, re, data) => { if (!(m = s.match(re))) return; const src = m[0].trim(), only = s.slice(0, m.index).match(ONLY);
    if (only) { blank(only.index, m.index + m[0].length, "|"); note(`«no solo ${src}» no limita la búsqueda, así que no lo usé como condición.`); return; }
    const end = m.index + m[0].length, after = s.slice(end).match(/^ no(?=\s*(?:[,|]|$|(?:y|pero) ))/); // "bancos no"
    if (after) blank(end, end + 3, "");
    const neg = negated(m) || !!after, far = neg ? null : s.slice(0, m.index).match(FAR);
    if (far) { note(`No apliqué «${(far[0].trim() + " " + src).replace(/\s+/g, " ")}» porque no entendí la negación y podría darte lo contrario. Escríbelo de otra forma.`); eat(m); return; }
    eat(m); items.push({ group, start: m.index, end, src, neg, ...data }); };
  for (const x of compiled.qual) find("qual", x.re, { x });
  for (const x of compiled.size) find("size", x.re, { x });
  if (meta) for (const e of meta.exchanges) if (e.length >= 3) find("exchange", rx(fold(e).replace(/[^a-z0-9]/g, ".")), { list: [e], label: e });
  // temas antes que industrias: "minera de oro" es más específico que "minera"
  for (const { t, re } of compiled.themes) find("theme", re, { id: t.id, label: t.label });
  for (const x of compiled.industries) find("industry", x.re, { industries: x.industries, sectors: x.sectors, label: x.label });
  for (const x of compiled.regions) find("place", x.re, { list: x.list, label: x.label, region: true });
  for (const x of compiled.places) find("place", x.re, { list: [x.name], label: countryEs(x.name) });

  // enumeraciones: "excepto China, Japón y Corea" excluye las tres; "bancos o aseguradoras" admite cualquiera
  const sorted = [...items].sort((a, b) => a.start - b.start), runs = [];
  const kindOf = (x) => x && (x.group === "theme" ? "industry" : x.group); // un tema y una industria se pueden enumerar juntos
  for (const it of sorted) {
    const last = runs.at(-1), prev = last?.items.at(-1);
    const link = kindOf(prev) === kindOf(it) && !(it.neg && !prev.neg) && said.slice(prev.end, it.start).match(/^\s*(,?\s*(?:y|e|o|u|ni)|,)\s+(?:(?:de|la|las|el|los)\s+)*$/);
    if (link) { last.items.push(it); last.links.push(link[1].replace(/[,\s]/g, "")); } else runs.push({ items: [it], links: [] });
  }
  for (const { items: run, links } of runs) {
    if (run.length < 2 || !run[0].neg || run.every((x) => x.neg)) continue;
    const reach = run[0].group === "qual" ? links.every((l) => l === "o" || l === "u") : links.some(Boolean);
    if (reach) run.forEach((x) => { x.neg = true; });
    else if (run[0].group !== "qual") note(`No sé si también quieres excluir «${run.filter((x) => !x.neg).map((x) => x.src).join(", ")}». Por ahora lo busco. Para excluirlo, escribe «sin ${run[0].src} ni ${run.find((x) => !x.neg).src}».`);
  }

  for (const { x, neg, src, start, end } of items.filter((i) => i.group === "qual")) {
    const conds = neg ? x.opposite : x.conds;
    if (!conds?.length || (!neg && doubtful(start))) unclear((neg ? "no " : "") + src);
    else conds.forEach((y) => metric(y, conds.length === 1 && !neg ? x.label : null, (neg ? "no " : "") + src, start, end));
  }
  // tamaño: varias menciones se unen ("small y mid caps")
  const all = items.filter((i) => i.group === "size"), sizes = all.filter((i) => !i.neg).map((i) => i.x);
  if (sizes.length && !out.criteria.some((x) => x.id === "mcap")) {
    const lo = Math.min(...sizes.map((z) => (z.cond.op === "<=" ? 0 : z.cond.a))), hi = Math.max(...sizes.map((z) => (z.cond.op === ">=" ? Infinity : z.cond.op === "<=" ? z.cond.a : z.cond.b)));
    const cond = hi === Infinity ? c("mcap", ">=", lo) : lo === 0 ? c("mcap", "<=", hi) : c("mcap", "between", lo, hi);
    metric(cond, sizes.length === 1 ? sizes[0].label : null, "tamaño");
  }
  for (const { x: { cond }, src } of all.filter((i) => i.neg)) {
    if (sizes.length) continue; // "small caps, no grandes": el tamaño pedido ya lo excluye
    if (cond.op !== "between") metric(c("mcap", FLIP[cond.op], cond.a), null, "no " + src);
    else if (cond.a <= 3e8) metric(c("mcap", ">=", cond.b), null, "no " + src);
    else unclear("no " + src);
  }
  // una empresa solo tiene un país, una bolsa y una industria: varias menciones enlazadas son alternativas
  const runOf = (it) => runs.find((r) => r.items.includes(it));
  const join = (group, same, make) => {
    const left = items.filter((i) => i.group === group);
    while (left.length) {
      const a = left.shift(), mates = a.neg ? [] : left.filter((b) => !b.neg && same(a, b));
      mates.forEach((b) => left.splice(left.indexOf(b), 1));
      add(make([a, ...mates], a.neg, [a, ...mates].map((x) => x.label).join(" o ")));
    }
  };
  const linked = (a, b) => runOf(a) === runOf(b), or = (a, b) => linked(a, b) && runOf(a).links.every((l) => l !== "y" && l !== "e") && runOf(a).links.some(Boolean);
  const flat = (xs, k) => [...new Set(xs.flatMap((x) => x[k] || []))];
  join("exchange", () => true, (xs, neg, label) => ({ kind: "exchange", list: flat(xs, "list"), neg, label }));
  // "bancos o aseguradoras", "litio o cobre": basta con cumplir una de las opciones
  const part = (it) => (it.group === "theme" ? { kind: "theme", id: it.id, label: it.label } : { kind: "industry", industries: it.industries || [], sectors: it.sectors || [], label: it.label });
  const either = new Set();
  for (const it of items) {
    if (it.neg || either.has(it) || kindOf(it) !== "industry") continue;
    const mates = items.filter((b) => !b.neg && kindOf(b) === "industry" && (b === it || or(it, b)));
    if (mates.length < 2 || !mates.some((b) => b.group === "theme")) continue;
    mates.forEach((b) => either.add(b));
    add({ kind: "any", id: mates.map((b) => b.id || b.label).join("|"), parts: mates.map(part), neg: false, label: mates.map((b) => b.label).join(" o ") });
  }
  for (const it of items) if (it.group === "theme" && !either.has(it)) add({ ...part(it), neg: it.neg });
  items.splice(0, items.length, ...items.filter((it) => !either.has(it)));
  join("industry", linked, (xs, neg, label) => ({ kind: "industry", industries: flat(xs, "industries"), sectors: flat(xs, "sectors"), neg, label }));
  join("place", (a, b) => linked(a, b) || (!a.region && !b.region), (xs, neg, label) => ({ kind: "place", list: flat(xs, "list"), neg, label }));

  // "cada año" transforma la condición más cercana: crecimiento, caja o utilidad
  for (const e of every) {
    const near = out.criteria.filter((x) => x.kind === "metric" && ["rev_g", "rev_cagr5", "fcf_m", "nm"].includes(x.id) && x.op === ">=" && x.at != null)
      .sort((x, y) => (x.at > e.at) - (y.at > e.at) || Math.abs(x.at - e.at) - Math.abs(y.at - e.at))[0];
    if (!near) { note("Leí «cada año», pero no sé a qué dato aplicarlo. Prueba con «ventas creciendo más de 10% cada año» o «caja positiva cada año»."); continue; }
    if (e.loose && e.n === 5 && near.id.startsWith("rev")) { near.id = "rev_cagr5"; near.label = null; }
    else if (near.id.startsWith("rev")) {
      if (e.loose) note(`Leí «en los últimos ${e.n} años» como una condición para cada año, no para el promedio.`);
      if (near.label === "En crecimiento") near.a = 0;
      near.id = e.n >= 7 ? "rev_min10" : e.n && e.n <= 3 ? "rev_min3" : "rev_min5"; near.label = null;
      if (e.n && ![3, 5, 10].includes(e.n)) note(`Pediste ${e.n} años. Lo compruebo con ${near.id.slice(7)}, que es lo más cercano que tengo calculado.`);
    } else { near.id = near.id === "nm" ? "ni_pos5" : "fcf_pos5"; near.a = 100; near.label = null; }
    near.key = JSON.stringify([near.kind, near.id, near.op, near.a, near.b, near.label, false]);
  }
  // "ROIC mayor a 20 o margen bruto mayor a 60": basta con una
  const placed = out.criteria.filter((x) => x.kind === "metric" && x.at != null).sort((a, b) => a.at - b.at);
  for (let k = placed.length - 1; k > 0; k--) {
    const a = placed[k - 1], b = placed[k]; if (a.at === b.at || !/^\s*,?\s*o\s+(?:(?:con|que|tengan?|sean?|un|una)\s+)*$/.test(said.slice(a.end, b.at))) continue;
    const parts = [a, ...(b.parts ?? [b])], any = { kind: "any", id: parts.map((x) => x.key).join("|"), parts, neg: false, label: parts.map((x) => conditionLabel(x)).join(" o "), at: a.at, end: a.end };
    out.criteria = out.criteria.filter((x) => x !== a && x !== b); add(any); placed[k - 1] = { ...any, key: any.id };
  }

  // resto: palabras libres para el índice de texto. Tras un "sin…" se marcan para excluir, nunca para buscar.
  let off = null;
  const pending = () => { if (off && !off.used) note(`Hay un «${off.word}» que no supe aplicar. Revisa las condiciones antes de usar el resultado.`); off = null; };
  const isNeg = new RegExp(`^(?:${NEGATOR.replace(/\(\?! solo\| obstante\)|\(\?: de\)\?|\|menos|\|fuera de/g, "")})$`);
  const words = s.match(/[a-z0-9.&+-]+|[|,]/g) || [];
  words.forEach((w, k) => {
    if (w === "|" || w === "," || w === "pero" || w === "aunque" || (off?.used && (w === "y" || w === "con"))) { pending(); return; }
    if (isNeg.test(w) && !(w === "no" && /^(?:solo|obstante)$/.test(words[k + 1]))) { pending(); off = { word: w, used: false }; return; }
    const t = w.replace(/^[.&+-]+|[.&+-]+$/g, "");
    if (t.length < 3 || FILL.has(t) || /^\d/.test(t)) return;
    if (FINANCE.test(t)) { if (!out.unused.includes(t)) out.unused.push(t); if (off) off.used = true; return; }
    if (off) { off.used = true; if (!out.excluded.includes(t)) out.excluded.push(t); }
    if (!out.unknown.includes(t)) out.unknown.push(t);
  });
  pending();
  return out;
}

// Símbolo exacto o comienzo del nombre; ante varias coincidencias, la de mayor capitalización.
export function findCompany(D, q, strict = true) {
  const t = fold(q).trim();
  if (t.length < 2) return null;
  let best = null, cap = -1;
  for (let i = 0; i < D.n; i++) {
    const tick = D.ticker[i].toLowerCase(), name = fold(D.name[i]);
    const hit = (tick === t && (strict || t.length >= 4)) || (t.length >= 4 && (name === t || name.startsWith(t + " ") || name.startsWith(t + ".") || name.startsWith(t + ",")));
    if (hit && (D.cols.mcap[i] || 0) > cap) { best = i; cap = D.cols.mcap[i] || 0; }
  }
  return best;
}
