import { probe } from "../touch.js";
import React, { useEffect, useMemo, useState } from "react";
import "./quicklook.css";
import { fmtUsd, fmtX } from "../format.js";
import { ensureMetrics } from "../data.js";
import { DEFAULT_FILTERS, confidence, passesFilters } from "../engine.js";
import { referenceGroup, compareMetric } from "../benchmark.js";
import { useResearch, useFile, originNames } from "../ml/research.js";
import { region, unpackDetail } from "../ml/live.js";
import { calibrated } from "../ml/calibrate.js";
import { monthlySeries, monthLabel } from "../correlations.js";
import { loadHistory, growthOdds } from "../search/history.js";
import { similarTo, themesOf } from "../search/run.js";
import { build, neededGrowth, startingPoint } from "../scenario.js";
import { countryEs } from "../countries.js";
import { Choice } from "./MLStudy.jsx";
import { avColor } from "./Screener.jsx";

const ok = Number.isFinite;
const p1 = (x, d = 0) => (ok(x) ? x.toFixed(d).replace(".", ",").replace("-", "−") + "%" : "sin dato");
const cents = (x) => (ok(x) ? "$" + Math.abs(x).toFixed(Math.abs(x) < 10 ? 1 : 0).replace(".", ",") : "—");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- 1 · En una frase
function sentence(D, meta, i, v) {
  const m = D.cols.mcap[i], g = v("rev_g"), nm = v("nm"), nc = D.cols.net_cash[i], fin = /Banks|Insurance|Brokers|Financial Conglomerates/.test(D.industries[D.industry[i]]);
  const size = m >= 2e11 ? "gigante" : m >= 1e10 ? "grande" : m >= 2e9 ? "mediana" : m >= 3e8 ? "pequeña" : "muy pequeña";
  const parts = [`Empresa ${size} de ${meta.industryEs[D.industry[i]].toLowerCase()} (${countryEs(meta.countries[D.country[i]])}).`];
  if (ok(g)) parts.push(g >= 25 ? `Sus ventas crecen muy rápido (${p1(g)} en un año)` : g >= 8 ? `Sus ventas crecen a buen ritmo (${p1(g)})` : g >= 0 ? `Sus ventas casi no crecen (${p1(g, 1)})` : `Sus ventas caen (${p1(g)})`);
  if (ok(nm)) parts.push(nm >= 0 ? `y gana ${cents(nm)} por cada $100 que vende.` : `y pierde ${cents(nm)} por cada $100 que vende.`); else if (ok(g)) parts.push("y no reporta su utilidad.");
  if (fin) parts.push("Es una entidad financiera: su deuda es parte del negocio y necesita un análisis propio.");
  else if (ok(nc) && m > 0) parts.push(nc >= 0 ? `Tiene más caja que deuda (${fmtUsd(nc)} netos).` : `Debe ${fmtUsd(-nc)} más de lo que tiene en caja, ${-nc / m >= 1 ? `${(-nc / m).toFixed(1).replace(".", ",")} veces` : `el ${Math.round((-100 * nc) / m)}% de`} lo que vale en bolsa.`);
  return parts.join(" ");
}

