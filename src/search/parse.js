// Intérprete de ideas de inversión en español. Convierte una frase libre en criterios explícitos que el usuario ve y edita.
// No usa un modelo de lenguaje: es una gramática determinista. Lo que no entiende se devuelve en `unknown`, nunca se inventa.
import { fold } from "./text.js";
import { THEMES } from "./themes.js";
import { countryEs } from "../countries.js";

export const MAX_QUERY = 240;
const num = "(\\d{1,3}(?:[.,]\\d{3})+(?![\\d])|\\d+(?:[.,]\\d+)?)";
export function toNumber(s) {
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  return Number(s.replace(",", "."));
}
const money = (x) => (x >= 1e12 ? `$${+(x / 1e12).toFixed(2)}T` : x >= 1e9 ? `$${+(x / 1e9).toFixed(2)}B` : `$${+(x / 1e6).toFixed(1)}M`);

// ---------- métricas con número: [id, unidad, etiqueta, alias, escala]
export const METRICS = [
  ["rev_cagr5", "%", "Crecimiento de ventas a 5 años", "crecimiento (?:de (?:las )?)?ventas (?:a|de|en) (?:5|cinco) anos|ventas a (?:5|cinco) anos|cagr"],
  ["rev_g", "%", "Crecimiento de ventas", "crecimiento(?: anual)?(?: de(?: las| los)? (?:ventas|ingresos))?|(?:ventas|ingresos) crec(?:en|iendo)|crec(?:en|iendo|er|e|zcan)"],
  ["gm", "%", "Margen bruto", "margen(?:es)? brutos?"],
  ["om", "%", "Margen operativo", "margen(?:es)? operativos?"],
  ["fcf_m", "%", "Margen de flujo libre", "margen(?:es)? (?:de )?(?:fcf|flujo(?: de caja)? libre|caja libre)"],
  ["nm", "%", "Margen neto", "margen(?:es)? netos?|rentabilidad neta"],
  ["roic", "%", "ROIC", "roic|retorno sobre (?:el )?capital(?: invertido)?"],
  ["roe", "%", "ROE", "roe|retorno sobre (?:el )?patrimonio"],
  ["roa", "%", "ROA", "roa|retorno sobre activos"],
  ["fcf_yield", "%", "Rendimiento de flujo libre", "fcf yield|(?:rendimiento|yield) (?:de |del )?(?:fcf|flujo(?: de caja)? libre)"],
  ["div_yield", "%", "Dividendo", "(?:rendimiento (?:por|de|del) )?dividendos?|dividend yield"],
  ["ev_ebitda", "x", "EV/EBITDA", "ev ?/ ?ebitda"],
  ["ps", "x", "Precio / ventas", "p ?/ ?s|precio ?(?:/|sobre|a) ?ventas"],
  ["pe", "x", "P/E", "p ?/ ?e|per|precio ?(?:/|sobre|a) ?(?:beneficios?|utilidad(?:es)?|ganancias?)"],
  ["pb", "x", "Precio / valor en libros", "p ?/ ?(?:b|vl)|precio ?(?:/|sobre|a) ?(?:valor en )?libros"],
  ["peg", "x", "PEG", "peg"],
  ["de", "x", "Deuda / patrimonio", "deuda ?(?:/|sobre|a) ?(?:patrimonio|capital)|apalancamiento"],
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

const GE = "(?:>=?|≥|(?:mayor(?:es)?|superior(?:es)?)(?: o igual)?(?: a| al| que| de| del)?|(?:por )?(?:encima|arriba) (?:de|del)|mas (?:de|del|que)|sobre|minimo(?: de| del)?|(?:de )?al menos|de por lo menos|por lo menos|desde|supere?n? (?:el |los )?)";
const LE = "(?:<=?|≤|(?:menor(?:es)?|inferior(?:es)?)(?: o igual)?(?: a| al| que| de| del)?|(?:por )?debajo (?:de|del)|menos (?:de|del|que)|maximo(?: de| del)?|como maximo|hasta|no mas (?:de|del)|que no supere?n?(?: el)?)";
const UNIT = "\\s*(%|por ?ciento|x\\b|veces|mil millones|mil m\\b|billones|billon|trillones|bn\\b|b\\b|t\\b|millones|millon|mm\\b|m\\b|k\\b|mil\\b)?(?:\\s*(?:de )?(?:dolares|usd|us\\$|\\$))?";
const SCALE = { "mil millones": 1e9, "mil m": 1e9, billones: 1e12, billon: 1e12, trillones: 1e12, t: 1e12, bn: 1e9, b: 1e9, millones: 1e6, millon: 1e6, mm: 1e6, m: 1e6, k: 1e3, mil: 1e3 };
const cash = (v, u) => (SCALE[u] ? v * SCALE[u] : v < 1e5 ? v * 1e6 : v); // "ventas > 500" se lee como millones

// ---------- frases cualitativas → condición explícita (umbral visible y editable)
const c = (id, op, a, b) => ({ id, op, a, b });
const QUAL = [
  ["(?:sin|con cero|cero) deudas?|deuda cero|libres? de deuda|caja neta|mas (?:caja|efectivo) que deuda", [c("net_cash_pct", ">=", 0)], "Más caja que deuda"],
  ["(?:poca|baja|escasa|bajo nivel de) deuda|poco endeudad[ao]s?|bajo (?:endeudamiento|apalancamiento)|(?:balance|finanzas) (?:solido|solidas|sano|sanas|fuerte)s?", [c("de", "<=", 0.5)], "Poca deuda"],
  ["(?:muy|altamente) endeudad[ao]s?|mucha deuda", [c("de", ">=", 1.5)], "Muy endeudadas"],
  ["(?:muy|super|ultra) baratas?|(?:gangas?|infravaloradas?|subvaluadas?|subvaloradas?)", [c("ev_ebitda", "between", 0, 8), c("fcf_yield", ">=", 6)], "Muy baratas"],
  ["baratas?|precio razonable|value|buen precio|a descuento", [c("ps", "<=", 2), c("fcf_yield", ">=", 4)], "Baratas"],
  ["(?:hiper ?crecimiento|crec(?:en|er|iendo|e|zcan) (?:muy|super) rapid[ao](?:mente)?|crecimiento (?:explosivo|muy alto|acelerado))", [c("rev_g", ">=", 30)], "Hipercrecimiento"],
  ["(?:alto|fuerte|gran|buen) crecimiento|crec(?:en|er|iendo|e|zcan) (?:rapid[ao](?:mente)?|mucho|bien|fuerte)|de crecimiento|growth", [c("rev_g", ">=", 15)], "Crecimiento alto"],
  ["crecimiento (?:estable|constante|sostenido)|crec(?:en|er|iendo|e) (?:de forma )?(?:estable|constante|sostenid[ao])(?:mente)?", [c("rev_cagr5", ">=", 8), c("rev_g", ">=", 5)], "Crecimiento sostenido"],
  ["(?:(?:alto|altos|buen|buenos|gran|grandes) margen(?:es)?(?: brutos?)?|margen(?:es)? (?:brutos? )?(?:alto|elevado|bueno)s?)", [c("gm", ">=", 50)], "Margen bruto alto"],
  ["(?:alta|buena|gran) rentabilidad|muy rentables?|alta calidad|(?:de )?calidad|compounders?", [c("roic", ">=", 15)], "Alta rentabilidad sobre capital"],
  ["rentables?|con (?:ganancias|utilidades|beneficios)|que gan(?:en|an) dinero|sin perdidas", [c("nm", ">=", 0)], "Con utilidad neta"],
  ["(?:con|en|que tengan|que tienen) perdidas|que pierd(?:en|an) dinero|no rentables?", [c("nm", "<=", 0)], "Con pérdidas"],
  ["(?:que )?gener(?:an|en|adoras? de|ando|a) (?:mucha |buena )?(?:caja|efectivo|flujo(?: de caja)?)(?: libre)?|flujo(?: de caja)?(?: libre)? positivo", [c("fcf_m", ">=", 5)], "Generan caja"],
  ["(?:que )?quem(?:an|en|a) (?:caja|efectivo)", [c("fcf_m", "<=", 0)], "Queman caja"],
  ["(?:sin|que no|no) (?:diluci?o?n?|diluy?[ae]n?|emitan acciones)|(?:que )?recompr(?:an|en|a|ando)(?: (?:sus )?acciones)?|con recompras?(?: de acciones)?", [c("buyback", ">=", 1)], "Recompran acciones"],
  ["sin dividendos?", [c("div_yield", "<=", 0.01)], "Sin dividendo"],
  ["(?:con|que (?:paguen|pagan|den|repartan|reparten)) (?:buen(?:os)? |altos? )?dividendos?|dividendos?|dividenderas?", [c("div_yield", ">=", 2)], "Pagan dividendo"],
  ["(?:dirigid[ao]s? por|con|lideradas? por) (?:su |sus |el |un )?fundador(?:es)?|fundador(?:es)? al mando|founder[- ]led", [c("founder", ">=", 1)], "Dirigida por su fundador"],
  ["(?:con )?(?:piel en el juego|skin in the game|insiders? (?:altos?|comprometidos?|con participacion)|directivos? (?:accionistas?|con acciones))", [c("insider_pct", ">=", 10)], "Directivos con ≥10%"],
  ["(?:poco (?:conocidas?|seguidas?|descubiertas?)|desconocidas?|olvidadas?|bajo el radar|under the radar|joyas? ocultas?)", [c("inst_pct", "<=", 20)], "Poca presencia institucional"],
  ["cerca de (?:sus? )?minimos?(?: de (?:52 semanas|un ano))?|en minimos", [c("off_low", "<=", 15)], "Cerca de mínimos de 52 semanas"],
  ["(?:que hayan caido|que cayeron|muy caidas?|castigadas?|golpeadas?|desplomadas?)(?: mucho)?", [c("off_high", "<=", -40)], "Caída ≥40% desde máximos"],
  ["(?:con )?momentum|en tendencia alcista|que (?:esten|estan|vienen) subiendo", [c("perf_1y", ">=", 25)], "Precio al alza"],
  ["(?:analistas|estimados|estimaciones) (?:subiendo|al alza|mejorando)|revisiones? al alza", [c("eps_rev30", ">=", 1)], "Analistas suben estimados"],
  ["(?:alta|mucha|fuerte) (?:inversion en )?(?:i ?\\+ ?d|innovacion|investigacion)|innovadoras?|disruptivas?", [c("rd_rev", ">=", 10)], "Alta inversión en I+D"],
  ["(?:poco volatiles?|baja volatilidad|defensivas?|estables?)", [c("beta", "<=", 0.8)], "Baja volatilidad"],
];

// ---------- tamaño (USD)
const SIZE = [
  ["nano ?caps?", c("mcap", "<=", 5e7), "Nano caps"],
  ["micro ?caps?|muy pequenas?|diminutas?", c("mcap", "<=", 3e8), "Micro caps (hasta $300M)"],
  ["small (?:y|and|&|o) mid ?caps?|small[ /-]mid ?caps?|smid", c("mcap", "between", 3e8, 1e10), "Small y mid caps"],
  ["small ?caps?|(?:empresas |companias |acciones )?(?:pequenas?|chicas?)", c("mcap", "between", 3e8, 2e9), "Small caps ($300M–$2B)"],
  ["mid ?caps?|(?:empresas |companias |acciones )?medianas?", c("mcap", "between", 2e9, 1e10), "Mid caps ($2B–$10B)"],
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
  "posible potencial presencia probabilidad proximo proximas proxima productoras productores que quiero relacionadas relacionados sea sean sector ser si sin sobre solo son su sus tal tambien tan te tenga tengan tienen tiene tipo toda todas todo todos trabajen trabajan " +
  "un una unas uno unos vea vendan venden vende y ya yo e u se expuestas expuestos dedicadas dedicadan dedican dediquen dedicados cotizan cotizadas cotice coticen bolsa bolsas horizonte plazo largo corto medio anos ano ganar dinero dolares usd nivel niveles industria industrias").split(" "));
