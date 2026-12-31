// Terminal cuantitativa: interpreta una orden y devuelve un bloque de datos. No toca la pantalla,
// así que cada comando se puede probar en Node con datos pequeños.
import { fold } from "../search/text.js";
import { parseIdea, conditionLabel, findCompany } from "../search/parse.js";
import { runIdea } from "../search/run.js";
import { historyMask, evaluate, inHistory } from "../search/history.js";
import { monthlySeries, correlation } from "../correlations.js";
import { fmtUsd, fmtX, fmtMetric } from "../format.js";
import { meaningless } from "../ratios.js";
import { countryEs } from "../countries.js";
import { valueBook, positionSize, goalRate, futureValue, kelly, storms, effectiveN, checkAlert } from "../investor/risk.js";
import { ALERTS } from "../investor/store.js";

const ok = Number.isFinite;
const es = (x, d = 0) => (ok(x) ? x.toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" }) : "—");
const pct = (x, d = 1) => (ok(x) ? (x > 0 ? "+" : x < 0 ? "−" : "") + es(Math.abs(100 * x), d) + " %" : "—");
const share = (x, d = 0) => (ok(x) ? es(100 * x, d) + " %" : "—");
const price = (x, cur) => (ok(x) ? es(x, x >= 1000 ? 0 : x < 1 ? 4 : 2) + " " + cur : "—");
const tone = (x) => (x > 0 ? "good" : x < 0 ? "bad" : "");
export const MAX_COMMAND = 240;

export const COMMANDS = [
  { id: "empresa", use: "NVDA", what: "Resumen de una empresa. También sirve el nombre", alias: ["ver", "q"] },
  { id: "comparar", use: "comparar NVDA AMD AVGO", what: "Hasta seis empresas lado a lado", alias: ["vs", "cmp"] },
  { id: "top", use: "top 15 salud en Japón", what: "Primeras del ranking, con o sin condiciones", alias: ["ranking"] },
  { id: "filtra", use: "filtra roic > 20 y p/e < 15", what: "Aplica condiciones a todo el universo", alias: ["filtrar", "screen"] },
  { id: "historia", use: "historia roic > 20 y p/e < 15", what: "Qué pasó con acciones de EE. UU. que cumplían lo mismo", alias: ["backtest", "hist"] },
  { id: "distribucion", use: "distribucion roic NVDA", what: "Reparto de una métrica y dónde cae una empresa", alias: ["dist"] },
  { id: "correlacion", use: "correlacion AAPL MSFT KO", what: "Cómo se movieron juntas, mes a mes (EE. UU.)", alias: ["corr"] },
  { id: "posicion", use: "posicion AAPL 10 a 180", what: "Guarda una compra: cantidad y precio", alias: ["compra", "compre"] },
  { id: "riesgo", use: "riesgo", what: "Radiografía de tus posiciones", alias: ["cartera", "mias"] },
  { id: "tormenta", use: "tormenta 40", what: "Cuánto perderías si el mercado cae ese porcentaje", alias: ["estres", "stress"] },
  { id: "tamano", use: "tamano capital 10000 riesgo 1 entrada 50 salida 42", what: "Cuántas acciones comprar según lo que aceptas perder", alias: ["size"] },
  { id: "meta", use: "meta 10000 a 100000 en 10 con 200", what: "Rendimiento anual necesario para llegar", alias: ["objetivo"] },
  { id: "kelly", use: "kelly 40 gana 150 pierde 60", what: "Fracción de Kelly de una apuesta", alias: [] },
  { id: "alerta", use: "alerta AAPL < 150", what: "Aviso de precio al abrir la página", alias: ["avisa"] },
  { id: "alertas", use: "alertas", what: "Tus avisos y cuáles se cumplen", alias: ["vigia"] },
  { id: "abrir", use: "abrir NVDA", what: "Abre la ficha completa", alias: ["ficha"] },
  { id: "ir", use: "ir cartera", what: "Cambia de sección", alias: ["seccion"] },
  { id: "limpiar", use: "limpiar", what: "Vacía la pantalla de la terminal", alias: ["cls", "clear"] },
  { id: "ayuda", use: "ayuda", what: "Esta lista", alias: ["help", "?", "comandos"] },
];
// nombres con los que también se conocen las secciones
const SECTIONS = { portafolio: "portfolio", cartera: "portfolio", probabilidades: "ml", metodologia: "method", metricas: "metrics", modelo: "metrics", historial: "backtest", "track record": "track", registro: "track", galaxia: "galaxy", ideas: "ideas", panel: "home" };
const byWord = new Map(COMMANDS.flatMap((c) => [c.id, ...c.alias].map((w) => [w, c.id])));
const fail = (text, hint) => ({ kind: "error", text, hint });

// Un símbolo exacto gana; entre bolsas, la de mayor capitalización. Los nombres necesitan cuatro letras.
export function company(D, word) {
  const w = String(word ?? "").trim(); if (!w) return -1;
  const up = w.toUpperCase(); let best = -1, cap = -1;
  for (let i = 0; i < D.n; i++) if (D.sym[i] === up || D.ticker[i] === up) { const m = D.sym[i] === up ? Infinity : D.cols.mcap[i] || 0; if (m > cap) { best = i; cap = m; } }
  return best >= 0 ? best : findCompany(D, w) ?? -1;
}
// Separa empresas y deja como resto lo que no se reconoce
function companies(D, words, max) {
  const list = [], unknown = [];
  for (const w of words.join(" ").replace(/,/g, " ").split(/\s+/).filter((x) => x && !/^(y|con|vs|contra|a|de|entre)$/i.test(x))) { const i = company(D, w); if (i < 0) unknown.push(w); else if (!list.includes(i) && list.length < max) list.push(i); }
  return { list, unknown };
}
export function metricOf(meta, text) {
  const t = fold(text).trim(); if (!t) return null;
  const hit = meta.catalog.find((m) => m.id === t || fold(m.label) === t); if (hit) return hit;
  const id = parseIdea(t + " mayor a 0").criteria.find((c) => c.kind === "metric")?.id; if (id) return meta.catalog.find((m) => m.id === id) ?? null;
  return t.length >= 3 ? meta.catalog.find((m) => fold(m.label).startsWith(t)) ?? null : null;
}
const numbers = (s) => [...String(s).matchAll(/-?\d+(?:[.,]\d+)*/g)].map((m) => { let x = m[0]; const c = x.lastIndexOf(","), d = x.lastIndexOf("."); if (c >= 0 && d >= 0) x = c > d ? x.replace(/\./g, "").replace(",", ".") : x.replace(/,/g, ""); else if (c >= 0) x = x.replace(",", "."); else if (/^-?\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, ""); return Number(x); }).filter(ok);
const after = (s, word) => { const m = fold(s).match(new RegExp("(?:^|\\s)" + word + "\\s+([\\d.,]+)")); return m ? numbers(m[1])[0] : NaN; };

const BASE_COLS = [{ l: "Empresa" }, { l: "Puesto", n: 1 }, { l: "Score", n: 1 }, { l: "Base", n: 1 }, { l: "Bajista", n: 1 }, { l: "Tamaño", n: 1 }];
const baseRow = ({ D, R, rankPos }, i) => [D.ticker[i], rankPos[i] >= 0 ? rankPos[i] + 1 : null, ok(R.score[i]) ? 100 * R.score[i] : null, R.base[i], R.bear[i], D.cols.mcap[i]];
const BASE_FMT = [null, (x) => (x == null ? "fuera" : es(x)), (x) => es(x), fmtX, fmtX, fmtUsd];
function listBlock(ctx, title, ids, total, extra = [], note) {
  const { D, meta } = ctx, more = extra.map((id) => meta.catalog.find((m) => m.id === id)).filter(Boolean);
  return { kind: "table", title, count: total, cols: [...BASE_COLS, ...more.map((m) => ({ l: m.label, n: 1 }))],
    rows: ids.map((i) => { const v = [...baseRow(ctx, i), ...more.map((m) => D.cols[m.id]?.[i])]; return { i, sub: D.name[i], raw: v, cells: v.map((x, k) => (BASE_FMT[k] ? BASE_FMT[k](x) : k === 0 ? x : fmtMetric(x, more[k - 6].id, more[k - 6].unit))) }; }), note };
}
async function conditions(ctx, text) {
  const { D, meta } = ctx, idea = parseIdea(text, D, meta);
  if (!idea.criteria.length) return { idea, error: fail("No reconocí ninguna condición en «" + text + "».", "Prueba «filtra roic > 20 y p/e < 15» o «top 10 software en Canadá».") };
  let themes = null; const flat = idea.criteria.flatMap((c) => (c.kind === "any" ? c.parts : [c]));
  if (flat.some((c) => c.kind === "text")) return { idea, error: fail("Esa frase necesita leer las descripciones de las empresas.", "Escríbela en «Buscar ideas»: allí se busca en los textos.") };
  if (flat.some((c) => c.kind === "theme")) themes = await ctx.load.themes();
  await ctx.load.metrics(flat.filter((c) => c.kind === "metric").map((c) => c.id));
  return { idea, themes, ids: [...new Set(flat.filter((c) => c.kind === "metric").map((c) => c.id))], label: idea.criteria.map((c) => (c.neg ? "no " : "") + (c.kind === "metric" ? conditionLabel(c) : c.label ?? c.kind)).join(" · ") };
}

const RUN = {
  ayuda: () => ({ kind: "help", title: "Qué puedes escribir", rows: COMMANDS }),
  async empresa(ctx, words) {
    const { D, meta, R, rankPos } = ctx, i = company(D, words.join(" "));
    if (i < 0) return fail("No encuentro «" + words.join(" ") + "».", "Escribe el símbolo, por ejemplo NVDA, o «ayuda» para ver los comandos.");
    await ctx.load.metrics(["price", "perf_1m", "perf_1y", "next_earn", "pe", "roic", "rev_g", "fcf_yield"]);
    const c = D.cols, days = Math.ceil((c.next_earn[i] * 1000 - ctx.now) / 864e5);
    return { kind: "card", title: D.ticker[i], sub: D.name[i], i, items: [
      ["Precio", price(c.price[i], D.cur[i])], ["Un mes", pct(c.perf_1m[i] / 100), tone(c.perf_1m[i])], ["Un año", pct(c.perf_1y[i] / 100), tone(c.perf_1y[i])], ["Tamaño", fmtUsd(c.mcap[i])],
      ["Score", ok(R.score[i]) ? es(100 * R.score[i]) : "—"], ["Puesto", rankPos[i] >= 0 ? "#" + es(rankPos[i] + 1) : "fuera de tus filtros"], ["Caso base", fmtX(R.base[i])], ["Caso bajista", fmtX(R.bear[i])],
      ["Ventas, un año", fmtMetric(c.rev_g[i], "rev_g", "pct")], ["ROIC", fmtMetric(c.roic[i], "roic", "pct")], ["P/E", meaningless("pe", c.pe[i]) ? "sin beneficio" : fmtMetric(c.pe[i], "pe", "x")], ["Resultados", days >= 0 && days < 400 ? (days ? "en " + days + " días" : "hoy") : "sin fecha"],
    ], note: `${countryEs(meta.countries[D.country[i]])} · ${meta.industryEs[D.industry[i]] ?? "sin industria"}. Los casos son proyecciones del modelo a ${R.model?.horizon ?? 5} años, sin calibrar.` };
  },
  async comparar(ctx, words) {
    const { D, meta } = ctx, { list, unknown } = companies(D, words, 6);
    if (list.length < 2) return fail(unknown.length ? "No encuentro: " + unknown.join(", ") + "." : "Escribe al menos dos símbolos.", "comparar NVDA AMD AVGO");
    const ids = ["mcap", "rev_g", "gm", "om", "roic", "fcf_yield", "pe", "ps", "de", "perf_1y"], m = ids.map((id) => meta.catalog.find((x) => x.id === id)).filter(Boolean); await ctx.load.metrics(ids);
    const { R, rankPos } = ctx, line = (l, f, raw) => ({ raw: [l, ...list.map(raw)], cells: [l, ...list.map(f)] });
    return { kind: "table", title: "Comparación", cols: [{ l: "" }, ...list.map((i) => ({ l: D.ticker[i], n: 1, i }))], rows: [
      line("Score", (i) => (ok(R.score[i]) ? es(100 * R.score[i]) : "—"), (i) => 100 * R.score[i]), line("Puesto", (i) => (rankPos[i] >= 0 ? "#" + es(rankPos[i] + 1) : "fuera"), (i) => rankPos[i] + 1 || null), line("Caso base", (i) => fmtX(R.base[i]), (i) => R.base[i]), line("Caso bajista", (i) => fmtX(R.bear[i]), (i) => R.bear[i]),
      ...m.map((x) => line(x.label, (i) => (meaningless(x.id, D.cols[x.id]?.[i]) ? "n. s." : fmtMetric(D.cols[x.id]?.[i], x.id, x.unit)), (i) => D.cols[x.id]?.[i]))], note: (unknown.length ? "Sin reconocer: " + unknown.join(", ") + ". " : "") + "n. s.: el ratio no significa nada con beneficio o patrimonio negativo." };
  },
  async top(ctx, words) {
    const text = words.join(" "), m = text.match(/^\s*(\d{1,3})\b/), n = Math.min(50, Math.max(1, m ? +m[1] : 10)), rest = m ? text.slice(m[0].length).trim() : text;
    if (!rest) return listBlock(ctx, `Primeras ${n} del ranking`, ctx.ranked.slice(0, n), ctx.ranked.length, [], "Orden del modelo activo con tus filtros. No es una recomendación.");
    const q = await conditions(ctx, rest); if (q.error) return q.error;
    const base = new Uint8Array(ctx.D.n); for (const i of ctx.ranked) base[i] = 1;
    const hit = new Set(runIdea(ctx.D, ctx.meta, q.idea, base, q.themes).hits), list = ctx.ranked.filter((i) => hit.has(i));
    return list.length ? listBlock(ctx, `Primeras ${Math.min(n, list.length)} · ${q.label}`, list.slice(0, n), list.length, q.ids.filter((x) => x !== "mcap").slice(0, 3), "Orden del modelo activo con tus filtros.") : fail("Ninguna empresa de tu ranking cumple: " + q.label + ".");
  },
  async filtra(ctx, words) {
    const { D } = ctx, q = await conditions(ctx, words.join(" ")); if (q.error) return q.error;
    const base = new Uint8Array(D.n); for (let i = 0; i < D.n; i++) base[i] = D.common[i] && D.cols.mcap[i] >= 5e7 && D.cols.liq_usd[i] >= 2e4 ? 1 : 0;
    const { hits, relax } = runIdea(D, ctx.meta, q.idea, base, q.themes), p = ctx.rankPos, key = (i) => (p[i] >= 0 ? p[i] : 1e9 - Math.min(9e8, (D.cols.mcap[i] || 0) / 1e6));
    hits.sort((a, b) => key(a) - key(b));
    const tip = relax[0] ? ` Sin «${relax[0].c.kind === "metric" ? conditionLabel(relax[0].c) : relax[0].c.label}» habría ${es(relax[0].gain)} más.` : "";
    return hits.length ? listBlock(ctx, q.label, hits.slice(0, 25), hits.length, q.ids.filter((x) => x !== "mcap").slice(0, 3), "Capitalización desde 50 M USD y algo de liquidez. Primero las que pasan tus filtros, por puesto." + tip) : fail("Ninguna cumple todo a la vez: " + q.label + "." + tip);
  },
  async historia(ctx, words) {
    const q = parseIdea(words.join(" "), ctx.D, ctx.meta), c = q.criteria.filter((x) => x.kind === "metric" && !x.neg && inHistory(x.id)), left = q.criteria.length - c.length;
    if (!c.length) return fail("Necesito condiciones numéricas con historial.", "historia roic > 20 y p/e < 15");
    const H = await ctx.load.history(), mask = historyMask(H, c), rows = [1, 3, 5].map((h) => ({ h, e: evaluate(H, mask, h, 2) }));
    if (!rows.some((r) => r.e.n)) return fail("Ninguna acción del archivo histórico cumplió esas condiciones.");
    return { kind: "table", title: "Qué pasó · " + c.map((x) => conditionLabel(x)).join(" · "), cols: [{ l: "Plazo" }, { l: "Casos", n: 1 }, { l: "Empresas", n: 1 }, { l: "Se duplicó", n: 1 }, { l: "Tasa base", n: 1 }, { l: "Perdió", n: 1 }, { l: "Tasa base", n: 1 }, { l: "Años a favor", n: 1 }],
      rows: rows.map(({ h, e }) => ({ raw: [h, e.n, e.issuers, e.hit, e.base, e.loss, e.baseLoss, e.wins], cells: [h + (h === 1 ? " año" : " años"), es(e.n), es(e.issuers), share(e.hit), share(e.base), share(e.loss), share(e.baseLoss), e.measured ? e.wins + " de " + e.measured : "—"], tones: [null, null, null, e.hit > e.base ? "good" : "bad", null, e.loss < e.baseLoss ? "good" : "bad"] })),
      note: "Acciones de EE. UU. con datos de la SEC. La tasa base son todas las elegibles de los mismos años. El archivo favorece a las que sobrevivieron." + (left ? ` No apliqué ${left} ${left === 1 ? "condición" : "condiciones"} sin historial.` : "") };
  },
  async distribucion(ctx, words) {
    const { D, meta } = ctx; let cut = words.length, i = -1, m = null;
    for (; cut > 0 && !m; cut--) { m = metricOf(meta, words.slice(0, cut).join(" ")); if (m) break; }
    if (!m) return fail("No reconozco esa métrica.", "distribucion roic NVDA");
    if (cut < words.length) { i = company(D, words.slice(cut).join(" ")); if (i < 0) return fail("No encuentro «" + words.slice(cut).join(" ") + "»."); }
    await ctx.load.metrics([m.id]);
    const h = histogram(D.cols[m.id], ctx.ranked, m.id); if (!h) return fail("Hay muy pocos datos de " + m.label + ".");
    const x = i >= 0 ? D.cols[m.id][i] : NaN, f = (v) => fmtMetric(v, m.id, m.unit);
    return { kind: "hist", title: m.label, sub: `${es(h.n)} empresas de tu ranking`, h, fmt: f, mark: ok(x) ? { x, label: D.ticker[i] + " " + f(x), p: h.rank(x) } : null, i: i >= 0 ? i : undefined,
      items: [["Percentil 10", f(h.q(0.1))], ["Mediana", f(h.q(0.5))], ["Percentil 90", f(h.q(0.9))], ...(ok(x) ? [[D.ticker[i], f(x)], ["Supera al", share(h.rank(x)) + " del grupo"]] : i >= 0 ? [[D.ticker[i], "sin dato"]] : [])], note: m.desc };
  },
  async correlacion(ctx, words) {
    const { D } = ctx, { list, unknown } = companies(D, words, 8);
    if (list.length < 2) return fail(unknown.length ? "No encuentro: " + unknown.join(", ") + "." : "Escribe al menos dos símbolos.", "correlacion AAPL MSFT KO");
    const ret = await ctx.load.returns(), s = list.map((i) => monthlySeries(ret, D.sym[i], D.isin?.[i], 60)), have = list.filter((_, k) => s[k]), series = s.filter(Boolean), none = list.filter((_, k) => !s[k]).map((i) => D.ticker[i]);
    if (have.length < 2) return fail("Solo tengo series mensuales de EE. UU. Faltan: " + none.join(", ") + ".");
    const c = have.map((_, a) => have.map((_, b) => { if (a === b) return 1; const r = correlation(series[a], series[b]); return typeof r === "number" ? r : r?.r ?? r?.value ?? NaN; }));
    return { kind: "matrix", title: "Correlación mensual", names: have.map((i) => D.ticker[i]), ids: have, m: c, note: "Hasta 60 meses en USD. Cerca de 1 se mueven juntas y diversifican poco." + (none.length ? " Sin serie: " + none.join(", ") + "." : "") };
  },
  async posicion(ctx, words) {
    const { D } = ctx, i = company(D, words[0]), n = numbers(words.slice(1).join(" "));
    if (i < 0) return fail("No encuentro «" + (words[0] ?? "") + "».", "posicion AAPL 10 a 180");
    if (!(n[0] > 0)) return fail("Falta la cantidad.", "posicion AAPL 10 a 180");
    ctx.act.addPosition({ sym: D.sym[i], qty: n[0], cost: n[1] > 0 ? n[1] : null });
    return { kind: "ok", text: `Guardado: ${es(n[0], n[0] % 1 ? 2 : 0)} ${D.ticker[i]}${n[1] > 0 ? " a " + price(n[1], D.cur[i]) : ""}. Se queda en este navegador.`, go: ["riesgo", "portfolio"] };
  },
  async riesgo(ctx) {
    const { D, R, meta, investor } = ctx; if (!investor.positions.length) return fail("Aún no has guardado posiciones.", "posicion AAPL 10 a 180");
    await ctx.load.metrics(["price", "shares", "beta"]);
    const b = valueBook(D, investor.positions, investor.cash), st = storms(D, R, meta, b.rows, b.cashW);
    return { kind: "table", title: "Tus posiciones", count: b.rows.length, cols: [{ l: "Empresa" }, { l: "Valor", n: 1 }, { l: "Peso", n: 1 }, { l: "Resultado", n: 1 }, { l: "Score", n: 1 }],
      rows: b.rows.map((r) => ({ i: r.i >= 0 ? r.i : undefined, sub: r.i >= 0 ? D.name[r.i] : "ya no está en los datos", raw: [r.sym, r.usd, r.w, r.ret, 100 * R.score[r.i]], cells: [r.i >= 0 ? D.ticker[r.i] : r.sym, fmtUsd(r.usd), share(r.w, 1), pct(r.ret), ok(R.score[r.i]) ? es(100 * R.score[r.i]) : "—"], tones: [null, null, null, tone(r.ret)] })),
      note: `Total ${fmtUsd(b.total)}${ok(b.gainPct) ? ", resultado " + pct(b.gainPct) : ""}. Equivale a ${es(effectiveN(b.rows), 1)} posiciones iguales.${st[0] ? ` Peor tormenta: ${st[0].name}, ${pct(st[0].loss, 0)}.` : ""} Tipo de cambio deducido de los datos.` };
  },
  async tormenta(ctx, words) {
    const { D, R, meta, investor } = ctx, d = Math.abs(numbers(words.join(" "))[0] ?? 35) / 100;
    if (!investor.positions.length) return fail("Aún no has guardado posiciones.", "posicion AAPL 10 a 180"); if (!(d > 0 && d <= 0.95)) return fail("Escribe una caída entre 1 y 95.", "tormenta 40");
    await ctx.load.metrics(["price", "shares", "beta"]);
    const b = valueBook(D, investor.positions, investor.cash);
    return { kind: "table", title: "Tormentas", cols: [{ l: "Supuesto" }, { l: "Impacto", n: 1 }, { l: "En dinero", n: 1 }], rows: storms(D, R, meta, b.rows, b.cashW, d).map((s) => ({ sub: s.note, raw: [s.name, s.loss, s.loss * b.total], cells: [s.name, pct(s.loss, 0), fmtUsd(s.loss * b.total)], tones: [null, tone(s.loss), tone(s.loss)] })), note: "Son supuestos, no pronósticos. El efectivo no se mueve." };
  },
  tamano(ctx, words) {
    const t = words.join(" "), capital = after(t, "capital") || ctx.settings?.capital, r = after(t, "riesgo"), entry = after(t, "entrada"), stop = after(t, "salida"), x = positionSize({ capital, risk: (r || 1) / 100, entry, stop });
    if (!x) return fail("Necesito un precio de entrada mayor que el de salida.", "tamano capital 10000 riesgo 1 entrada 50 salida 42");
    return { kind: "card", title: "Tamaño de la posición", items: [["Acciones", es(x.qty, x.qty < 100 ? 2 : 0)], ["Inversión", fmtUsd(x.amount)], ["Parte del capital", share(x.weight, 1)], ["Pérdida si sales", fmtUsd(x.lose)]], note: (x.capped ? "El tope es tu capital: no alcanza para arriesgar ese porcentaje sin endeudarse. " : "") + "Supone que logras vender justo en el precio de salida. En una caída brusca puedes salir más abajo." };
  },
  meta(ctx, words) {
    const t = words.join(" "), n = numbers(t.replace(/\bcon\s+[\d.,]+/i, "").replace(/\ben\s+[\d.,]+/i, "")), g = { start: n[0], target: n[1], years: after(t, "en"), monthly: after(t, "con") || 0 };
    if (!(g.target > 0) || !(g.years > 0)) return fail("Escribe de cuánto a cuánto y en cuántos años.", "meta 10000 a 100000 en 10 con 200");
    const r = goalRate(g); if (r === Infinity || r == null) return fail("Haría falta más de un 1.000 % anual.");
    return { kind: "card", title: `De ${fmtUsd(g.start)} a ${fmtUsd(g.target)}`, items: [["Rendimiento necesario", pct(r) + " anual", r > 0.2 ? "bad" : ""], ["Plazo", es(g.years) + " años"], ["Aportas en total", fmtUsd(g.start + g.monthly * 12 * g.years)], ["Con 7 % anual tendrías", fmtUsd(futureValue(0.07, g))]], note: "Es aritmética, no una promesa. No descuenta inflación, impuestos ni comisiones." };
  },
  kelly(ctx, words) {
    const n = numbers(words.join(" ")), k = kelly(n[0] / 100, n[1] / 100, n[2] / 100);
    if (k == null) return fail("Escribe probabilidad, ganancia y pérdida en porcentaje.", "kelly 40 gana 150 pierde 60");
    return { kind: "card", title: "Fracción de Kelly", items: [["Kelly", share(k, 1)], ["Medio Kelly", share(k / 2, 1)], ["Valor esperado", pct((n[0] / 100) * (n[1] / 100) - (1 - n[0] / 100) * (n[2] / 100)), tone((n[0] / 100) * (n[1] / 100) - (1 - n[0] / 100) * (n[2] / 100))]], note: k > 1 ? "Por encima de 100 % implicaría endeudarse. Con probabilidades inciertas, Kelly exagera." : "Vale lo que valgan tus probabilidades. Si las exageras, Kelly también." };
  },
  async alerta(ctx, words) {
    const { D } = ctx, i = company(D, words[0]), t = words.slice(1).join(" "), n = numbers(t)[0];
    if (i < 0) return fail("No encuentro «" + (words[0] ?? "") + "».", "alerta AAPL < 150"); if (!(n > 0)) return fail("Falta el valor.", "alerta AAPL < 150");
    const kind = /score/i.test(t) ? "score" : /d[ií]as?/i.test(t) ? "earn" : /%|mueve/i.test(t) ? "move" : /<|baj|menor/i.test(t) ? "below" : /[>]|sub|mayor/i.test(t) ? "above" : "below";
    ctx.act.addAlert(D.sym[i], kind, n); return { kind: "ok", text: `Aviso guardado. ${D.ticker[i]}: ${ALERTS[kind].label.toLowerCase()} ${es(n, n % 1 ? 2 : 0)}${kind === "below" || kind === "above" ? " " + D.cur[i] : kind === "earn" ? " días" : kind === "move" ? " %" : ""}. Se revisa al abrir la página, con el último corte de datos.`, go: ["alertas", "home"] };
  },
  async alertas(ctx) {
    const { D, R, investor } = ctx; if (!investor.alerts.length) return fail("No tienes avisos.", "alerta AAPL < 150");
    await ctx.load.metrics(["price", "perf_1m", "next_earn"]); const at = new Map(D.sym.map((s, i) => [s, i]));
    return { kind: "table", title: "Tus avisos", cols: [{ l: "Empresa" }, { l: "Aviso" }, { l: "Ahora", n: 1 }, { l: "Estado", n: 1 }], rows: investor.alerts.map((a) => { const i = at.get(a.sym) ?? -1, c = checkAlert(D, R, i, a, ctx.now); return { i: i >= 0 ? i : undefined, sub: D.name[i], raw: [a.sym, a.kind, c.now, c.hit], cells: [D.ticker[i] ?? a.sym, ALERTS[a.kind].label + " " + es(a.value, a.value % 1 ? 2 : 0), ok(c.now) ? es(c.now, 2) : "—", c.hit ? "Se cumple" : "En espera"], tones: [null, null, null, c.hit ? "good" : ""] }; }), note: "Con el corte de datos cargado, no en tiempo real." };
  },
  abrir(ctx, words) { const i = company(ctx.D, words.join(" ")); if (i < 0) return fail("No encuentro «" + words.join(" ") + "»."); ctx.act.open(i); return { kind: "ok", text: "Ficha de " + ctx.D.name[i] + "." }; },
  ir(ctx, words) { const t = fold(words.join(" ")).trim(), plain = (l) => fold(l).replace(/[¿?]/g, ""), was = SECTIONS[t], hit = t && ctx.tabs.find(([k, l]) => k === t || k === was || plain(l).startsWith(t) || plain(l).includes(" " + t)); if (!hit) return fail("No conozco esa sección.", "ir cartera"); ctx.act.goTab(hit[0]); return { kind: "ok", text: hit[1] + "." }; },
  limpiar: () => ({ kind: "clear" }),
};

export async function execute(input, ctx) {
  const text = String(input ?? "").trim().slice(0, MAX_COMMAND); if (!text) return null;
  const words = text.split(/\s+/), id = byWord.get(fold(words[0]).replace(/[^a-z?]/g, ""));
  try {
    // una palabra que además es un símbolo («META», «TOP») se resuelve como empresa cuando va sola y en mayúsculas
    if (id && !(words.length === 1 && words[0] === words[0].toUpperCase() && /[A-Z]/.test(words[0]) && company(ctx.D, words[0]) >= 0)) return await RUN[id](ctx, words.slice(1));
    if (words.length > 1 && company(ctx.D, text) < 0 && parseIdea(text, ctx.D, ctx.meta).criteria.length) return await RUN.filtra(ctx, words);
    return await RUN.empresa(ctx, words);
  } catch (e) { return fail("No pude completar la orden. " + (/HTTP|fetch|versión/i.test(String(e?.message)) ? "Faltó descargar un archivo de datos: inténtalo otra vez." : "Revisa la sintaxis con «ayuda».")); }
}

// Histograma recortado en los percentiles 1 y 99 para que un dato extremo no aplaste al resto.
export function histogram(col, ids, metric, bins = 48) {
  const a = []; for (const i of ids) { const x = col?.[i]; if (ok(x) && !meaningless(metric, x)) a.push(x); }
  if (a.length < 20) return null;
  a.sort((x, y) => x - y);
  const q = (p) => a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))], lo = q(0.01), hi = q(0.99); if (!(hi > lo)) return null;
  const log = lo > 0 && hi / lo > 60, t = log ? Math.log : (x) => x, u = log ? Math.exp : (x) => x, A = t(lo), B = t(hi), n = new Array(bins).fill(0);
  for (const x of a) if (x >= lo && x <= hi) n[Math.min(bins - 1, Math.floor(((t(x) - A) / (B - A)) * bins))]++;
  const rank = (x) => { let l = 0, r = a.length; while (l < r) { const m = (l + r) >> 1; if (a[m] < x) l = m + 1; else r = m; } return l / a.length; };
  return { n: a.length, bins: n, max: Math.max(...n), lo, hi, log, q, rank, pos: (x) => Math.min(1, Math.max(0, (t(Math.max(x, log ? 1e-12 : -Infinity)) - A) / (B - A))), at: (p) => u(A + p * (B - A)) };
}
// CSV con separador de coma y comillas; un texto que empieza como fórmula se neutraliza para Excel.
export function toCsv(block) {
  const cell = (x) => { if (x == null || (typeof x === "number" && !ok(x))) return ""; if (typeof x === "number") return String(x); const s = String(x), safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe; };
  return [block.cols.map((c) => c.l), ...block.rows.map((r) => r.raw)].map((r) => r.map(cell).join(",")).join("\r\n");
}
export function suggest(text, D, limit = 7) {
  const t = String(text ?? ""), last = t.split(/\s+/).pop(), first = !/\s/.test(t), f = fold(last), out = [];
  if (first && f) for (const c of COMMANDS) if (c.id.startsWith(f) && c.id !== "empresa") out.push({ kind: "cmd", text: c.id + " ", label: c.id, sub: c.what });
  if (last.length >= 1 && /^[\p{L}\d.:&-]+$/u.test(last) && !/^\d/.test(last)) {
    const up = last.toUpperCase(), hits = []; let low = -1;
    for (let i = 0; i < D.n; i++) if (D.ticker[i].startsWith(up)) { const m = (D.cols.mcap[i] || 0) * (D.ticker[i] === up ? 1e6 : 1); if (hits.length < 4 || m > low) { hits.push([m, i]); hits.sort((a, b) => b[0] - a[0]); hits.length = Math.min(4, hits.length); low = hits.at(-1)[0]; } }
    const head = t.slice(0, t.length - last.length); for (const [, i] of hits) out.push({ kind: "co", text: head + D.ticker[i] + (first ? "" : " "), label: D.ticker[i], sub: D.name[i], i });
  }
  return out.slice(0, limit);
}