// ---------- 2 · De 100 empresas como esta
const FATES = [["Perdió más de la mitad", "f0"], ["Perdió algo", "f1"], ["Ganó, sin duplicar", "f2"], ["Entre 2× y 3×", "f3"], ["Más de 3×", "f4"]];
function Hundred({ D, i, meta, h, setH }) {
  const { ml, study, error } = useResearch(meta);
  const market = region(D, i), raw = ml && unpackDetail(ml, i, h);
  if (error || !ml || !study) return <article className="ql-card"><h3>De 100 empresas como esta</h3><p>{error || "Cargando…"}</p></article>;
  if (!raw) return <article className="ql-card"><h3>De 100 empresas como esta</h3><p>El modelo no emite pronóstico para esta empresa: le faltan datos, es demasiado pequeña o su negocio necesita otro método. Los motivos están en “Probabilidades”.</p></article>;
  const [two, three, , loss, half] = calibrated(study, market, h, raw.p);
  const share = [half, loss - half, Math.max(0, 1 - loss - two), two - three, three];
  // redondeo por restos mayores: siempre suman 100 puntos
  const cells = share.map((x) => Math.floor(100 * x)), rest = share.map((x, k) => [100 * x - cells[k], k]).sort((a, b) => b[0] - a[0]);
  for (let k = 0, left = 100 - cells.reduce((a, b) => a + b, 0); k < left; k++) cells[rest[k % 5][1]]++;
  const dots = cells.flatMap((n, k) => Array(n).fill(k));
  return (
    <article className="ql-card ql-hundred">
      <div className="ql-top"><h3>De 100 empresas como esta, en {h} {h === 1 ? "año" : "años"}…</h3><Choice title="Plazo" choices={[[1, "1a"], [3, "3a"], [5, "5a"]]} value={h} set={setH} /></div>
      <div className="ql-split">
        <div className="ql-dots" role="img" aria-label={FATES.map(([l], k) => `${cells[k]} ${l.toLowerCase()}`).join(", ")}>{dots.map((k, n) => <i key={n} className={FATES[k][1]} />)}</div>
        <ul>{FATES.map(([l, c], k) => <li key={l}><i className={c} /><b>{cells[k]}</b> {l.toLowerCase()}</li>).reverse()}</ul>
      </div>
      <p className="ql-fine">Probabilidades del modelo <b>corregidas con lo que ocurrió</b> en las pruebas históricas. {market === "other" ? "Este mercado no tiene prueba propia: se extrapola de EE. UU., China e India." : `Referencia: ${originNames[market].replace(/\.$/, "")}.`} Es un grupo parecido, no un pronóstico de esta empresa.</p>
    </article>
  );
}

// ---------- 3 · Perfil frente a su industria
const AXES = [
  ["Crecimiento", "¿Vende más cada año?", ["rev_g", "rev_cagr5"], 1], ["Rentabilidad", "¿Gana bien sobre lo que invierte?", ["roic", "om"], 1], ["Ventaja", "¿Cuánto le queda de cada venta?", ["gm"], 1],
  ["Caja", "¿Convierte ventas en efectivo?", ["fcf_m"], 1], ["Solidez", "¿Aguanta una mala racha?", ["net_cash_pct", "altman"], 1], ["Precio", "¿Está barata frente a sus pares?", ["ps", "pe", "ev_ebitda"], -1],
];
function Profile({ D, i, ready, fin }) {
  const rows = useMemo(() => {
    if (!ready) return null;
    const { peers } = referenceGroup(D, i, "world");
    // en bancos y aseguradoras, caja y margen bruto no describen el negocio: se mira el patrimonio
    const axes = fin ? [AXES[0], ["Rentabilidad", "¿Gana bien sobre su patrimonio?", ["roe", "roa"], 1], ["Precio", "¿Está barata frente a sus pares?", ["pe"], -1]] : AXES;
    return axes.map(([name, q, ids, dir]) => {
      const got = ids.map((id) => { const s = compareMetric(D, id, i, peers); if (!ok(s.pct)) return null; if (dir < 0 && !(s.value > 0)) return null; return dir < 0 ? 100 - s.pct : s.pct; }).filter(ok);
      return { name, q, n: peers.length, v: got.length ? got.reduce((a, b) => a + b, 0) / got.length : null };
    });
  }, [D, i, ready, fin]);
  const word = (v) => (v >= 80 ? "Entre las mejores" : v >= 60 ? "Mejor que la mayoría" : v >= 40 ? "Promedio" : v >= 20 ? "Por debajo" : "Entre las más débiles");
  const price = (v) => (v >= 80 ? "De las más baratas" : v >= 60 ? "Más barata que la mayoría" : v >= 40 ? "Precio normal" : v >= 20 ? "Cara" : "De las más caras");
  return (
    <article className="ql-card"><h3>Frente a las de su industria</h3>
      {!rows ? <p>Cargando…</p> : <div className="ql-axes">{rows.map((r) => (
        <div key={r.name} title={r.q}><span><b>{r.name}</b><small>{r.q}</small></span>
          <div className="ql-track">{ok(r.v) && <i className={r.v >= 60 ? "good" : r.v >= 40 ? "mid" : "bad"} style={{ width: Math.max(2, r.v) + "%" }} />}<u /></div>
          <em>{!ok(r.v) ? "Sin datos" : r.name === "Precio" ? price(r.v) : word(r.v)}</em></div>))}</div>}
      <p className="ql-fine">La línea marca el punto medio de {rows ? rows[0].n.toLocaleString("es") : "…"} empresas del mundo en la misma industria.</p>
    </article>
  );
}

