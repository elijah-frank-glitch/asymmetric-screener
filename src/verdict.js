// Lectura de una empresa a partir de sus cifras y de su descripción: ventajas, desventajas, qué podría mejorar, moat y analistas.
// Son reglas fijas y a la vista, no opiniones: cada frase sale con el dato que la sostiene. Si falta el dato, la frase no aparece.
import { growthOf, shareOf } from "./statements.js";
import { fmtUsd } from "./format.js";
const ok = Number.isFinite, nf = (x, d = 0) => Math.abs(x).toLocaleString("es", { maximumFractionDigits: d, useGrouping: "always" }), pc = (x, d = 0) => (x < 0 ? "−" : "") + nf(x, d) + " %";
const sd = (a) => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
// métricas de toda la industria que necesita esta lectura
export const VERDICT_IDS = ["gm", "om", "nm", "roic", "roe", "fcf_m", "capex_rev", "sga_rev", "pe", "ps", "rev_g", "rd_rev"];
const against = (x, m, d = Math.min(Math.abs(x), Math.abs(m)) < 10 ? 1 : 0) => `${pc(x, d)} frente a ${pc(m, d)} de la empresa típica de su industria.`;

// S: estados · v: lector de métricas · med: mediana de la industria · bank: entidad financiera
export function prosAndCons({ S, v, med, bank }) {
  const out = [], add = (side, k, id, title, why, see) => out.push({ side, k, id, title, why, see }), g = growthOf(S), up = g.filter((x) => x.g > 0).length, gm = shareOf(S, "gp"), last5 = (id) => S.cols.slice(-5).map((c) => c[id]).filter(ok);
  if (g.length >= 5) {
    if (up === g.length) add("pro", 3, "growth", `Creció todos los años: ${g.length} de ${g.length}`, `Sus ventas no cayeron en ningún ejercicio desde ${g[0].y}.`, "rev"); else if (up / g.length >= 0.8) add("pro", 2, "growth", `Creció en ${up} de ${g.length} años`, `Solo cayó en ${g.filter((x) => !(x.g > 0)).map((x) => x.y).join(" y ")}.`, "rev");
    else if (up / g.length <= 0.5) add("con", 2, "growth", `Sus ventas cayeron en ${g.length - up} de ${g.length} años`, "Le cuesta crecer de forma sostenida.", "rev");
  }
  const rg = v("rev_g"), c5 = v("rev_cagr5"); if (ok(rg) && ok(c5) && c5 > 4) { if (rg < c5 / 2) add("con", 2, "slow", "Se está frenando", `Creció ${pc(rg)} en el último año. Venía creciendo ${pc(c5)} anual en cinco años.`, "rev"); else if (rg > c5 * 1.4 && rg > 10) add("pro", 2, "slow", "Está acelerando", `Creció ${pc(rg)} en el último año, más que su ritmo de cinco años, ${pc(c5)}.`, "rev"); }
  if (!bank) {
    const m = v("gm"), mm = med("gm"); if (ok(m) && ok(mm)) { if (m > mm + 8) add("pro", 2, "gm", "Se queda con más de cada venta que sus rivales", "Margen bruto: " + against(m, mm), "gp"); else if (m < mm - 8) add("con", 2, "gm", "Se queda con menos de cada venta que sus rivales", "Margen bruto: " + against(m, mm), "gp"); }
    if (gm.length >= 5) { const a = gm.slice(-5).map((x) => x.x), w = Math.max(...a) - Math.min(...a), d = a.at(-1) - a[0]; if (w <= 4 && a.at(-1) > 25) add("pro", 2, "stable", "Defiende su margen", `En cinco ejercicios su margen bruto solo se movió ${nf(w, 1)} puntos.`, "gp"); else if (d <= -5) add("con", 2, "stable", "Su margen se encoge", `Perdió ${nf(d, 1)} puntos de margen bruto en cinco ejercicios.`, "gp"); else if (d >= 5) add("pro", 2, "stable", "Su margen se ensancha", `Ganó ${nf(d, 1)} puntos de margen bruto en cinco ejercicios.`, "gp"); }
    const r = v("roic"), rm = med("roic"); if (ok(r)) { if (r >= 15 && !(r <= rm)) add("pro", 3, "roic", `Gana ${nf(r)} dólares por cada cien que invierte`, ok(rm) ? "Retorno sobre el capital: " + against(r, rm) : "Es su retorno sobre el capital invertido.", "oi"); else if (r < 6 && !(v("nm") < 0)) add("con", 2, "roic", "Su capital rinde poco", `Gana ${nf(r, 1)} dólares al año por cada cien que usa. Crecer así no crea mucho valor.`, "oi"); }
    const f = last5("fcf"), n = last5("ni"), sf = f.reduce((a, b) => a + b, 0), sn = n.reduce((a, b) => a + b, 0);
    if (f.length >= 4) { const yes = f.filter((x) => x > 0).length; if (yes === f.length && sn > 0 && sf / sn >= 0.8) add("pro", 3, "cash", "Su utilidad se convierte en dinero", `En ${f.length} ejercicios, por cada dólar de utilidad entraron ${nf((100 * sf) / sn)} centavos de caja libre.`, "fcf"); else if (yes <= f.length / 2) add("con", 3, "cash", "Consume más caja de la que genera", `Terminó con caja libre negativa en ${f.length - yes} de sus últimos ${f.length} ejercicios.`, "fcf"); else if (sn > 0 && sf / sn < 0.5) add("con", 2, "cash", "Poca de su utilidad llega a la caja", `Por cada dólar de utilidad entraron ${nf(Math.max(0, (100 * sf) / sn))} centavos en ${f.length} ejercicios.`, "fcf"); }
    const keep = S.cols.slice(-3).map((c) => c.kept).filter(ok); if (keep.length === 3 && keep.filter((x) => x < 0).length >= 2) add("con", 2, "payout", "Reparte más caja de la que genera", `En ${keep.filter((x) => x < 0).length} de sus últimos 3 ejercicios, dividendos y recompras superaron su caja libre. La diferencia sale de su caja o de deuda.`, "kept");
    const nms = shareOf(S, "ni").slice(-8).map((x) => x.x).sort((a, b) => a - b), usual = nms[nms.length >> 1], nmx = v("nm"); if (nms.length >= 5 && usual > 0 && nmx > usual * 1.5 && nmx > usual + 5) add("con", 2, "peak", "Gana mucho más de lo habitual en ella", `Su margen neto es ${pc(nmx)} y su mediana de ${nms.length} ejercicios es ${pc(usual)}. Si volviera a ella, ganaría ${fmtUsd(((nmx - usual) * v("revenue")) / 100)} menos al año.`, "ni");
    const net = ok(v("cash")) && ok(v("debt")) ? v("cash") - v("debt") : NaN, nd = v("nd_ebitda"); if (net > 0) add("pro", 2, "debt", "Podría pagar toda su deuda hoy", `Tiene ${fmtUsd(v("cash"))} en caja y debe ${fmtUsd(v("debt"))}.`, "debt"); else if (nd > 4) add("con", 3, "debt", "Carga con mucha deuda", `Debe ${nf(nd, 1)} años de sus ganancias operativas, después de restar su caja.`, "debt");
    if (v("runway") > 0 && v("runway") < 2 && v("fcf") < 0) add("con", 3, "runway", "Se queda sin caja pronto", `Al ritmo actual le dura unos ${nf(v("runway") * 12)} meses.`, "fcf");
    if (v("goodwill_assets") > 35) add("con", 1, "gw", "Buena parte de sus activos son compras pasadas", `${pc(v("goodwill_assets"))} de lo que tiene es fondo de comercio. Si esas compras fallan, se borra.`, "gw");
  } else { const r = v("roe"), m = med("roe"); if (ok(r) && ok(m)) { if (r > m + 4) add("pro", 3, "roe", "Rinde más que otras entidades", "Retorno sobre el patrimonio: " + against(r, m), "eq"); else if (r < m - 4) add("con", 3, "roe", "Rinde menos que otras entidades", "Retorno sobre el patrimonio: " + against(r, m), "eq"); } }
  const s3 = v("shares_g3"); if (s3 <= -1) add("pro", 2, "shares", "Cada año tocas a más empresa", `El número de acciones baja ${nf(s3, 1)} % anual en tres años.`, "sh"); else if (s3 >= 4) add("con", 2, "shares", "Reparte la empresa entre más acciones", `El número de acciones sube ${nf(s3, 1)} % anual en tres años: tu parte se achica.`, "sh");
  if (v("founder") >= 0.5) add("pro", 1, "founder", "La dirige quien la fundó", "Según los cargos que publica la empresa."); if (v("insider_pct") >= 10 && v("insider_pct") <= 95) add("pro", 1, "insiders", "Sus directivos se juegan su dinero", `Tienen ${pc(v("insider_pct"))} de las acciones.`);
  if (v("short_pct") >= 10) add("con", 1, "short", "Muchos apuestan en contra", `${pc(v("short_pct"))} de las acciones en circulación están vendidas en corto.`);
  const e = v("eps_rev90"); if (e >= 5) add("pro", 1, "rev", "Los analistas suben sus estimaciones", `La utilidad que esperan para el año subió ${pc(e)} en noventa días.`, null); else if (e <= -5) add("con", 1, "rev", "Los analistas recortan sus estimaciones", `La utilidad que esperan para el año bajó ${pc(-e)} en noventa días.`, null);
  const fg = v("rev_fwd_g"); if (ok(fg) && ok(rg) && rg > 20 && fg < rg / 2.5) add("con", 1, "brake", "Los analistas esperan que frene", `Para su próximo ejercicio estiman ventas ${pc(fg)} ${fg >= 0 ? "mayores" : "menores"} que las de los últimos doce meses. En el último año creció ${pc(rg)}.`, "rev");
  const p = v("pe"), pm = med("pe"); if (p > 0 && ok(pm)) { if (p > pm * 1.8) add("con", 2, "price", "El mercado ya espera mucho de ella", `Cuesta ${nf(p, 1)} veces su utilidad. En su industria lo típico es ${nf(pm, 1)}.`, null); else if (p < pm * 0.6) add("pro", 1, "price", "Cuesta menos que sus rivales", `Cotiza a ${nf(p, 1)} veces su utilidad. En su industria lo típico es ${nf(pm, 1)}. Averigua por qué.`, null); }
  if (v("altman") < 1.8 && !bank && ok(v("altman"))) add("con", 2, "altman", "Su solvencia merece una revisión", `Su puntaje Altman es ${v("altman").toLocaleString("es", { maximumFractionDigits: 1 })}. Por debajo de 1,8 la fórmula señala tensión financiera.`, "li");
  out.sort((a, b) => b.k - a.k); return { pros: out.filter((x) => x.side === "pro"), cons: out.filter((x) => x.side === "con") };
}

