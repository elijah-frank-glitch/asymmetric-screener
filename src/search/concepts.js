// Ideas abstractas ("poder de precios", "resistente a la IA") convertidas en pruebas concretas que se pueden discutir.
// Ninguna es un dato publicado: son reglas de esta aplicación. Por eso el usuario ve cada prueba, cuántas hacen falta y qué se le escapa.
//   need: pruebas que hay que superar · tests: condiciones numéricas {id, op, a, b} o de actividad {in|out: grupo}
//   veto: grupo de industrias que queda fuera aunque los números acompañen
const t = (id, op, a, b, say) => (typeof b === "string" ? { id, op, a, say: b } : { id, op, a, b, say });

// Supuesto propio: cuánto de lo que vende cada industria es trabajo sobre texto, código, imagen o trámites, que es lo que la IA generativa abarata.
export const GROUPS = {
  ai_high: ["Advertising/Marketing Services", "Information Technology Services", "Personnel Services", "Miscellaneous Commercial Services", "Publishing: Books/Magazines", "Publishing: Newspapers", "Commercial Printing/Forms"],
  ai_mid: ["Packaged Software", "Internet Software/Services", "Data Processing Services", "Financial Publishing/Services", "Movies/Entertainment", "Media Conglomerates", "Broadcasting", "Other Consumer Services", "Investment Managers", "Investment Banks/Brokers", "Insurance Brokers/Services"],
  essential: ["Food Retail", "Discount Stores", "Drugstore Chains", "Food: Major Diversified", "Food: Meat/Fish/Dairy", "Food: Specialty/Candy", "Food Distributors", "Beverages: Non-Alcoholic", "Beverages: Alcoholic", "Household/Personal Care", "Tobacco",
    "Electric Utilities", "Gas Distributors", "Water Utilities", "Environmental Services", "Pharmaceuticals: Major", "Pharmaceuticals: Generic", "Medical Specialties", "Medical Distributors", "Managed Health Care", "Hospital/Nursing Management", "Major Telecommunications", "Wireless Telecommunications"],
  cyclical: ["Airlines", "Steel", "Aluminum", "Coal", "Other Metals/Minerals", "Precious Metals", "Oil & Gas Production", "Integrated Oil", "Oil Refining/Marketing", "Contract Drilling", "Oilfield Services/Equipment", "Homebuilding", "Motor Vehicles", "Auto Parts: OEM", "Marine Shipping",
    "Hotels/Resorts/Cruise lines", "Casinos/Gaming", "Chemicals: Major Diversified", "Construction Materials", "Engineering & Construction", "Trucks/Construction/Farm Machinery", "Real Estate Development", "Forest Products", "Pulp & Paper"],
  picks: ["Semiconductors", "Electronic Production Equipment", "Electronic Components", "Computer Processing Hardware", "Computer Communications", "Electrical Products", "Telecommunications Equipment"],
};