// ---------- 4 · De cada $100 vendidos
function Hundred$({ v, fin }) {
  const gm = v("gm"), om = v("om"), nm = v("nm"), fcf = v("fcf_m");
  const rows = [["Producir o comprar lo que vende", ok(gm) ? 100 - gm : null, "cost"], ["Operar: personal, marketing, I+D", ok(gm) && ok(om) ? gm - om : null, "cost"], ["Intereses, impuestos y otros", ok(om) && ok(nm) ? om - nm : null, "cost"], ["Le queda de utilidad", nm, "keep"]];
  const known = rows.filter((r) => ok(r[1])), max = Math.max(1, ...known.map((r) => Math.abs(r[1])));
  return (
    <article className="ql-card"><h3>De cada $100 que vende</h3>
      {fin ? <p>En bancos y aseguradoras esta cuenta no aplica igual: su “materia prima” es el dinero. Revisa ROE, morosidad y solvencia.</p> : known.length < 2 ? <p>Faltan datos de márgenes.</p> : <>
        <div className="ql-money">{rows.map(([l, x, c]) => ok(x) && <div key={l} className={c === "keep" ? (x >= 0 ? "keep" : "lose") : x < 0 ? "extra" : ""}><span>{c === "keep" && x < 0 ? "Termina perdiendo" : x < 0 ? l + " (a favor)" : l}</span><div><i style={{ width: (100 * Math.abs(x)) / max + "%" }} /></div><b>{cents(x)}</b></div>)}</div>
        {ok(fcf) && <p className={ok(nm) && nm > 3 && fcf < nm * 0.5 ? "ql-warn" : ""}>{fcf >= 0 ? <>En efectivo, después de invertir, le quedan <b>{cents(fcf)}</b>.</> : <>En efectivo, después de invertir, <b>gasta {cents(fcf)}</b> más de lo que cobra.</>} {ok(nm) && nm > 3 && fcf < nm * 0.5 ? "La utilidad no se está convirtiendo en caja: vale la pena investigar por qué." : ok(nm) && fcf > nm * 2 && fcf > 10 ? "Es mucho más que su utilidad: comprueba si se repetirá." : ""}</p>}
      </>}
    </article>
  );
}

