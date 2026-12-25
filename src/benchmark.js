// Comparación transversal. La empresa estudiada nunca forma parte de la referencia.
// Tampoco se aplican los filtros del ranking: ocultar perdedores sesgaría la mediana.
const finite = Number.isFinite;
export const MIN_PEERS = 5;
const quote = new Set(["price", "hi52", "lo52", "graham"]);
const perShare = new Set(["eps_ttm", "eps_fwd", "pt_low", "pt_avg", "pt_high"]);
export const sameCurrencyOnly = (id) => quote.has(id) || perShare.has(id);

export function referenceGroup(D, i, mode = "world") {
  const industry = D.industries[D.industry[i]];
  if (!industry || industry === "—") return { peers: [], size: null };
  const size = D.cols.revenue[i] > 0 ? "revenue" : D.cols.mcap[i] > 0 ? "mcap" : null;
  const distance = (j) => !size || !(D.cols[size][j] > 0) ? Infinity :
    Math.abs(Math.log(D.cols[size][j] / D.cols[size][i]));
  const peers = [];
  const names = new Set(), isins = new Set();
  function duplicate(j) {
    const name = D.name[j]?.trim().toLowerCase();
    const isin = D.isin?.[j];
    if ((isin && isins.has(isin)) || (name && names.has(name))) return true;
    if (name) names.add(name);
    if (isin) isins.add(isin);
    return false;
  }
  duplicate(i);
  for (let j = 0; j < D.n; j++) {
    if (j === i || D.industry[j] !== D.industry[i] || !D.common[j] || !(D.cols.mcap[j] > 0)) continue;
    if (mode === "country" && (D.country[j] !== D.country[i] || D.countries[D.country[j]] === "—")) continue;
    if (mode === "size" && distance(j) > Math.log(4)) continue;
    if (!duplicate(j)) peers.push(j);
  }
  peers.sort((a, b) => distance(a) - distance(b) || D.cols.mcap[b] - D.cols.mcap[a]);
  return { peers, size };
}

// La posición muestra magnitud, no "calidad". Repartimos los empates por la mitad.
export function percentile(sorted, x) {
  if (!finite(x) || sorted.length < MIN_PEERS) return null;
  let below = 0, tied = 0;
  for (const y of sorted) {
    if (y < x) below++;
    else if (y === x) tied++;
    else break;
  }
  return 100 * (below + tied / 2) / sorted.length;
}

function quantile(sorted, p) {
  if (sorted.length < MIN_PEERS) return null;
  const k = p * (sorted.length - 1), lo = Math.floor(k), hi = Math.ceil(k);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (k - lo);
}

export function metricNeeds(id) {
  if (id === "runway") return [id, "fcf"];
  if (id === "net_cash_pct") return [id, "cash", "debt"];
  return [id];
}

export function metricNote(D, id, i) {
  if (id === "pt_upside" && D.cur[i] !== "USD") return "Sin conversión verificada entre el precio y el objetivo.";
  if (id === "net_cash_pct" && (!finite(D.cols.cash?.[i]) || !finite(D.cols.debt?.[i]))) return "Falta caja o deuda.";
  if (id === "runway" && finite(D.cols.fcf?.[i]) && D.cols.fcf[i] >= 0) return "No aplica mientras el flujo libre sea positivo o cero.";
  if (id === "mcap_fix" && !finite(D.cols[id]?.[i])) return "Sin corrección registrada.";
  if (id === "de" && D.cols[id]?.[i] < 0) return "El patrimonio negativo impide comparar el apalancamiento.";
  return "";
}

export function metricValue(D, id, i, j) {
  if (j == null || metricNote(D, id, j)) return null;
  // La unidad monetaria de los importes por acción puede no coincidir con la cotización.
  if (sameCurrencyOnly(id) && j !== i && (!D.cur[i] || D.cur[j] !== D.cur[i])) return null;
  const x = D.cols[id]?.[j];
  return finite(x) ? x : null;
}

export function compareMetric(D, id, i, peers) {
  const values = peers.map((j) => metricValue(D, id, i, j)).filter(finite).sort((a, b) => a - b);
  const value = metricValue(D, id, i, i);
  const binary = id === "founder";
  const n = values.length;
  return {
    values, value, n, binary,
    median: quantile(values, 0.5), q1: quantile(values, 0.25), q3: quantile(values, 0.75),
    pct: binary ? null : percentile(values, value),
    share: binary && n >= MIN_PEERS ? 100 * values.filter((x) => x >= 0.5).length / n : null,
  };
}

