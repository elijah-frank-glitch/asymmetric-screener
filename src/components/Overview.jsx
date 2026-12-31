import { callOf } from "../format.js";
import { probe, useNarrow } from "../touch.js";
import React, { useEffect, useMemo, useState } from "react";
import "./home.css";
import { fmtUsd, fmtX } from "../format.js";
import { referenceGroup, metricValue } from "../benchmark.js";
import { useFile } from "../ml/research.js";
import { monthLabel } from "../correlations.js";
import { priceHistory } from "../priceHistory.js";
import { useWatch, toggleWatch } from "../watch.js";
import { Choice } from "./MLStudy.jsx";
import { money } from "../format.js";
import { JournalBox } from "./Journal.jsx";
import { DollarFlow } from "./CompanyWorld.jsx";

// Resumen visual de la ficha. Solo muestra datos y proyecciones que ya calcula la aplicación; no añade ningún modelo.
const ok = Number.isFinite, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const pct = (x, d = 1) => (ok(x) ? Math.abs(x).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d }) + " %" : "—");
const signed = (x, d = 1) => (ok(x) ? (x > 0 ? "+" : x < 0 ? "−" : "") + pct(x, Math.abs(x) >= 100 ? 0 : d) : "—");
const tone = (x) => (!ok(x) || x === 0 ? "" : x > 0 ? "good" : "bad");
const FIN = /Banks|Insurance|Brokers|Financial Conglomerates|Savings|Finance\/Rental/;

// en pantallas estrechas el lienzo se achica para que el texto siga siendo legible

const Deep = ({ dig, to, more, children }) => dig && <button className="ov-deep" onClick={() => dig(to, more)}>{children}</button>;

function Scenarios({ ev, H, openTab, dig }) {
  const rows = [["Hoy", 1, "today"], ["Bajista", ev.bear, "bear"], ["Base", ev.base, "base"], ["Alcista", ev.bull, "bull"]], max = Math.max(...rows.map((r) => r[1])), up = 100 * (ev.base - 1);
  const usd = (x) => "$" + Math.round(1000 * x).toLocaleString("es", { useGrouping: "always" });
  return <section className="ov-card" id="ov-value"><h3>¿Cuánto podrían valer $1.000?</h3>
    <div className="ov-value"><div><div className={"ov-big " + tone(up)}>{fmtX(ev.base)}</div><p>El escenario base del modelo a {H} años: {usd(ev.base)} por cada $1.000 de hoy.</p></div>
      <div className="ov-bars">{rows.map(([l, x, c]) => { const w = (100 * x) / max; return <div key={l}><span>{l}</span><div className="ov-bar"><i className={"ov-" + c} style={{ width: w + "%" }} /><b className={w > 35 ? "in" : ""} style={{ left: w + "%" }}>{usd(x)}</b></div></div>; })}</div></div>
    <p className="ov-fine">Es una proyección con supuestos, no un valor intrínseco ni un precio objetivo. No está calibrada: en el pasado el modelo esperó más de lo que ocurrió. {openTab && <button className="hm-link" onClick={() => openTab("backtest")}>¿Habría funcionado?</button>}</p>
    <Deep dig={dig} to="future">Cambiar los supuestos</Deep>
  </section>;
}