// ---------- 5 · Constructor de escenarios
function Slider({ label, value, set, min, max, step, format, note, danger }) {
  return <label className="ql-slider"><span>{label} <b>{format(value)}</b></span><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(+e.target.value)} aria-valuetext={format(value)} />{note && <small className={danger ? "ql-warn" : ""}>{note}</small>}</label>;
}
function Builder({ D, meta, i, v }) {
  const start = useMemo(() => startingPoint(D, meta, i, v), [D, meta, i, v]);
  const [s, setS] = useState(null), [target, setTarget] = useState(2), [H, setHist] = useState(null);
  useEffect(() => { setS(start && { ...start.defaults }); }, [start]);
  useEffect(() => { let on = true; loadHistory().then((x) => on && setHist(x)).catch(() => {}); return () => { on = false; }; }, []);
  if (!start) return <article className="ql-card ql-builder" id="ql-builder"><h3>¿Qué tiene que pasar para que se multiplique?</h3><p>Hacen falta ventas y capitalización para construir un escenario.</p></article>;
  if (!s) return null;
  const r = build(start, s), need = neededGrowth(start, s, target), odds = H && growthOdds(H, start.sales, s.g, s.years), needOdds = H && ok(need) && growthOdds(H, start.sales, need, s.years);
  const change = (k) => (x) => setS({ ...s, [k]: x });
  const share = (o) => (o.share < 0.01 ? "menos de 1 de cada 100" : `${Math.round(100 * o.share)} de cada 100`);
  const tag = (x) => (x >= 1.02 ? "good" : x <= 0.98 ? "bad" : "");
  return (
    <article className="ql-card ql-builder" id="ql-builder">
      <div className="ql-top"><div><h3>¿Qué tiene que pasar para que se multiplique?</h3><p>Mueve los supuestos y mira el resultado. No es un pronóstico: es la aritmética de tu propia tesis.</p></div>
        <Choice title="Plazo del escenario" choices={[[1, "1 año"], [3, "3 años"], [5, "5 años"], [10, "10 años"]]} value={s.years} set={change("years")} /></div>
      <div className="ql-build">
        <div className="ql-sliders">
          <Slider label="Ventas crecen cada año" value={s.g} set={change("g")} min={-20} max={60} step={1} format={(x) => p1(x)} danger={odds?.share < 0.1}
            note={odds && `Creció así o más ${share(odds)} empresas de EE. UU. de su tamaño, a ${odds.h} ${odds.h === 1 ? "año" : "años"}. Hoy: ${p1(v("rev_g"))}.`} />
          <Slider label="Margen neto al final" value={s.margin} set={change("margin")} min={0.5} max={50} step={0.5} format={(x) => p1(x, 1)} note={`Hoy ${p1(v("nm"), 1)}. Lo normal en su industria: ${p1(start.industryMargin, 1)}.`} danger={s.margin > Math.max(25, 2 * start.industryMargin) && s.margin > (v("nm") ?? 0)} />
          <Slider label="Precio que pagará el mercado (P/E)" value={s.pe} set={change("pe")} min={4} max={60} step={1} format={(x) => x + "×"} note={`${ok(start.pe) ? `Hoy ${start.pe > 200 ? "más de 200" : start.pe.toFixed(1).replace(".", ",")}×` : "Hoy no tiene utilidades"}. Lo normal en su industria: ${start.industryPe}×.`} danger={s.pe > 35} />
          <Slider label="Acciones nuevas cada año" value={s.dilution} set={change("dilution")} min={-5} max={15} step={0.5} format={(x) => p1(x, 1)} note={ok(v("shares_g3")) ? `Últimos 3 años: ${p1(v("shares_g3"), 1)} anual.` : "Sin historial verificado de dilución."} danger={s.dilution > 5} />
          <button className="btn small" onClick={() => setS({ ...start.defaults })}>Volver a los supuestos iniciales</button>
        </div>
        <div className="ql-result">
          <small>Cada $1.000 se convertirían en</small>
          <strong className={r.multiple >= 1 ? "good" : "bad"}>${Math.round(1000 * r.multiple).toLocaleString("es")}</strong>
          <span>{fmtX(r.multiple)} · {p1(100 * (r.multiple ** (1 / s.years) - 1), 1)} anual</span>
          <div className="ql-chain">
            <div className={tag(r.parts.sales)}><small>Ventas</small><b>×{r.parts.sales.toFixed(2)}</b></div>
            {ok(r.parts.margin) ? <><div className={tag(r.parts.margin)}><small>Margen</small><b>×{r.parts.margin.toFixed(2)}</b></div><div className={tag(r.parts.multiple)}><small>Precio</small><b>×{r.parts.multiple.toFixed(2)}</b></div></>
              : <div className={tag(r.parts.valuation)}><small>Margen y precio</small><b>×{r.parts.valuation.toFixed(2)}</b></div>}
            <div className={tag(r.parts.shares)}><small>Acciones</small><b>×{r.parts.shares.toFixed(2)}</b></div>
          </div>
          <div className="ql-need"><span>Para llegar a <Choice title="Meta" choices={[[2, "2×"], [3, "3×"], [5, "5×"], [10, "10×"]]} value={target} set={setTarget} /></span>
            <p>{!ok(need) ? "No se puede calcular con estos supuestos." : need <= 0 ? <>le bastaría con mantener sus ventas. Si parece fácil, pregúntate <b>qué sabe el mercado que tú no</b>.</> : <>tendría que crecer <b>{p1(need)}</b> al año{needOdds && <>. Lo lograron <b className={needOdds.share < 0.1 ? "bad" : ""}>{share(needOdds)}</b> empresas de su tamaño</>}.</>}</p></div>
        </div>
      </div>
      <p className="ql-fine">Valor final = ventas × margen × P/E ÷ acciones. No incluye dividendos ni caja acumulada. Las frecuencias de crecimiento salen de empresas de EE. UU. que siguen cotizando (2011–2025), así que son algo optimistas{start.interm ? ". En bancos y aseguradoras conviene pensar en ROE y valor en libros, no en ventas" : ""}.</p>
    </article>
  );
}