export const CONCEPTS = [
  { id: "ai_resist", label: "Resistentes a la IA", need: 4, veto: "ai_high",
    es: ["(?:que )?(?:sean? |son )?(?:muy )?(?:resistentes?|resilientes?|inmunes?|protegid[ao]s?|defensiv[ao]s?|a salvo|blindad[ao]s?|a prueba) (?:a|al|ante|frente a|contra|de|del)(?: la| el)?(?: avance de la| impacto de la| disrupcion de la)? (?:ia|ai|inteligencia artificial)",
      "(?:que )?(?:no (?:sean? |puedan? ser |vayan? a ser |seran? )?|dificil(?:es)? de |(?:sin|poco) riesgo de ser |imposibles? de )(?:reemplaz\\w+|sustitu\\w+|desplaz\\w+|destru\\w+|amenazad[ao]s?|disrumpid[ao]s?|afectad[ao]s?|elimin\\w+)(?: por| con)?(?: la)? (?:ia|ai|inteligencia artificial)",
      "(?:que )?(?:la )?(?:ia|inteligencia artificial) no (?:pueda |puede |vaya a |va a )?(?:l[ao]s )?(?:reemplaz\\w+|sustitu\\w+|destru\\w+|amenac\\w+|afect\\w+)"],
    tests: [
      { out: "ai_mid", say: "Lo que vende no es sobre todo texto, código o trámites" },
      t("gm_sd5", "<=", 3, "Su margen bruto se mantuvo estable cinco años"), t("gm_ch22", ">=", -1, "Su margen no cayó desde 2022, cuando llegó la IA generativa"),
      t("rev_min3", ">=", 0, "Sus ventas crecieron en cada uno de los tres últimos años"), t("roic", ">=", 12, "Gana 12 % o más sobre el capital que usa"), t("fcf_pos5", ">=", 80, "Generó caja libre al menos cuatro de cada cinco años")],
    why: "Separa dos cosas: lo expuesto que está su producto a que la IA lo abarate, y las pruebas de que clientes y márgenes aguantan.",
    miss: "Puede aprobar a una empresa que todavía no ha sido golpeada y descartar a otra que invierte fuerte para adaptarse. La exposición por industria es un supuesto nuestro." },
  { id: "ai_threat", label: "Expuestas a que la IA las sustituya", need: 2, must: 0,
    es: ["(?:amenazad[ao]s?|en riesgo|vulnerables?|expuest[ao]s? a ser (?:reemplazad|sustituid)[ao]s?|perjudicad[ao]s?|golpead[ao]s?|afectad[ao]s?) (?:por|ante|frente a)(?: la)? (?:ia|ai|inteligencia artificial)", "perdedor[ae]s? de la (?:ia|inteligencia artificial)"],
    tests: [{ in: ["ai_high", "ai_mid"], say: "Vende sobre todo texto, código, imagen o trámites" }, t("gm_ch22", "<=", -1, "Su margen bruto cayó desde 2022"), t("rev_min3", "<=", 0, "Sus ventas bajaron algún año reciente")],
    why: "Cruza una actividad fácil de automatizar con señales de que ya pierde margen o ventas.", miss: "Una caída del margen puede tener otra causa. No demuestra que la IA sea la responsable." },
  { id: "ai_picks", label: "Venden la infraestructura de la IA", need: 2,
    es: ["(?:ganador[ae]s?|beneficiad[ao]s?|beneficiari[ao]s?) (?:de|por|con)(?: la)?(?: fiebre de la)? (?:ia|ai|inteligencia artificial)", "(?:que )?se benefici\\w+ (?:de|con)(?: la)? (?:ia|ai|inteligencia artificial)", "(?:palas|picos y palas|infraestructura) (?:para|de)(?: la)?(?: fiebre de la)? (?:ia|ai|inteligencia artificial)"],
    tests: [{ in: "picks", say: "Fabrica chips, equipos, redes o energía para centros de datos" }, t("rev_g", ">=", 15, "Sus ventas crecieron 15 % o más en el último año"), t("gm_ch22", ">=", 0, "Su margen bruto subió desde 2022")],
    why: "Busca a quien vende las herramientas, y pide que el auge ya se vea en ventas o margen.", miss: "La industria es amplia: incluye fabricantes de chips que no venden nada a centros de datos. Añade el tema «centros de datos» para afinar." },
  { id: "pricing", label: "Poder de precios", need: 3,
    es: ["(?:con )?(?:mucho |fuerte )?poder (?:de|para)(?: fijar| subir)?(?: los| sus)? precios?", "(?:que )?(?:puedan?|pueden) subir(?: los| sus)? precios(?: sin perder (?:clientes|ventas))?", "(?:que )?sub(?:an|en|ir)(?: los| sus)? precios(?: sin perder (?:clientes|ventas))?", "pricing power", "(?:que )?(?:aguant\\w+|resist\\w+|resistentes? a|protegid[ao]s? (?:de|contra)) la inflacion", "contra la inflacion"],
    tests: [t("gm", ">=", 40, "Se queda con 40 centavos o más de cada dólar vendido"), t("gm_sd5", "<=", 3, "Ese margen apenas se movió en cinco años"), t("gm_ch22", ">=", 0, "No bajó desde 2022, con costos más altos"), t("rev_min3", ">=", 0, "Siguió vendiendo más cada año")],
    why: "Si suben los costos y el margen no baja, el cliente está pagando el aumento.", miss: "Un margen estable también puede venir de contratos indexados o de precios regulados." },
  { id: "moat", label: "Ventaja competitiva", need: 4,
    es: ["(?:con |tengan? |tienen? )?(?:una? )?(?:fuertes? |gran(?:des)? |clara )?(?:ventajas? competitivas?|foso(?: defensivo| economico)?|moat|barreras? de entrada)(?: (?:fuertes?|clara|sostenibles?|duraderas?))?", "monopolios?|oligopolios?|dominantes?|lideres?(?: de(?: su| la)? (?:mercado|industria|sector))?", "(?:que )?(?:nadie|dificil(?:es)? de) (?:pueda )?copiar"],
    tests: [t("roic", ">=", 15, "Gana 15 % o más sobre el capital que usa"), { rel: "gm", op: ">=", say: "Su margen bruto supera al de la mitad de su industria" }, t("gm_sd5", "<=", 4, "Su margen se mantuvo estable cinco años"), t("ni_pos5", ">=", 100, "Ganó dinero todos los años recientes"), t("rev_min5", ">=", 0, "No tuvo un solo año de ventas a la baja")],
    why: "Una ventaja real deja huella: rentabilidad alta que los rivales no logran borrar con los años.", miss: "Muestra el resultado, no la causa. Lee el negocio para saber qué la protege." },
  { id: "boring", label: "Negocio aburrido y predecible", need: 4,
    es: ["(?:negocios? |empresas? )?(?:aburrid[ao]s?|predecibles?|previsibles?|sin sobresaltos|tranquil[ao]s?)(?: y (?:aburrid[ao]s?|predecibles?|previsibles?))?"],
    tests: [t("beta", "<=", 0.8, "Su acción se mueve menos que el mercado"), t("gm_sd5", "<=", 2, "Margen casi inmóvil"), t("rev_min5", ">=", -3, "Sin caídas de ventas mayores a 3 %"), t("ni_pos5", ">=", 100, "Ganó dinero todos los años recientes"), t("rev_g", "between", 0, 12, "Crece, pero sin euforia")],
    why: "Pocas sorpresas en ventas, margen y precio.", miss: "Aburrido no significa barato ni seguro." },
  { id: "machine", label: "Máquina de caja", need: 3,
    es: ["(?:maquinas?|vacas?) (?:de|lecheras?)(?: hacer| generar)? ?(?:caja|dinero|efectivo|lecheras?)?", "(?:que )?(?:gener\\w+|produ\\w+) (?:muchisima|muchisimo|montones de|toneladas de) (?:caja|efectivo|dinero)", "cash ?cows?"],
    tests: [t("fcf_m", ">=", 15, "Le quedan 15 centavos libres o más por dólar vendido"), t("fcf_pos5", ">=", 100, "Generó caja libre todos los años recientes"), t("cash_conv5", ">=", 90, "Casi toda su utilidad llega a la caja"), t("capex_rev", "<=", 6, "Necesita poca inversión para seguir")],
    why: "La caja es más difícil de maquillar que la utilidad.", miss: "Recortar inversión sube la caja hoy y puede costar crecimiento mañana." },
  { id: "acyclic", label: "Resisten las crisis", need: 3, veto: "cyclical",
    es: ["(?:que )?(?:no (?:dependan?|dependen?) (?:del|de un) ciclo(?: economico)?|(?:sean? |son )?(?:poco|no|anti) ?-?ciclic[ao]s?)", "(?:que )?(?:sean? |son )?(?:resist\\w+|aguant\\w+|sobreviv\\w+|soport\\w+|resilientes?|defensiv[ao]s?|protegid[ao]s?|a prueba)(?: bien)?(?: a| ante| contra| en| de| frente a)?(?: las?| una?| los?)? (?:recesion(?:es)?|crisis|ciclo|caidas? de la economia)"],
    tests: [t("rev_min10", ">=", -8, "Su peor año en una década fue una caída menor a 8 %"), t("beta", "<=", 0.9, "Su acción cae menos que el mercado"), t("ni_pos5", ">=", 100, "Ganó dinero todos los años recientes"), t("de", "<=", 0.8, "No depende de deuda")],
    why: "Mira qué pasó de verdad en su peor año, que casi siempre incluye 2020.", miss: "La próxima crisis puede golpear por otro lado." },
  { id: "essential", label: "Venden algo de uso diario", need: 1,
    es: ["(?:que )?(?:la gente |todos |todo el mundo )?(?:us[ae]n?|compr[ae]n?|necesit[ae]n?|consum[ae]n?)(?: la gente| todo el mundo)? (?:todos los dias|a diario|cada dia|siempre)", "(?:productos?|servicios?|negocios?|bienes)? ?(?:esencial(?:es)?|basicos?|de primera necesidad|imprescindibles?|indispensables?)"],
    tests: [{ in: "essential", say: "Alimentos, higiene, luz, agua, medicinas o comunicación" }],
    why: "Agrupa industrias cuyo producto se sigue comprando en cualquier momento.", miss: "La clasificación es por industria, no por producto." },
  { id: "fortress", label: "Balance a prueba de golpes", need: 3,
    es: ["(?:balance|finanzas|solidez financiera)? ?(?:a prueba de (?:balas|golpes|bombas)|fortalezas?|blindad[ao]s?)(?: financier[ao]s?)?", "(?:que )?(?:nunca|no|dificilmente) (?:puedan? |vayan? a )?quieb\\w+|(?:sin|poco|bajo) riesgo de quiebra|(?:mucha|gran|alta) solidez(?: financiera)?|financieramente (?:solid|sana|fuerte)[a-z]*"],
    tests: [t("net_cash_pct", ">=", 0, "Más caja que deuda"), t("cr", ">=", 1.5, "Cubre sus pagos del próximo año con holgura"), t("altman", ">=", 3, "Lejos de la zona de quiebra según Altman"), t("fcf_pos5", ">=", 80, "Generó caja casi todos los años")],
    why: "Aguantar un mal año sin pedir dinero evita vender acciones o endeudarse en el peor momento.", miss: "No sirve para bancos ni aseguradoras: su balance se lee de otra forma." },
  { id: "turn", label: "En plena recuperación", need: 3,
    es: ["(?:en )?(?:plena )?(?:recuperacion|reestructuracion|turnarounds?)|punto de (?:giro|inflexion)|(?:que )?(?:se esten? recuperando|esten? (?:mejorando|dando la vuelta))|recuperandose"],
    tests: [t("rev_g", ">=", 3, "Vuelve a vender más"), t("accel", ">=", 0, "El último trimestre fue mejor que el año"), t("ni_pos5", "<=", 80, "Perdió dinero algún año reciente"), t("nm", ">=", 0, "Ya gana dinero"), t("off_high", "<=", -15, "La bolsa todavía desconfía")],
    why: "Busca que el negocio mejore antes de que lo refleje el precio.", miss: "Un buen trimestre no confirma un cambio." },
  { id: "allocator", label: "Usan bien el dinero del accionista", need: 3,
    es: ["(?:buen[ao]s? |excelentes? )?(?:asignador(?:es)?|asignacion|gestion) de(?:l)? capital|(?:que )?(?:usan|usen|cuidan|cuiden) (?:bien )?el dinero(?: del accionista| de los accionistas)?|(?:buen[ao]s? |excelentes? )(?:directiv[ao]s?|gerencia|administracion|gestion|management)"],
    tests: [t("roic", ">=", 12, "Gana 12 % o más sobre el capital"), t("buyback", ">=", 0, "No emite acciones a costa del socio"), t("cash_conv5", ">=", 80, "Su utilidad se convierte en caja"), t("de", "<=", 1, "Deuda moderada")],
    why: "Juzga lo que hicieron con el dinero, no lo que dicen.", miss: "No mide si compraron empresas caras: mira también el goodwill." },
  { id: "light", label: "Crecen con poca inversión", need: 2,
    es: ["(?:asset ?light|(?:poc[oa]s?|liger[ao]s? (?:de|en)|baj[ao]) (?:activos|capital|inversion)|escalables?|(?:que )?(?:escal\\w+|crec\\w+) (?:con|sin) (?:poca |mucha |necesitar )?(?:inversion|capital))"],
    tests: [t("capex_rev", "<=", 4, "Invierte 4 centavos o menos por dólar vendido"), t("gp_assets", ">=", 35, "Exprime sus activos"), t("roic", ">=", 15, "Cada dólar reinvertido rinde")],
    why: "Si vender más no exige más fábricas, el crecimiento queda en la caja.", miss: "El gasto en investigación y ventas también es inversión, y aquí no aparece." },
  { id: "garp", label: "Crecimiento a precio razonable", need: 3,
    es: ["(?:garp|crecimiento (?:a|con)(?: un)? (?:buen precio|precio (?:razonable|justo|barato|atractivo)))|(?:que )?cre\\w+ (?:pero |y )?(?:sin estar car[ao]s|a buen precio|baratas)"],
    tests: [t("rev_g", ">=", 12, "Sus ventas crecen 12 % o más"), t("peg", "between", 0, 1.5, "Pagas poco por cada punto de crecimiento"), t("ev_ebitda", "between", 0, 18, "Cuesta menos de 18 veces su EBITDA"), t("nm", ">=", 5, "Ya es rentable")],
    why: "Combina ritmo y precio para no pagar el futuro por adelantado.", miss: "El PEG usa estimaciones de analistas, que suelen ser optimistas." },
  { id: "trap", label: "Sin señales de trampa de valor", need: 4,
    es: ["(?:que )?(?:no (?:sean? |son )|sin (?:ser )?|evit\\w+ )(?:las? |una? )?(?:value traps?|trampas?(?: de valor)?)"],
    tests: [t("rev_min3", ">=", -5, "Sus ventas no se están hundiendo"), t("fcf_pos5", ">=", 80, "Genera caja casi siempre"), t("roic", ">=", 8, "Gana algo más que el costo de su capital"), t("nd_ebitda", "<=", 3, "Su deuda es manejable"), t("piotroski", ">=", 5, "Sus cuentas mejoran más de lo que empeoran")],
    why: "Lo barato que sigue cayendo suele tener ventas en declive, deuda alta o caja que no aparece.", miss: "Una empresa buena puede fallar dos pruebas en su peor año." },
].map((c) => ({ ...c, tests: c.tests.map((x, k) => ({ ...x, k })) }));
export const conceptById = Object.fromEntries(CONCEPTS.map((c) => [c.id, c]));
export const conceptMetrics = (id) => conceptById[id]?.tests.map((x) => x.id ?? x.rel).filter(Boolean) ?? [];

import { passes } from "./history.js";
const ok = Number.isFinite, sets = new Map();
export const inGroup = (g, name) => [].concat(g).some((k) => { if (!sets.has(k)) sets.set(k, new Set(GROUPS[k])); return sets.get(k).has(name); });
// Resultado de cada prueba para una empresa: true, false o null si falta el dato (nunca cuenta como superada)
export function checkTest(x, D, i, median) {
  const ind = D.industries[D.industry[i]];
  if (x.in) return inGroup(x.in, ind);
  if (x.out) return !inGroup(x.out, ind) && !inGroup("ai_high", ind);
  const v = D.cols[x.id ?? x.rel]?.[i]; if (!ok(v)) return null;
  if (x.rel) { const m = median(x.rel, D.industry[i]); return ok(m) ? (x.op === ">=" ? v > m : v < m) : null; }
  return passes(v, x);
}
export function checkConcept(id, D, i, median) {
  const c = conceptById[id], res = c.tests.map((x) => checkTest(x, D, i, median)), blocked = (!!c.veto && inGroup(c.veto, D.industries[D.industry[i]])) || (c.must != null && res[c.must] !== true);
  return { res, blocked, need: c.need, pass: res.filter((r) => r === true).length, known: res.filter((r) => r !== null).length };
}