export function unitNote(D, m, i) {
  if (quote.has(m.id)) return "Cotización en " + (D.cur[i] || "moneda sin identificar") + ". Solo se comparan monedas iguales.";
  if (perShare.has(m.id)) return "Importe por acción en unidades del proveedor. Solo se muestran pares con la misma moneda de cotización. Verifica la divisa del dato antes de contrastarlo con el precio.";
  if (m.unit === "usd") return "Importes en dólares de EE. UU. (USD). K = miles, M = millones, B = miles de millones y T = billones.";
  if (m.unit === "date") return "Fechas en UTC según el calendario de la fuente.";
  return "";
}

// Descripciones concisas para las métricas con supuestos o advertencias particulares.
const definitions = {
  mcap: "Valor de mercado del capital, tras las correcciones de escala del screener cuando proceden.",
  ev: "Valor de la empresa con el ajuste de capitalización que corresponda.",
  pe: "Cuántas veces la utilidad anual por acción se paga hoy. Con pérdidas, el múltiplo deja de ser útil.",
  pe_fwd: "Precio actual dividido por la utilidad por acción que los analistas estiman para el próximo ejercicio. La previsión puede cambiar.",
  ps: "Cuánto se paga en bolsa por cada dólar de ventas. Dos empresas con las mismas ventas pueden tener márgenes muy distintos.",
  pb: "Precio dividido por el patrimonio contable por acción. Un descuento elevado puede reflejar pérdidas futuras.",
  peg: "Relación entre precio sobre utilidad y crecimiento del beneficio por acción. Un crecimiento negativo dificulta la comparación.",
  ev_ebitda: "Valor del negocio dividido por el resultado antes de intereses, impuestos, depreciaciones y amortizaciones. Este resultado omite la inversión para mantener el negocio.",
  gm: "Porcentaje de cada venta que queda tras cubrir el coste directo del producto o servicio.",
  om: "Porcentaje de cada venta que queda tras los gastos de operación, antes de intereses e impuestos.",
  nm: "Parte de las ventas que queda como utilidad tras gastos e impuestos. Puede incluir ganancias no recurrentes.",
  fcf_m: "Porcentaje de las ventas que queda en efectivo después de financiar la operación y la inversión en activos fijos.",
  mcap_fix: "Factor de corrección aplicado a la capitalización original. Solo se incluyen las empresas ajustadas.",
  fcf_yield: "Flujo libre de los últimos doce meses dividido por el valor de mercado del capital.",
  bm: "Patrimonio contable dividido por capitalización. Un valor negativo indica patrimonio negativo.",
  rev_g: "Cambio porcentual de los ingresos de los últimos doce meses respecto de los doce anteriores.",
  rev_cagr5: "Tasa anual constante que llevaría las ventas de hace cinco años a las actuales. Los resultados de cada año pueden diferir.",
  rev_fwd_g: "Ingresos previstos para el próximo ejercicio frente a las ventas de los últimos doce meses. Son periodos de cierre potencialmente distintos.",
  invest_gap: "Crecimiento anual de activos menos crecimiento de EBITDA del ejercicio. El segundo se limita a un rango de −100 % a 300 %.",
  runway: "Caja dividida por el flujo libre anual consumido. Solo se comparan empresas que gastan más caja de la que generan. El máximo mostrado es 50 años.",
  founder: "La fuente busca el cargo de fundador entre los directivos. La barra indica qué proporción de los pares tiene esa señal.",
  insider_pct: "Participación en manos de directivos o consejeros.",
  inst_pct: "Participación declarada por inversores institucionales.",
  short_pct: "Porcentaje de las acciones de libre circulación vendidas en corto. La cobertura es mayor en Estados Unidos.",
  shares_g1: "Variación en un año del número de acciones según los informes estadounidenses. Un aumento puede reducir la participación de cada accionista.",
  shares_g3: "Crecimiento anual compuesto del número de acciones a tres años, calculado con informes de Estados Unidos.",
  eps_rev30: "Cambio porcentual en la estimación del beneficio por acción del ejercicio en los últimos 30 días.",
  eps_rev90: "Cambio porcentual en la estimación del beneficio por acción del ejercicio en los últimos 90 días.",
  pt_avg: "Media de precios objetivo de analistas.",
  pt_upside: "Objetivo medio dividido por el último precio, menos uno. Restringido a cotizaciones en USD.",
  graham: "Raíz cuadrada de 22,5 veces el producto del beneficio y el valor contable por acción. Referencia teórica.",
  de: "Deuda financiera dividida por patrimonio. Se excluyen los cocientes negativos.",
  roe: "Utilidad en relación con el patrimonio de los accionistas. Una base de capital pequeña puede inflar este porcentaje.",
  roa: "Utilidad en relación con el total de activos que emplea la empresa.",
  earn_yield: "Utilidad por acción en relación con el precio. Las operaciones de capital pueden distorsionar este dato.",
  buyback: "Recompras netas en proporción a la capitalización. Una cifra negativa requiere revisar emisiones de acciones.",
  off_low: "Precio actual dividido por el mínimo de las últimas 52 semanas, menos uno.",
  off_high: "Precio actual dividido por el máximo de las últimas 52 semanas, menos uno.",
  altman: "Indicador contable de solvencia. Los umbrales dependen del tipo de negocio.",
  beneish: "Indicador de posibles anomalías contables que requiere contrastar las cuentas.",
  roic: "Rendimiento del capital invertido. La deuda y los ajustes contables pueden alterar la base de capital.",
  gp_assets: "Utilidad bruta dividida por los activos totales.",
  rev_breadth: "Revisiones al alza menos revisiones a la baja, divididas por su suma. Va de −1 a 1.",
  rd_rev: "Inversión en investigación y desarrollo como porcentaje de los ingresos.",
  accel: "Diferencia en puntos porcentuales entre el crecimiento interanual del último trimestre y el de los últimos doce meses.",
  rule40: "Suma del crecimiento de las ventas y el margen de flujo de caja libre.",
};