const NEG = /(?:\bsin|\bno(?: sean?| estar?| quiero| incluy\w+)?|\bexcepto|\bexcluy\w+|\bexcluir|\bfuera de|\bmenos|\bsalvo|\bnada de|\bevit\w+)\s+(?:de |en |las? |los? |el |a )?$/;
const B = "(?<![a-z0-9])", E = "(?![a-z0-9])";
const rx = (s, f = "") => new RegExp(B + "(?:" + s + ")" + E, f);
const compiled = {
  metric: METRICS.map((m) => {
    const link = "(?:\\s+(?:de|del|sea|es|esta|este|que sea|anual|este|a|al))*\\s*";
    return { m, rules: [
      [new RegExp(`${B}(?:${m.alias})${link}(?:de )?entre(?: el| los)?\\s*\\$?${num}${UNIT}\\s*(?:y|a|-)(?: el| los)?\\s*\\$?${num}${UNIT}`), "between"],
      [new RegExp(`${B}(?:${m.alias})${link}${GE}\\s*\\$?${num}${UNIT}`), ">="],
      [new RegExp(`${B}(?:${m.alias})${link}${LE}\\s*\\$?${num}${UNIT}`), "<="],
      [new RegExp(`${GE}\\s*\\$?${num}${UNIT}\\s+(?:de |del |en )(?:el |la |los |las )?(?:${m.alias})${E}`), ">="],
      [new RegExp(`${LE}\\s*\\$?${num}${UNIT}\\s+(?:de |del |en )(?:el |la |los |las )?(?:${m.alias})${E}`), "<="],
      ...(m.id === "mcap" || m.id === "pe" || m.id === "ps" ? [] : [[new RegExp(`${B}(?:${m.alias})${link}\\s*${num}\\s*%`), ">="]]),
    ] };
  }),
  qual: QUAL.map(([p, conds, label]) => ({ re: rx(p), conds, label })),
  size: SIZE.map(([p, cond, label]) => ({ re: rx(p), cond, label })),
  themes: THEMES.map((t) => ({ t, re: rx(t.es.join("|")), len: Math.max(...t.es.map((x) => x.length)) })).sort((a, b) => b.len - a.len),
  regions: REGIONS.map(([p, label, list]) => ({ re: rx(p), label, list })),
  places: Object.entries(PLACES).map(([name, p]) => ({ re: rx(p), name })),
  industries: INDUSTRIES.map(([p, label, industries, sectors]) => ({ re: rx(p), label, industries, sectors })),
};