// Qué ganaría si igualara a la empresa típica de su industria. No es un pronóstico: mide el tamaño de la brecha en dólares al año.
export function improvements({ S, v, med, bank }) {
  const rev = v("revenue"), out = []; if (!(rev > 0) || bank) return out;
  const gap = (id, low, title, how, unit) => { const x = v(id), m = med(id); if (!ok(x) || !ok(m)) return; const d = low ? x - m : m - x; if (d < 1) return; out.push({ id, title, how, x, m, usd: (Math.min(d, 60) * rev) / 100, unit }); };
  gap("gm", false, "Producir más barato o cobrar mejor", "Su margen bruto está por debajo del típico. Se corrige con precio, con volumen o con costos de producción.", "utilidad bruta");
  gap("sga_rev", true, "Gastar menos en vender y administrar", "Dedica más de cada venta a sueldos, publicidad y oficinas que la empresa típica.", "gastos de operación");
  gap("om", false, "Operar con más eficiencia", "Después de todos sus gastos, la operación le deja menos que a la empresa típica.", "utilidad operativa");
  gap("capex_rev", true, "Necesitar menos inversión para vender lo mismo", "Invierte más en activos por cada dólar vendido. Puede ser crecimiento o un negocio más pesado.", "inversión");
  gap("fcf_m", false, "Convertir más ventas en caja", "De cada venta termina en la caja menos que en la empresa típica.", "caja libre");
  // y frente a sí misma: su mejor año demuestra que sabe hacerlo
  for (const [id, line, title, unit] of [["om", "oi", "Volver a su mejor margen operativo", "utilidad operativa"], ["fcf_m", "fcf", "Volver a su mejor año de caja", "caja libre"]]) { const best = shareOf(S, line).sort((a, b) => b.x - a.x)[0], x = v(id); if (best && ok(x) && best.x > x + 2 && best.x < 80 && !out.some((o) => o.id === id)) out.push({ id: id + "0", title, how: `Lo logró en ${best.y}.`, x, m: best.x, usd: ((best.x - x) * rev) / 100, unit, own: best.y }); }
  return out.sort((x, y) => y.usd - x.usd);
}