export const explainMetric = (m) => definitions[m.id] || m.desc;

// Son preguntas de contraste. Una foto de los márgenes no demuestra un foso económico.
export function businessLens(D, i) {
  const industry = D.industries[D.industry[i]] || "";
  const sector = D.sectors[D.sector[i]];
  const normal = ["roic", "om", "fcf_m"];
  const lens = (title, test, ids = normal, financial = false) => ({ title, test, ids, financial });
  if (industry === "Airlines")
    return lens("Coste por asiento y red de rutas", "Compara costes por asiento y kilómetro sin combustible, ocupación y alquileres de flota. Si el margen se evapora al normalizar el combustible o refinanciar la deuda, la ventaja es frágil.");
  if (/Banks|Brokers|Insurance|Savings|Financial Conglomerates/.test(industry))
    return lens("Financiación y disciplina de riesgo", /Insurance/.test(industry)
      ? "Contrasta la renovación de pólizas, siniestralidad, reservas y solvencia en años adversos. Un buen año de inversiones puede ocultar pérdidas de suscripción."
      : "Contrasta el coste de captar fondos, la pérdida de clientes y la morosidad a lo largo del ciclo. Revisa si el apalancamiento explica la rentabilidad.",
    ["roe", "roa", "rev_cagr5"], true);
  if (/Software|Data Processing|Information Technology Services/.test(industry))
    return lens("Costes de cambio y efecto de red", "Revisa renovaciones, uso y pérdida de clientes tras subidas de precio. Si basta una oferta más barata para que migren, la barrera es débil.", ["gm", "roic", "fcf_m"]);
  if (/Pharmaceutical|Biotech|Medical Specialties/.test(industry))
    return lens("Patentes y sustitución", "Comprueba la concentración de ventas por producto, los vencimientos de patentes y la entrada de alternativas más baratas.", ["gm", "roic", "om"]);
  if (/Semiconductor|Electronic Components/.test(industry))
    return lens("Tecnología y costes de sustitución", "Revisa cuota por segmento, rendimiento de fabricación y dependencia de clientes clave. Contrasta los márgenes en un ciclo de menor demanda.", ["gm", "roic", "fcf_m"]);
  if (sector === "Utilities" || /Railroads|Pipelines|Telecommunications/.test(industry))
    return lens("Escala y barreras de entrada", "Revisa concesiones, tarifas y coste de replicar la red. Comprueba si la regulación permite recuperar la inversión.");
  if (/Energy Minerals|Non-Energy Minerals/.test(sector))
    return lens("Costes de producción", "Compara el coste por unidad y la inversión de mantenimiento con los de otros productores durante un ciclo completo de precios.");
  if (/Consumer Non-Durables|Retail Trade/.test(sector))
    return lens("Marca y distribución", "Comprueba si conserva volumen y cuota al subir precios y si necesita más promoción para vender lo mismo.", ["gm", "om", "roic"]);
  return lens("Eficiencia y poder de fijación de precios", "Contrasta costes unitarios, retención de clientes y cuota de mercado. Revisa si conserva márgenes cuando los rivales bajan precios.");
}