export function conditionLabel(x) {
  const m = byId[x.id], u = m?.unit ?? (["net_cash_pct","off_low","eps_rev30"].includes(x.id) ? "%" : "");
  const f = (v) => (u === "$" ? money(v) : `${+(+v).toFixed(2)}${u === "%" ? "%" : u === "x" ? "×" : ""}`);
  const name = x.name ?? m?.label ?? ({ net_cash_pct: "Caja neta / capitalización", founder: "Fundador al mando", off_low: "Sobre su mínimo de 52 semanas", eps_rev30: "Revisión de estimados a 30 días" })[x.id] ?? x.id;
  if (x.id === "founder") return name;
  return `${name} ${x.op === "between" ? `${f(x.a)} – ${f(x.b)}` : `${x.op === ">=" ? "≥" : "≤"} ${f(x.a)}`}`;
}

// D y meta son opcionales (solo hacen falta para "parecidas a X", bolsas y nombres de empresa).
export function parseIdea(input, D, meta) {
  const raw = String(input ?? "").slice(0, MAX_QUERY);
  let s = " " + fold(raw).replace(/[“”"'()¿?¡!;:]/g, " ").replace(/,(?!\d)/g, " , ").replace(/\s+/g, " ") + " ";
  const out = { raw, criteria: [], goal: null, horizon: null, similar: null, unknown: [] };
  const eat = (m) => { const at = m.index; s = s.slice(0, at) + " ".repeat(1) + "|" + s.slice(at + m[0].length); return s.slice(0, at); };
  const negated = (m) => {
    const before = s.slice(Math.max(0, m.index - 24), m.index), n = before.match(NEG);
    if (n) { const from = m.index - n[0].length; s = s.slice(0, from) + " ".repeat(n[0].length) + s.slice(m.index); }
    return !!n;
  };
  const add = (x) => { const k = JSON.stringify([x.kind, x.id, x.op, x.a, x.b, x.label]); if (!out.criteria.some((y) => y.key === k)) out.criteria.push({ ...x, key: k }); };
  const metric = (x, label, src) => {
    const prev = out.criteria.findIndex((y) => y.kind === "metric" && y.id === x.id && (y.op === x.op || y.op === "between" || x.op === "between"));
    if (prev >= 0) return; // lo primero que se dijo manda
    add({ kind: "metric", ...x, label: label ?? null, src });
  };
  let m;
  // horizonte y objetivo
  if ((m = s.match(new RegExp(`${B}(?:en|a|dentro de|plazo de|horizonte de) (?:los proximos )?(1|un|3|tres|5|cinco|10|diez) anos?${E}`))) && !/ventas a $|ventas en $/.test(s.slice(0, m.index + 0) + "")) {
    const before = s.slice(Math.max(0, m.index - 30), m.index);
    if (!/(?:crecimiento|ventas|cagr)[a-z ]*$/.test(before)) { out.horizon = { 1: 1, un: 1, 3: 3, tres: 3, 5: 5, cinco: 5, 10: 5, diez: 5 }[m[1]]; eat(m); }
  }
  if ((m = s.match(rx("(?:que )?(?:puedan? |podrian? |con potencial (?:de|para) |para )?(?:hacer|llegar a|multiplicar(?:se)?(?: por)?|ser|dar|subir|un)?\\s*(\\d{1,3}) ?(?:x|veces)|multiplicar(?:se)? por (\\d{1,3})")))) {
    const v = +(m[1] || m[2]);
    if (v >= 2) { out.goal = v >= 5 ? 5 : v >= 3 ? 3 : 2; eat(m); }
  } else if ((m = s.match(rx("(?:que )?(?:puedan? |podrian? |para )?(duplicar(?:se)?|dupliquen|triplicar(?:se)?|tripliquen|quintuplicar(?:se)?|multibaggers?|ten ?baggers?|100 ?baggers?)(?: (?:mi|el|su) (?:dinero|capital|valor|precio))?")))) {
    out.goal = /^dup/.test(m[1]) ? 2 : /^tri/.test(m[1]) ? 3 : 5; eat(m);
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
    const src = m[0].trim(); eat(m); metric(x, null, src);
    break;
  }
  for (const { re, conds, label } of compiled.qual) if ((m = s.match(re))) { const src = m[0].trim(); eat(m); conds.forEach((x) => metric(x, conds.length === 1 ? label : null, src)); }
  // tamaño: varias menciones se unen ("small y mid caps")
  const sizes = [];
  for (const z of compiled.size) if ((m = s.match(z.re))) { const neg = negated(m); eat(m); if (!neg) sizes.push(z); }
  if (sizes.length && !out.criteria.some((x) => x.id === "mcap")) {
    const lo = Math.min(...sizes.map((z) => (z.cond.op === "<=" ? 0 : z.cond.a))), hi = Math.max(...sizes.map((z) => (z.cond.op === ">=" ? Infinity : z.cond.op === "<=" ? z.cond.a : z.cond.b)));
    const cond = hi === Infinity ? c("mcap", ">=", lo) : lo === 0 ? c("mcap", "<=", hi) : c("mcap", "between", lo, hi);
    metric(cond, sizes.length === 1 ? sizes[0].label : null, "tamaño");
  }
  // bolsas
  if (meta) for (const e of meta.exchanges) if (e.length >= 3 && (m = s.match(rx(fold(e).replace(/[^a-z0-9]/g, ".")))) ) { const neg = negated(m); eat(m); add({ kind: "exchange", list: [e], neg, label: e }); }
  // temas antes que industrias: "minera de oro" es más específico que "minera"
  for (const { t, re } of compiled.themes) if ((m = s.match(re))) { const neg = negated(m); eat(m); add({ kind: "theme", id: t.id, neg, label: t.label }); }
  for (const x of compiled.industries) if ((m = s.match(x.re))) { const neg = negated(m); eat(m); add({ kind: "industry", industries: x.industries, sectors: x.sectors, neg, label: x.label }); }
  for (const x of compiled.regions) if ((m = s.match(x.re))) { const neg = negated(m); eat(m); add({ kind: "place", list: x.list, neg, label: x.label }); }
  for (const x of compiled.places) if ((m = s.match(x.re))) { const neg = negated(m); eat(m); add({ kind: "place", list: [x.name], neg, label: countryEs(x.name) }); }
  // resto: palabras libres para el índice de texto
  for (const w of s.replace(/\|/g, " ").split(/[^a-z0-9.&+-]+/)) {
    const t = w.replace(/^[.&+-]+|[.&+-]+$/g, "");
    if (t.length < 3 || FILL.has(t) || /^\d/.test(t) || out.unknown.includes(t)) continue;
    out.unknown.push(t);
  }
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