function PriceFan({ D, i, v, meta, ready, dig }) {
  const us = /^(NASDAQ|NYSE|AMEX):/.test(D.sym[i]), { data } = useFile(us ? "/returns-monthly.json" : null, "2"), narrow = useNarrow();
  const [years, setYears] = useState(3), [hover, setHover] = useState(null);
  const px = v("price"), cur = D.cur[i], pt = cur === "USD" && [v("pt_low"), v("pt_avg"), v("pt_high")].every((x) => x > 0) && px > 0 ? [v("pt_low"), v("pt_avg"), v("pt_high")] : null;
  const all = useMemo(() => (ready ? priceHistory({ returns: data, sym: D.sym[i], isin: D.isin?.[i], price: px, perf: v, date: meta.fetchedAt }) : null), [data, D, i, px, ready, meta]);
  if (!all && !pt) return null;
  const now = all?.pts.at(-1)[0], a = all ? all.pts.filter((p) => p[0] >= now - 12 * years - 0.6) : [[0, px]], long = all && now - all.pts[0][0] > 13;
  const W = narrow ? 400 : 1200, HT = narrow ? 250 : 330, L = 8, R0 = pt ? (narrow ? 84 : 110) : 24, x1 = W - R0, split = pt ? L + 0.68 * (x1 - L) : x1, x0 = all ? split : L;
  const vals = [...a.map((p) => p[1]), ...(pt ?? [])], lo = Math.min(...vals) * 0.96, hi = Math.max(...vals) * 1.04, Y = (x) => HT - 28 - ((x - lo) / (hi - lo || 1)) * (HT - 48), X = (t) => (all ? L + ((t - a[0][0]) / (now - a[0][0] || 1)) * (split - L) : L);
  const show = (x) => x.toLocaleString("es", { maximumFractionDigits: x >= 1000 ? 0 : 2 });
  // separa las etiquetas del abanico para que no se encimen
  const tags = pt ? [["Mínimo", pt[0], "var(--neg)"], ["Medio", pt[1], "var(--s-blue)"], ["Máximo", pt[2], "var(--s-green)"]].map(([l, x, c]) => ({ l, x, c, y: Y(x) })) : [];
  if (tags.length) { tags[1].y = Math.min(tags[1].y, HT - 60); tags[0].y = Math.min(Math.max(tags[0].y, tags[1].y + 32), HT - 28); tags[2].y = Math.min(tags[2].y, tags[1].y - 32); if (tags[2].y < 14) { tags[2].y = 14; tags[1].y = Math.max(tags[1].y, 46); tags[0].y = Math.max(tags[0].y, tags[1].y + 32); } }
  const up = pt && 100 * (pt[1] / px - 1), move = v(`perf_${years}y`), p = hover == null ? null : a[clamp(hover, 0, a.length - 1)], when = (t) => (t === now ? "Último dato" : (all.rough ? "~" : "") + monthLabel(Math.ceil(t) - 1));
  return <section className="ov-card" id="ov-price"><div className="hm-head"><h3>{pt ? "Precio y expectativa de los analistas" : "Historia del precio"}</h3>{long && <Choice title="Historia" choices={[[1, "1A"], [3, "3A"], [5, "5A"]]} value={years} set={(y) => { setYears(y); setHover(null); }} />}</div>
    <p className="ov-sub">{pt && <>En promedio esperan <b>{money(pt[1], "USD")}</b> en 12 meses, <b className={tone(up)}>{signed(up)}</b> frente al último dato. </>}{all && ok(move) && <>En {years} {years === 1 ? "año" : "años"} el precio cambió <b className={tone(move)}>{signed(move, 0)}</b>.</>}</p>
    <svg className="ov-chart" viewBox={`0 0 ${W} ${HT}`} role="img" aria-label={(all ? `Historia del precio, último dato ${show(px)} ${cur}. ` : "") + (pt ? `Objetivos a 12 meses: mínimo ${pt[0]}, medio ${pt[1]}, máximo ${pt[2]}.` : "")}
      {...probe((e) => { if (!all) return; const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; if (x > split + 8) return setHover(null); let best = 0; a.forEach((q, k) => { if (Math.abs(X(q[0]) - x) < Math.abs(X(a[best][0]) - x)) best = k; }); setHover(best); }, () => setHover(null))}>
      {[0.1, 0.5, 0.9].map((t) => <line key={t} className="grid" x1={L} x2={x1} y1={Y(lo + t * (hi - lo))} y2={Y(lo + t * (hi - lo))} />)}
      {all && <polyline className={"own" + (all.rough ? " rough" : "")} points={a.map((q) => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(" ")} />}
      {tags.map((t) => <g key={t.l}><line className="fan" x1={x0} x2={x1} y1={Y(px)} y2={Y(t.x)} style={{ stroke: t.c }} /><circle cx={x1} cy={Y(t.x)} r="4" style={{ fill: t.c }} /><text x={x1 + 12} y={t.y - 2}>{t.l}</text><text className="tag" x={x1 + 12} y={t.y + 13}>${show(t.x)}</text></g>)}
      <circle cx={x0} cy={Y(px)} r="5" style={{ fill: "var(--s-blue)" }} />
      {all && <text x={L} y={HT - 7}>{when(a[0][0])}</text>}<text x={x0} y={HT - 7} textAnchor={!all ? "start" : pt ? "middle" : "end"}>Último dato</text>{pt && <text x={x1} y={HT - 7} textAnchor="middle">12 meses</text>}
      {p && <g><line className="cur" x1={X(p[0])} x2={X(p[0])} y1="20" y2={HT - 28} /><circle cx={X(p[0])} cy={Y(p[1])} r="4.5" style={{ fill: "var(--s-blue)" }} /><text className="tag" x={clamp(X(p[0]), 85, W - 85)} y="13" textAnchor="middle">{when(p[0])} · {show(p[1])} {cur}</text></g>}
    </svg>
    <p className="ov-fine">{all && (all.rough ? "Línea aproximada: une el precio de unas pocas fechas, porque no hay serie mensual para este mercado. " : "Cierres mensuales aproximados, ajustados por dividendos y divisiones; el último punto es el precio de los datos. ")}{pt && "Los objetivos son opiniones; suelen ser optimistas."}</p>
    <Deep dig={dig} to="street">Ver qué esperan los analistas</Deep>
  </section>;
}

function Numbers({ v, fin, dig }) {
  const items = [["Ventas", "revenue", "rev_g", "rev_cagr5"], fin ? null : ["Utilidad bruta", "gp", "gp_g"], ["Utilidad neta", "ni", "ni_g", "ni_cagr5"], fin ? ["Patrimonio", "equity"] : ["Flujo de caja libre", "fcf", "fcf_g", "fcf_cagr5"]].filter((x) => x && ok(v(x[1])));
  if (!items.length) return null;
  const margins = [["Margen bruto", "gm"], ["Margen operativo", "om"], ["Margen neto", "nm"], ["ROE", "roe"], ["ROIC", "roic"]].filter(([, k]) => ok(v(k)) && !(fin && ["gm", "om", "roic"].includes(k)));
  return <section className="ov-card" id="ov-nums"><h3>El negocio en números</h3><p className="ov-sub">Últimos doce meses, en dólares.</p>
    <div className="ov-nums">{items.map(([l, k, g, c]) => <div className="ov-num" key={k}><small>{l}</small><b>{fmtUsd(v(k))}</b>{g && ok(v(g)) && <span><b className={tone(v(g))}>{signed(v(g))}</b> en un año</span>}{c && ok(v(c)) && <span><b className={tone(v(c))}>{signed(v(c))}</b> anual en 5 años</span>}</div>)}</div>
    {margins.length > 0 && <div>{margins.map(([l, k]) => <div className="ov-meter" key={k}><span>{l}</span><div className="ov-bar"><i className={v(k) < 0 ? "ov-bear" : "ov-base"} style={{ width: Math.min(100, Math.abs(v(k))) + "%" }} /></div><b className={v(k) < 0 ? "bad" : ""}>{v(k) < 0 ? "−" : ""}{pct(v(k))}</b></div>)}</div>}
    <Deep dig={dig} to="books" more={{ sheet: "pl" }}>Abrir el estado de resultados</Deep>
  </section>;
}

const PART = { "Caja e inversiones": "Dinero disponible o que se convierte en dinero pronto.", "Otros activos": "Fábricas, inventario, marcas y lo que le deben sus clientes.", Activos: "Todo lo que tiene.", Deuda: "Préstamos y bonos por los que paga intereses.", "Otros pasivos": "Lo que debe a proveedores, empleados, impuestos y otros.", Pasivos: "Todo lo que debe.", "Minoritarios y otros": "La parte que pertenece a otros socios de sus filiales.", Patrimonio: "Lo que queda para sus dueños después de pagar todo." };
function Balance({ v, fin, dig }) {
  const [at, setAt] = useState(null);
  const A = v("assets"), Li = v("liab"), E = v("equity"), cash = v("cash"), debt = v("debt");
  if (!(A > 0) || !(Li >= 0) || !ok(E)) return null;
  const rest = A - Li - E; if (Math.abs(rest) > 0.2 * A) return null; // las cifras no cuadran: mejor no dibujarlas
  const split = !fin && cash >= 0 && cash <= A, owe = !fin && debt >= 0 && debt <= Li;
  const left = split ? [["Caja e inversiones", cash, "#0b8a60"], ["Otros activos", A - cash, "#3f72b8"]] : [["Activos", A, "#3f72b8"]];
  const right = [...(owe ? [["Deuda", debt, "#b9474b"], ["Otros pasivos", Li - debt, "#a5642c"]] : [["Pasivos", Li, "#b9474b"]]), ...(rest > 0.005 * A ? [["Minoritarios y otros", rest, "#69798a"]] : []), ...(E > 0 ? [["Patrimonio", E, "#0a7a92"]] : [])];
  const max = Math.max(A, right.reduce((s, x) => s + x[1], 0)), col = (a) => <div>{a.map(([l, x, c]) => <i key={l} role="button" tabIndex={0} aria-label={`${l}, ${fmtUsd(x)}`} aria-pressed={at === l} className={at === l ? "on" : ""} onClick={() => setAt(at === l ? null : l)} onPointerEnter={(e) => e.pointerType !== "touch" && setAt(l)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAt(at === l ? null : l); } }} style={{ height: (100 * x) / max + "%", background: c }}>{x / max > 0.11 ? l : ""}</i>)}</div>;
  const net = ok(cash) && ok(debt) ? cash - debt : NaN, seen = [...left, ...right].find((x) => x[0] === at);
  return <section className="ov-card" id="ov-balance"><h3>{fin || !ok(net) ? "Lo que tiene y lo que debe" : net >= 0 ? `Tiene ${fmtUsd(net)} más en caja que en deuda` : `Debe ${fmtUsd(-net)} más de lo que tiene en caja`}</h3>
    <div className={"ov-stack" + (at ? " pick" : "")} role="group" aria-label="Activos frente a pasivos y patrimonio" onPointerLeave={(e) => e.pointerType !== "touch" && setAt(null)}>{col(left)}{col(right)}</div>
    <p className="ov-say" aria-live="polite">{seen ? <><b>{seen[0]}: {fmtUsd(seen[1])},</b> {pct((100 * seen[1]) / A)} de los activos. {PART[seen[0]]}</> : "Toca una parte para ver qué es y cuánto pesa."}</p>
    <div className="ov-rows">{[...left, ...right].map(([l, x, c]) => <div key={l}><span><i style={{ background: c }} />{l}</span><b>{fmtUsd(x)}</b></div>)}</div>
    {E < 0 && <p className="ov-fine">El patrimonio es negativo ({fmtUsd(E)}): sus pasivos superan a sus activos.</p>}{fin && <p className="ov-fine">En una entidad financiera los pasivos incluyen depósitos o reservas: son parte del negocio.</p>}
    <Deep dig={dig} to="books" more={{ sheet: "bs" }}>Abrir el balance</Deep>
  </section>;
}