// ---------- moat fundamental: cinco fuentes. Las palabras salen de su descripción (en inglés); la huella, de sus cifras.
const SOURCES = [
  { id: "switch", name: "Cambiar cuesta", what: "Sus clientes pierden tiempo, datos o seguridad si se van.", words: /\b(subscriptions?|recurring|software[- ]as[- ]a[- ]service|saas|mission[- ]critical|enterprise software|cloud platforms?|cloud[- ]based|long[- ]term (?:contracts|agreements)|maintenance (?:services|contracts)|integrated solutions|erp|payroll|core banking|aftermarket|installed base)\b/gi,
    trace: ({ S, v }) => { const a = shareOf(S, "gp").slice(-5).map((x) => x.x), g = growthOf(S).slice(-5); return a.length >= 4 && g.length >= 4 ? [sd(a) <= 3 && g.every((x) => x.g > -3), `Margen bruto con ${nf(sd(a), 1)} puntos de variación y ${g.filter((x) => x.g > 0).length} de ${g.length} años creciendo.`] : null; }, ask: "¿Cuántos clientes se van cada año y qué pasa cuando sube los precios?" },
  { id: "network", name: "Más usuarios, más valor", what: "Cada usuario nuevo la hace más útil para los demás.", words: /\b(marketplaces?|social network(?:ing)?|payment networks?|online platforms?|exchange operator|user community|peer[- ]to[- ]peer|app store|advertis(?:ers|ing) platform|matching|two[- ]sided|messaging|developers? (?:platform|ecosystem)|CUDA|card network)\b/gi,
    trace: ({ v, med }) => { const g = v("rev_g"), o = v("om"), m = med("om"); return ok(g) && ok(o) && ok(m) ? [g > 8 && o > m + 5, `Ventas ${g >= 0 ? "+" : ""}${pc(g)} con margen operativo de ${pc(o)}; lo típico es ${pc(m)}.`] : null; }, ask: "¿Los usuarios usan a la vez a la competencia, o solo a esta?" },
  { id: "intangible", name: "Marca, patentes o licencias", what: "Tiene algo que otros no pueden copiar legalmente o de lo que el cliente se fía.", words: /\b(patent(?:s|ed)?|proprietary|brands?|brand names?|trademarks?|licens(?:e|es|ed|ing)|luxury|FDA|biologics?|vaccines?|exclusive rights?|concessions?|franchis(?:e|es|ing))\b/gi,
    trace: ({ v, med }) => { const x = v("gm"), m = med("gm"); return ok(x) && ok(m) ? [x > m + 8, "Margen bruto de " + against(x, m)] : null; }, ask: "¿Cuándo vencen sus patentes o licencias, y pagaría el cliente lo mismo sin la marca?" },
  { id: "cost", name: "Produce más barato", what: "Su escala, su proceso o su ubicación le dan un costo que otros no alcanzan.", words: /\b(low[- ]cost|largest|leading (?:producer|manufacturer|supplier|provider)|vertically integrated|large[- ]scale|economies of scale|wholesale|warehouse clubs?|discount stores?|distribution (?:network|centers)|refiner(?:y|ies)|foundry|contract manufactur(?:er|ing))\b/gi,
    trace: ({ v, med }) => { const x = v("om"), m = med("om"); return ok(x) && ok(m) ? [x > m + 4, "Margen operativo de " + against(x, m)] : null; }, ask: "Si un rival baja sus precios 10 %, ¿quién pierde dinero primero?" },
  { id: "niche", name: "Un mercado donde no cabe otro", what: "Una red, una concesión o un territorio donde duplicar la inversión no compensa.", words: /\b(pipelines?|railroads?|railways?|airports?|ports?|toll roads?|transmission (?:lines|network)|electric(?:ity)? (?:distribution|transmission|utility)|water (?:supply|utility)|utilit(?:y|ies)|regulated|towers?|stock exchange|clearing|telecommunications? network|landfills?|waste|cemeter(?:y|ies))\b/gi,
    trace: ({ v }) => { const c = v("capex_rev"), o = v("om"); return ok(c) && ok(o) ? [c > 10 && o > 15, `Invierte ${pc(c)} de sus ventas y aun así su margen operativo es ${pc(o)}.`] : null; }, ask: "¿Quién fija la tarifa y qué puede cambiar cuando se renueve la concesión?" },
];
export const MOAT_STATES = { both: ["Texto y cifras coinciden", 3], words: ["Lo menciona el texto, sin huella en las cifras", 1], numbers: ["Las cifras encajan, el texto no lo menciona", 1], none: ["Sin indicios", 0] };
export function moatSources({ S, v, med, desc = "", bank }) {
  return SOURCES.map((s) => {
    const words = [...new Set([...String(desc).matchAll(s.words)].map((m) => m[0].toLowerCase()))].slice(0, 5), t = bank ? null : s.trace({ S, v, med });
    const said = words.length > 0, seen = !!t?.[0]; return { id: s.id, name: s.name, what: s.what, ask: s.ask, words, trace: t ? { ok: t[0], text: t[1] } : null, state: said && seen ? "both" : seen ? "numbers" : said ? "words" : "none" };
  });
}
// moat numérico: las mismas pruebas para todas. Cada una vale lo que diga su propia historia o su industria
export function moatNumbers({ S, v, med, bank }) {
  if (bank) { const r = v("roe"), m = med("roe"); return ok(r) && ok(m) ? [{ name: "Rinde más que sus rivales", x: r, m, pass: r > m, text: "Retorno sobre el patrimonio: " + against(r, m) }] : []; }
  const out = [], duel = (id, name, label, d) => { const x = v(id), m = med(id); if (ok(x) && ok(m)) out.push({ name, x, m, pass: x > m + d, text: `${label}: ${against(x, m)}` }); };
  duel("roic", "Su capital rinde más", "Retorno sobre el capital", 0); duel("gm", "Cobra mejor", "Margen bruto", 0); duel("om", "Opera mejor", "Margen operativo", 0); duel("fcf_m", "Le queda más caja", "Caja libre sobre ventas", 0);
  const gm = shareOf(S, "gp").slice(-8).map((x) => x.x); if (gm.length >= 5) { const w = sd(gm); out.push({ name: "Su margen aguanta", x: null, m: null, pass: w <= 3, text: `En ${gm.length} ejercicios, su margen bruto se desvió ${nf(w, 1)} puntos de su promedio. Tres o menos cuenta como estable.` }); }
  const oi = S.cols.slice(-8).filter((c) => ok(c.oi ?? c.ni)); if (oi.length >= 5) { const y = oi.filter((c) => (c.oi ?? c.ni) > 0).length; out.push({ name: "Gana en años malos", x: null, m: null, pass: y === oi.length, text: `Ganó dinero en ${y} de ${oi.length} ejercicios.` }); }
  return out;
}