// ---------- 6 · Lista de verificación
function checks(D, meta, i, v) {
  const im = meta.indNM[D.industry[i]], ipe = meta.indPE[D.industry[i]], conf = confidence(D, i).conf, nc = D.cols.net_cash[i], eb = v("ebitda"), fin = /Banks|Insurance|Brokers|Financial Conglomerates/.test(D.industries[D.industry[i]]);
  const t = (group, name, x, good, text) => ({ group, name, state: ok(x) ? (good(x) ? "yes" : "no") : "na", text });
  const list = [
    t("Negocio", "Sus ventas crecen", v("rev_g"), (x) => x > 3, `${p1(v("rev_g"), 1)} en el último año`),
    t("Negocio", "Lleva cinco años creciendo", v("rev_cagr5"), (x) => x > 5, `${p1(v("rev_cagr5"), 1)} anual`),
    t("Negocio", "Gana dinero", v("nm"), (x) => x > 0, `Margen neto ${p1(v("nm"), 1)}`),
    t("Negocio", "Gana más que su industria", v("nm"), (x) => x > im, `${p1(v("nm"), 1)} frente a ${p1(im, 1)}`),
    ...(fin ? [t("Negocio", "Buen retorno sobre patrimonio", v("roe"), (x) => x > 12, `ROE ${p1(v("roe"), 1)}`)] : [t("Negocio", "Invierte bien su capital", v("roic"), (x) => x > 10, `ROIC ${p1(v("roic"), 1)}`)]),
    ...(fin ? [] : [
      t("Dinero", "Genera efectivo", v("fcf_m"), (x) => x > 0, `${p1(v("fcf_m"), 1)} de sus ventas`),
      t("Dinero", "Su utilidad es real en caja", ok(v("fcf")) && v("ni") > 0 ? v("fcf") / v("ni") : NaN, (x) => x >= 0.7, ok(v("fcf")) && v("ni") > 0 ? `$${(v("fcf") / v("ni")).toFixed(2).replace(".", ",")} de caja por cada $1 de utilidad` : "Requiere utilidad positiva"),
      t("Dinero", "Deuda manejable", nc >= 0 ? 0 : eb > 0 ? -nc / eb : ok(nc) ? 99 : NaN, (x) => x < 3, nc >= 0 ? "Más caja que deuda" : eb > 0 ? `${(-nc / eb).toFixed(1).replace(".", ",")} años de EBITDA` : ok(nc) ? "Sin EBITDA positivo para pagarla" : "sin dato"),
      t("Dinero", "Lejos de la quiebra", v("altman"), (x) => x > 1.8, ok(v("altman")) ? `Altman Z ${v("altman").toFixed(1).replace(".", ",")}` : "sin dato"),
    ]),
    t("Accionista", "No diluye al accionista", ok(v("shares_g3")) ? v("shares_g3") : ok(v("buyback")) ? -v("buyback") : NaN, (x) => x < 2, ok(v("shares_g3")) ? `Acciones ${p1(v("shares_g3"), 1)} anual` : `Recompras netas ${p1(v("buyback"), 1)}`),
    t("Accionista", "Precio razonable", v("pe") > 0 ? v("pe") : NaN, (x) => x < Math.min(30, (ipe || 20) * 1.2), v("pe") > 0 ? `P/E ${v("pe").toFixed(1).replace(".", ",")}× · industria ${ipe ?? "—"}×` : "Sin utilidad para calcularlo"),
    t("Accionista", "Datos confiables", conf, (x) => x >= 0.75, `Integridad ${Math.round(100 * conf)} de 100`),
  ];
  return list;
}
function Checklist({ D, meta, i, v }) {
  const list = checks(D, meta, i, v), yes = list.filter((x) => x.state === "yes").length, known = list.filter((x) => x.state !== "na").length;
  return (
    <article className="ql-card ql-check"><div className="ql-top"><h3>Lista de verificación</h3><b className="ql-score">{yes}<small> de {known} pruebas</small></b></div>
      {["Negocio", "Dinero", "Accionista"].map((g) => { const a = list.filter((x) => x.group === g); return a.length > 0 && <div key={g}><h4>{g}</h4><ul>{a.map((x) => <li key={x.name} className={x.state}><i aria-hidden="true">{{ yes: "✓", no: "✕", na: "?" }[x.state]}</i><span>{x.name}<small>{x.text}</small></span></li>)}</ul></div>; })}
      <p className="ql-fine">Sirve para saber qué investigar primero. Aprobar todo no predice un buen retorno: una gran empresa puede ser una mala compra si es cara.</p>
    </article>
  );
}