const STEP = ["Lo que ganó según la contabilidad.", "Gastos que no fueron dinero y cambios en inventario, cobros y pagos.", "El dinero que dejó la operación.", "Lo que gastó en equipos, fábricas y tecnología.", "Lo que queda para pagar deuda, dividendos o crecer."];
function CashFlow({ v, dig }) {
  const [at, setAt] = useState(null), narrow = useNarrow();
  const ni = v("ni"), cfo = v("cfo"), cx = v("capex"), f = v("fcf");
  if (![ni, cfo, cx, f].every(ok)) return null;
  const capex = -Math.abs(cx); if (Math.abs(cfo + capex - f) > 0.05 * Math.max(Math.abs(cfo), Math.abs(f))) return null;
  const steps = [["Utilidad neta", 0, ni, "total"], ["Ajustes", ni, cfo, "delta"], ["Caja operativa", 0, cfo, "total"], ["Inversión", cfo, f, "delta"], ["Caja libre", 0, f, "total"]];
  const all = [0, ni, cfo, f], lo = Math.min(...all), hi = Math.max(...all), W = narrow ? 400 : 560, HT = narrow ? 270 : 340, Y = (x) => HT - 40 - ((x - lo) / (hi - lo || 1)) * (HT - 74), w = W / 5;
  const conv = ni > 0 && f > 0 ? Math.round((100 * f) / ni) : null;
  return <section className="ov-card" id="ov-cash"><h3>{f > 0 ? `Generó ${fmtUsd(f)} de caja libre` : f < 0 ? `Consumió ${fmtUsd(-f)} de caja` : "Caja libre en cero"}</h3>
    <svg className={"ov-chart ov-steps" + (at != null ? " pick" : "")} onPointerLeave={(e) => e.pointerType !== "touch" && setAt(null)} viewBox={`0 0 ${W} ${HT}`} role="group" aria-label={`Utilidad neta ${fmtUsd(ni)}, caja operativa ${fmtUsd(cfo)}, inversión ${fmtUsd(capex)}, caja libre ${fmtUsd(f)}`}>
      <line className="grid" x1="0" x2={W} y1={Y(0)} y2={Y(0)} />
      {steps.map(([l, a, b, t], k) => { const d = t === "delta" ? b - a : b, y = Math.min(Y(a), Y(b)), h = Math.max(2, Math.abs(Y(a) - Y(b))); return <g key={l} className={at === k ? "on" : ""} tabIndex={0} role="button" aria-label={`${l}, ${fmtUsd(d)}`} aria-pressed={at === k} onClick={() => setAt(at === k ? null : k)} onPointerEnter={(e) => e.pointerType !== "touch" && setAt(k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAt(at === k ? null : k); } }}><rect x={k * w} y="0" width={w} height={HT} fill="transparent" /><rect className="grow" x={k * w + 12} y={y} width={w - 24} height={h} rx="4" style={{ transformOrigin: `0 ${Y(0)}px`, "--late": k * 0.12 + "s", fill: d < 0 ? "var(--neg)" : t === "total" ? "var(--s-blue)" : "var(--s-green)", opacity: t === "total" ? 1 : 0.75 }} /><text className="tag" x={(k + 0.5) * w} y={y - 7} textAnchor="middle">{fmtUsd(d)}</text><text x={(k + 0.5) * w} y={HT - (narrow && l.includes(" ") ? 20 : 8)} textAnchor="middle">{narrow ? l.split(" ").map((t, q) => <tspan key={q} x={(k + 0.5) * w} dy={q ? 14 : 0}>{t}</tspan>) : l}</text></g>; })}
    </svg>
    <p className="ov-say" aria-live="polite">{at != null ? <><b>{steps[at][0]}: {fmtUsd(steps[at][3] === "delta" ? steps[at][2] - steps[at][1] : steps[at][2])}.</b> {STEP[at]}</> : "Toca un paso para saber qué significa."}</p>
    <p className="ov-sub">{conv != null ? `Convirtió en caja libre el ${conv} % de su utilidad neta.` : f < 0 ? "Gasta más de lo que genera: necesita su caja o financiación externa." : "Generó caja aunque reportó pérdidas contables."}</p>
    <p className="ov-fine">«Ajustes» reúne depreciación, compensación en acciones, capital de trabajo y otros. Últimos doce meses.</p>
    <Deep dig={dig} to="books" more={{ sheet: "cf" }}>Abrir el flujo de caja</Deep>
  </section>;
}