// ---------- analistas: resumen de lo que hay, con sus límites
export function analysts({ D, i, v, st }) {
  const a = st?.[6] ?? null, mark = a?.[0] ?? v("reco"), px = v("price"), usd = D.cur[i] === "USD", low = v("pt_low"), avg = v("pt_avg"), high = v("pt_high"), local = a?.[11];
  // el objetivo llega en dólares: solo se compara con el precio si ambos están en la misma moneda
  const rate = !usd && local > 0 && avg > 0 && a?.[8] > 0 ? local / a[8] : usd ? 1 : null, target = [low, avg, high].every((x) => x > 0) && rate && px > 0 ? { low: low * rate, avg: avg * rate, high: high * rate, px, up: 100 * ((avg * rate) / px - 1), spread: (100 * (high - low)) / avg } : null;
  const votes = a && a.slice(1, 6).some((x) => x > 0) ? [["Compra clara", a[1] || 0], ["Compra", a[2] || 0], ["Mantener", a[3] || 0], ["Venta", a[4] || 0], ["Venta clara", a[5] || 0]] : null;
  const e = st?.[5] ?? null, done = e?.filter((r) => ok(r[1]) || ok(r[3])) ?? [], next = e?.filter((r) => !ok(r[1]) && !ok(r[3])) ?? [];
  const label = !ok(mark) ? null : mark <= 1.5 ? "Compra clara" : mark <= 2.5 ? "Compra" : mark <= 3.5 ? "Mantener" : mark <= 4.5 ? "Venta" : "Venta clara"; // escala de la fuente: 1 compra clara, 5 venta clara
  const beat = done.filter((r) => ok(r[1]) && ok(r[2]));
  return { mark: ok(mark) ? mark : null, label, votes, total: votes ? votes.reduce((s, x) => s + x[1], 0) : null, target, targetUsd: !target && avg > 0 ? { low, avg, high } : null, done, next, beats: beat.length ? { hit: beat.filter((r) => r[1] >= r[2]).length, of: beat.length } : null,
    revFwd: v("rev_fwd"), revG: v("rev_fwd_g"), epsFwd: v("eps_fwd"), epsG: v("eps_fwd_g"), up30: v("rev_up30"), down30: v("rev_down30"), r30: v("eps_rev30"), r90: v("eps_rev90"), when: v("next_earn") };
}
// preguntas que esta empresa debe responder: salen de sus propias debilidades
export function watchList({ pros, cons, better, moat, an }) {
  const out = []; if (an.when * 1000 > Date.now()) out.push(["Próximos resultados", new Date(an.when * 1000).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" }) + ". Fecha estimada por la fuente."]);
  const ask = { growth: "¿Vuelve a crecer sin comprar otras empresas?", slow: "¿El freno es del mercado entero o solo suyo?", gm: "¿Puede subir precios sin perder clientes?", stable: "¿Qué detiene la caída del margen?", roic: "¿Qué proyecto nuevo rinde más que el promedio?", cash: "¿Cuándo la caja alcanza a la utilidad?", debt: "¿Cuánta deuda vence en los próximos dos años y a qué tasa se renueva?", runway: "¿De dónde saldrá el próximo dinero y cuántas acciones nuevas costará?", gw: "¿Las compras pasadas ganan lo que se pagó por ellas?", shares: "¿Para qué usa las acciones que emite?", short: "¿Qué ven los que apuestan en contra?", rev: "¿Qué cambió para que recorten?", payout: "¿Hasta cuándo puede repartir más de lo que genera?", peak: "¿Este margen es el nuevo normal o el punto alto de un ciclo?", brake: "¿El freno ya está en el precio?", price: "¿Qué tendría que crecer para justificar ese precio?", altman: "¿Qué partida aprieta su solvencia?", roe: "¿Rinde menos por prudencia o por malos créditos?" };
  for (const c of cons.slice(0, 3)) if (ask[c.id]) out.push([c.title, ask[c.id]]); const top = moat.filter((m) => m.state !== "none").sort((a, b) => MOAT_STATES[b.state][1] - MOAT_STATES[a.state][1])[0]; if (top) out.push([top.name, top.ask]); if (better[0]) out.push([better[0].title, `La brecha vale unos ${fmtUsd(better[0].usd)} al año en ${better[0].unit}. ¿Tiene un plan para cerrarla?`]);
  return out;
}