// ---------- 7 · Precio
function PriceCard({ D, meta, i, v }) {
  const us = /^(NASDAQ|NYSE|AMEX):/.test(D.sym[i]), { data } = useFile(us ? "/returns-monthly.json" : null, "2");
  const [hover, setHover] = useState(null);
  const chart = useMemo(() => {
    const own = data && monthlySeries(data, D.sym[i], D.isin?.[i], 60);
    if (!own) return null;
    const first = own.findIndex(ok); if (first < 0 || own.length - first < 12 || own.slice(first).some((x) => !ok(x))) return null;
    const grow = (a) => a.reduce((r, x) => [...r, r.at(-1) * (1 + x)], [1]), a = grow(own.slice(first)), b = data.spy ? grow(data.spy.slice(first).map((x) => (x ?? 0) / 1e6)) : null;
    let peak = 0, fall = 0; for (const x of a) { peak = Math.max(peak, x); fall = Math.min(fall, x / peak - 1); }
    return { a, b, fall, from: data.end - (a.length - 1), n: a.length - 1 };
  }, [data, D, i]);
  const lo = v("lo52"), hi = v("hi52"), px = v("price"), pos = ok(lo) && ok(hi) && hi > lo ? clamp((100 * (px - lo)) / (hi - lo), 0, 100) : null;
  const usd = D.cur[i] === "USD", pt = usd && ok(v("pt_low")) && ok(v("pt_high")) && ok(v("pt_avg")) ? [v("pt_low"), v("pt_avg"), v("pt_high")] : null;
  const perf = [["1 mes", "perf_1m"], ["6 meses", "perf_6m"], ["1 año", "perf_1y"], ["3 años", "perf_3y"], ["5 años", "perf_5y"]].map(([l, k]) => [l, v(k)]).filter(([, x]) => ok(x)), top = Math.max(10, ...perf.map(([, x]) => Math.min(200, Math.abs(x))));
  const W = 560, HT = 150, all = chart ? [...chart.a, ...(chart.b || [])] : [1], y0 = Math.log(Math.min(...all)), y1 = Math.log(Math.max(...all)), X = (k) => (k / (chart?.n || 1)) * W, Y = (x) => HT - 6 - ((Math.log(x) - y0) / (y1 - y0 || 1)) * (HT - 12), line = (a) => a.map((x, k) => `${X(k).toFixed(1)},${Y(x).toFixed(1)}`).join(" ");
  const k = hover ?? chart?.n;
  return (
    <article className="ql-card ql-price"><h3>El precio hasta hoy</h3>
      {chart && <>
        <div className="ql-legend"><span><i className="own" />{D.ticker[i]} <b>${Math.round(1000 * chart.a[k]).toLocaleString("es")}</b></span>{chart.b && <span><i className="spy" />S&P 500 <b>${Math.round(1000 * chart.b[k]).toLocaleString("es")}</b></span>}<small>$1.000 invertidos en {monthLabel(chart.from)}{hover != null ? `, vistos en ${monthLabel(chart.from + k)}` : ""}</small></div>
        <svg viewBox={`0 0 ${W} ${HT}`} className="ql-chart" role="img" aria-label={`1.000 dólares pasaron a ${Math.round(1000 * chart.a.at(-1))}`} {...probe((e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(clamp(Math.round(((e.clientX - r.left) / r.width) * chart.n), 0, chart.n)); }, () => setHover(null))}>
          <line x1="0" x2={W} y1={Y(1)} y2={Y(1)} className="zero" />{chart.b && <polyline points={line(chart.b)} className="spy" />}<polyline points={line(chart.a)} className="own" />
          {hover != null && <><line x1={X(k)} x2={X(k)} y1="0" y2={HT} className="cursor" /><circle cx={X(k)} cy={Y(chart.a[k])} r="4" className="own" /></>}
        </svg>
        <p>En el peor momento cayó <b className="bad">{p1(100 * chart.fall)}</b> desde su máximo, a cierre de mes. ¿La habrías aguantado?</p></>}
      {pos != null && <div className="ql-range"><span>Mínimo del año<b>{lo}</b></span><div><i style={{ left: pos + "%" }} /></div><span>Máximo del año<b>{hi}</b></span></div>}
      {!chart && perf.length > 0 && <div className="ql-perf">{perf.map(([l, x]) => <div key={l}><span>{l}</span><div><i className={x >= 0 ? "up" : "down"} style={{ width: (50 * Math.min(200, Math.abs(x))) / top + "%", [x >= 0 ? "left" : "right"]: "50%" }} /></div><b className={x >= 0 ? "good" : "bad"}>{x > 0 ? "+" : ""}{p1(x)}</b></div>)}</div>}
      {pt && <p>Los analistas ven el precio a 12 meses entre <b>${pt[0]}</b> y <b>${pt[2]}</b> (media ${pt[1].toFixed(2)}, <b className={pt[1] >= px ? "good" : "bad"}>{pt[1] >= px ? "+" : ""}{p1(100 * (pt[1] / px - 1))}</b>). Suelen ser optimistas.</p>}
      {!chart && !perf.length && pos == null && <p>Sin historial de precio disponible.</p>}
      {!chart && perf.length > 0 && <p className="ql-fine">Cambio de precio en {D.cur[i] || "moneda local"}, sin dividendos.</p>}
    </article>
  );
}