function Returned({ v, dig }) {
  const d = v("div_yield"), b = v("buyback"), f = v("fcf_yield"); if (!ok(d) && !ok(b)) return null;
  const dv = ok(d) ? d : 0, bb = ok(b) ? b : 0, total = dv + bb, rows = [["Dividendos", d], ["Recompras netas", b], ["Caja libre generada", f]].filter((r) => ok(r[1])), max = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  return <section className="ov-card" id="ov-owner"><h3>{total > 0.05 ? `Devolvió al accionista el ${pct(total)} de su valor` : total < -0.05 ? "Emitió más acciones de las que recompró" : "No devolvió dinero al accionista"}</h3>
    <div className="ov-bars">{rows.map(([l, x]) => { const w = (100 * Math.abs(x)) / max; return <div key={l}><span>{l}</span><div className="ov-bar"><i className={x < 0 ? "ov-bear" : l[0] === "C" ? "ov-base" : "ov-bull"} style={{ width: w + "%" }} /><b className={w > 45 ? "in" : ""} style={{ left: w + "%" }}>{x < 0 ? "−" : ""}{pct(x)}</b></div></div>; })}</div>
    {ok(f) && total > 0.05 && <p className="ov-sub">{f <= 0 ? "Lo pagó sin generar caja libre: salió de su caja o de deuda." : total > f * 1.05 ? "Devolvió más de lo que generó: no es sostenible sin caja previa o deuda." : "Lo cubrió con la caja que generó."}</p>}
    <p className="ov-fine">Porcentajes sobre la capitalización de mercado, últimos doce meses.{!ok(b) || !ok(d) ? " Falta el dato de " + (ok(b) ? "dividendos." : "recompras.") : ""}</p>
    <Deep dig={dig} to="books" more={{ sheet: "eq" }}>Ver cómo cambia su patrimonio</Deep>
  </section>;
}