// ---------- 8 · Parecidas
function Similar({ D, meta, i, onOpen }) {
  const { data: themes } = useFile("/data/search/themes.json", meta.builtAt);
  const list = useMemo(() => {
    const base = new Uint8Array(D.n); for (let k = 0; k < D.n; k++) base[k] = passesFilters(D, k, DEFAULT_FILTERS) ? 1 : 0;
    return similarTo(D, i, base, themes?.builtAt === meta.builtAt ? themes : null, 6);
  }, [D, i, themes, meta]);
  const tags = themes ? themesOf(themes, i).slice(0, 5) : [];
  if (!list.length) return null;
  return (
    <article className="ql-card ql-similar"><h3>Empresas parecidas</h3>{tags.length > 0 && <p>Temas en su descripción: {tags.map((t) => <span key={t.id} className="ql-tag">{t.label}</span>)}</p>}
      <div>{list.map((r) => <button key={r.i} onClick={() => onOpen(r.i)}><span className="av" style={{ background: avColor(D.ticker[r.i]) }}>{D.ticker[r.i].slice(0, 2)}</span><span><b>{D.ticker[r.i]}</b> <em>{Math.round(100 * r.match)}% similar</em><small>{D.name[r.i]}</small><small>{countryEs(meta.countries[D.country[r.i]])} · {fmtUsd(D.cols.mcap[r.i])}</small></span></button>)}</div>
      <p className="ql-fine">Se parecen en tamaño, crecimiento, márgenes, rentabilidad y precio, dentro de negocios cercanos.</p>
    </article>
  );
}

const EXTRA = ["net_cash_pct"];
export default function QuickLook({ D, meta, i, co, onOpen, h: h0 }) {
  const [ready, setReady] = useState(() => EXTRA.every((k) => D.cols[k])), [h, setH] = useState(h0 ?? 5);
  useEffect(() => { let on = true; if (!ready) ensureMetrics(D, EXTRA).then(() => on && setReady(true)).catch(() => {}); return () => { on = false; }; }, [D, ready]);
  const v = useMemo(() => (id) => { const x = D.cols[id]?.[i] ?? co?.vals?.[id]; return ok(x) ? x : NaN; }, [D, i, co]);
  const fin = /Banks|Insurance|Brokers|Financial Conglomerates|Savings/.test(D.industries[D.industry[i]]);
  return (
    <section className="ql" id="quick" aria-label="Vista rápida">
      <p className="ql-sentence">{sentence(D, meta, i, v)}</p>
      <div className="ql-grid two"><Hundred D={D} i={i} meta={meta} h={h} setH={setH} /><Profile D={D} i={i} ready={ready} fin={fin} /></div>
      <Builder D={D} meta={meta} i={i} v={v} />
      <div className="ql-grid two"><Checklist D={D} meta={meta} i={i} v={v} /><div className="ql-stack"><Hundred$ v={v} fin={fin} /><PriceCard D={D} meta={meta} i={i} v={v} /></div></div>
      <Similar D={D} meta={meta} i={i} onOpen={onOpen} />
    </section>
  );
}