const AX = [["rev_g", "Crecimiento de ventas"], ["gm", "Margen bruto"], ["nm", "Margen neto"], ["roic", "ROIC"], ["roe", "ROE"], ["ps", "Precio / ventas"], ["pe", "P/E"], ["ev_ebitda", "EV / EBITDA"], ["fcf_yield", "Rendimiento de caja libre"]];
const mult = new Set(["ps", "pe", "ev_ebitda"]);
function Rivals({ D, i, meta, onOpen, fin }) {
  const [x, setX] = useState("rev_g"), [y, setY] = useState(fin ? "roe" : "ps");
  const peers = useMemo(() => referenceGroup(D, i, "world").peers.slice(0, 60), [D, i]);
  const get = (id, j) => { const q = metricValue(D, id, i, j); return mult.has(id) && !(q > 0) ? null : q; };
  const pts = peers.map((j) => ({ j, x: get(x, j), y: get(y, j) })).filter((p) => ok(p.x) && ok(p.y)), me = { j: i, x: get(x, i), y: get(y, i) }, mine = ok(me.x) && ok(me.y), narrow = useNarrow();
  if (peers.length < 5) return null;
  const q = (k) => { const s = pts.map((p) => p[k]).sort((a, b) => a - b); if (!s.length) return [0, 1]; let a = s[Math.floor(0.05 * (s.length - 1))], b = s[Math.ceil(0.95 * (s.length - 1))]; if (mine) { a = Math.min(a, me[k]); b = Math.max(b, me[k]); } const m = 0.06 * (b - a || 1); return [mult.has(k === "x" ? x : y) ? Math.max(0, a - m) : a - m, b + m]; };
  const qx = q("x"), qy = q("y"), W = narrow ? 400 : 1200, HT = narrow ? 330 : 430, X = (t) => 58 + ((t - qx[0]) / (qx[1] - qx[0])) * (W - 80), Y = (t) => HT - 46 - ((t - qy[0]) / (qy[1] - qy[0])) * (HT - 66);
  const seen = pts.filter((p) => p.x >= qx[0] && p.x <= qx[1] && p.y >= qy[0] && p.y <= qy[1]), name = (id) => AX.find((a) => a[0] === id)[1], f = (id, t) => (mult.has(id) ? t.toLocaleString("es", { maximumFractionDigits: 1 }) + "×" : (t < 0 ? "−" : "") + pct(t, 0));
  // etiqueta solo donde no se encima con otra
  const used = mine ? [[X(me.x), Y(me.y)]] : [], tagged = seen.filter((p) => { const a = X(p.x), b = Y(p.y); if (used.some(([u, w]) => Math.abs(u - a) < 96 && Math.abs(w - b) < 20)) return false; used.push([a, b]); return true; });
  const sel = (label, val, set) => <label>{label}<select value={val} onChange={(e) => set(e.target.value)}>{AX.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>;
  return <section className="ov-card" id="ov-rivals"><div className="hm-head"><h3>Frente a sus competidores</h3><div className="ov-pick">{sel("Horizontal", x, setX)}{sel("Vertical", y, setY)}</div></div>
    <p className="ov-sub">Empresas de {meta.industryEs[D.industry[i]].toLowerCase()} con el tamaño más parecido. Pulsa un punto para abrir su ficha.</p>
    <svg className="ov-chart" viewBox={`0 0 ${W} ${HT}`} role="group" aria-label={`${name(y)} frente a ${name(x)}`}>
      {[0, 0.5, 1].map((t) => { const a = qx[0] + t * (qx[1] - qx[0]), b = qy[0] + t * (qy[1] - qy[0]); return <g key={t}><line className="grid" x1="58" x2={W - 22} y1={Y(b)} y2={Y(b)} /><text x="50" y={Y(b) + 4} textAnchor="end">{f(y, b)}</text><text x={X(a)} y={HT - 24} textAnchor={t === 1 ? "end" : "middle"}>{f(x, a)}</text></g>; })}
      <text x={W / 2} y={HT - 5} textAnchor="middle">{name(x)}</text><text x="58" y="12">{name(y)}</text>
      {seen.map((p) => <circle key={p.j} className="ov-dot" cx={X(p.x)} cy={Y(p.y)} r="7" tabIndex="0" role="button" aria-label={`Abrir ${D.name[p.j]}`} onClick={() => onOpen(p.j)} onKeyDown={(e) => { if (e.key === "Enter") onOpen(p.j); }}><title>{`${D.name[p.j]} · ${name(x)} ${f(x, p.x)} · ${name(y)} ${f(y, p.y)}`}</title></circle>)}
      {tagged.map((p) => <text key={p.j} x={Math.min(X(p.x) + 10, W - 52)} y={Y(p.y) + 4} pointerEvents="none">{callOf(D, p.j)}</text>)}
      {mine && <><circle className="ov-self" cx={X(me.x)} cy={Y(me.y)} r="10" /><text className="tag" x={Math.min(X(me.x) + 14, W - 52)} y={Y(me.y) + 4}>{callOf(D, i)}</text></>}
    </svg>
    <p className="ov-fine">{seen.length} de {peers.length} empresas visibles; el resto carece del dato o queda fuera de escala.{!mine && ` ${callOf(D, i)} no tiene un valor comparable en estos ejes.`}</p>
  </section>;
}

// precio y seguimiento, dentro de la portada viva
export function Quote({ D, meta, i, co }) {
  const v = (id) => D.cols[id]?.[i] ?? co?.vals?.[id] ?? NaN, m = v("perf_1m"), y = v("perf_1y"), t = v("next_earn") * 1000;
  return <div className="cw-quote"><b>{ok(v("price")) ? <>{money(v("price"), "").trim()} <small>{D.cur[i]}</small></> : co ? "Sin precio" : "…"}</b><p>{ok(m) && <><b className={tone(m)}>{signed(m)}</b> en un mes. </>}{ok(y) && <><b className={tone(y)}>{signed(y)}</b> en un año. </>}Vale {fmtUsd(D.cols.mcap[i])}. Datos al {new Date(meta.fetchedAt).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })}.{t > Date.now() && <> Próximo reporte: {new Date(t).toLocaleDateString("es", { day: "numeric", month: "short" })}.</>}</p></div>;
}
export function Follow({ sym }) {
  const watch = useWatch(), on = watch.lists[0].syms.includes(sym);
  return <><button className={"cw-btn main"} aria-pressed={on} onClick={() => toggleWatch(sym)}>{on ? "♥ Siguiendo" : "♡ Seguir"}</button>{watch.lists.slice(1).map((l) => { const has = l.syms.includes(sym); return <button key={l.id} className="cw-btn" aria-pressed={has} onClick={() => toggleWatch(sym, l.id)}>{has ? "✓ " : "+ "}{l.name}</button>; })}</>;
}

// El orden de los capítulos depende de lo que manda en cada empresa: su caja, su deuda, su crecimiento o su precio.
const ORDER = { growth: ["nums", "dollar", "price", "value", "balance", "owner"], cash: ["dollar", "balance", "owner", "nums", "price", "value"], debt: ["balance", "dollar", "nums", "price", "value", "owner"], price: ["price", "value", "nums", "dollar", "balance", "owner"] };
export default function Overview({ D, meta, i, co, ev, H, onOpen, openTab, lens, dig }) {
  const sym = D.sym[i], fin = FIN.test(D.industries[D.industry[i]]), v = (id) => D.cols[id]?.[i] ?? co?.vals?.[id] ?? NaN;
  const part = {
    value: ev && <Scenarios dig={dig} key="value" ev={ev} H={H} openTab={openTab} />, price: co && <PriceFan dig={dig} key="price" D={D} i={i} v={v} meta={meta} ready={!!co} />, nums: co && <Numbers dig={dig} key="nums" v={v} fin={fin} />, dollar: co && !fin && <DollarFlow key="dollar" D={D} i={i} v={v} />,
    balance: co && <div key="balance" className="ov-grid"><Balance dig={dig} v={v} fin={fin} />{!fin && <CashFlow dig={dig} v={v} />}</div>, owner: co && !fin && <Returned dig={dig} key="owner" v={v} />,
  };
  return <div className="ov" id="overview">{(ORDER[lens] ?? ORDER.growth).map((k) => part[k])}<Rivals D={D} i={i} meta={meta} onOpen={onOpen} fin={fin} /><JournalBox key={sym} sym={sym} price={v("price")} cur={D.cur[i]} /></div>;
}
