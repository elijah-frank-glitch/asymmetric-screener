import React, { useEffect, useMemo, useRef, useState } from "react";
import "./dossier.css";
import { loadStatements, loadYears, ensureMetrics } from "../data.js";
import { industryMedian } from "../search/run.js";
import { referenceGroup } from "../benchmark.js";
import { lender } from "../world/identity.js";
import { fmtUsd, money } from "../format.js";
import { useInvestor, setAnswer } from "../investor/store.js";
import { STATEMENTS, LINE, CALC, COUNT, UNIT, KNOBS, buildStatements, presets, project, precedent, growthOf } from "../statements.js";
import { VERDICT_IDS, MOAT_STATES, prosAndCons, improvements, moatSources, moatNumbers, analysts, watchList } from "../verdict.js";

// Expediente de una empresa. En la ficha se ve un resumen de seis piezas; cada una se abre en una capa con todo el detalle.
const ok = Number.isFinite, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), nf = (x, d = 0) => Math.abs(x).toLocaleString("es", { maximumFractionDigits: d, useGrouping: "always" }), pc = (x, d = 0) => (ok(x) ? (x < 0 ? "−" : "") + nf(x, d) + " %" : "sin dato"), sg = (x, d = 0) => (ok(x) ? (x > 0 ? "+" : "") + pc(x, d) : "sin dato"), tx = (x) => (ok(x) ? nf(x, x >= 10 ? 1 : 2) + "×" : "—");
const show = (id, x) => (!ok(x) ? "·" : COUNT.has(id) ? nf(x / 1e6, x < 1e8 ? 1 : 0) + " M" : UNIT.has(id) ? (x < 0 ? "−$" : "$") + nf(x, 2) : fmtUsd(x));
export const PANELS = [["books", "Estados financieros"], ["future", "Supuestos y modelo"], ["street", "Analistas"], ["sides", "A favor y en contra"], ["moat", "Moat"], ["watch", "Qué vigilar"]];

export function useDossier({ D, meta, i, co }) {
  const [raw, setRaw] = useState(null);
  useEffect(() => { let on = true; setRaw(null); Promise.all([loadYears(i).catch(() => null), loadStatements(i).catch(() => [null, null]), ensureMetrics(D, VERDICT_IDS).catch(() => null)]).then(([y, s]) => on && setRaw({ y, s })); return () => { on = false; }; }, [D, i]);
  return useMemo(() => {
    if (!raw || !co) return null; const v = (id) => { const x = D.cols[id]?.[i] ?? co.vals?.[id]; return typeof x === "number" ? x : NaN; }, ind = D.industry[i], med = (id) => industryMedian(D, id, ind), bank = lender(D, i);
    const S = buildStatements({ v, raw: raw.y, us: raw.s[0], st: raw.s[1] }), x = { S, v, med, bank, desc: co.desc }, side = prosAndCons(x), better = improvements(x), moat = moatSources(x), an = analysts({ D, i, v, st: raw.s[1] });
    return { ...x, ...side, better, moat, nums: moatNumbers(x), an, sets: bank ? [] : presets(S, v, { indNM: meta.indNM?.[ind], indPE: meta.indPE?.[ind] }), ask: watchList({ ...side, better, moat, an }), mcap: v("mcap"), i, D, meta };
  }, [D, meta, i, co, raw]);
}

// ---------- barras que se transforman al cambiar de línea; se recorren con el dedo o el ratón
function Bars({ items, fmt, at, pick, tall, label }) {
  const ref = useRef(null), xs = items.map((q) => q.x).filter(ok), hi = Math.max(0, ...xs), lo = Math.min(0, ...xs), span = hi - lo || 1, zero = (100 * -lo) / span;
  const seek = (e) => { const b = ref.current.getBoundingClientRect(); pick(clamp(Math.floor(((e.clientX - b.left) / b.width) * items.length), 0, items.length - 1)); };
  const key = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); pick(clamp(at + d, 0, items.length - 1)); } };
  return <div className={"ds-bars" + (tall ? " tall" : "")} ref={ref} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={items.length - 1} aria-valuenow={at} aria-valuetext={`${items[at]?.label}: ${ok(items[at]?.x) ? fmt(items[at].x) : "sin dato"}`} onKeyDown={key} onPointerDown={seek} onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons || e.pressure) seek(e); }}>
    {items.map((q, k) => <div key={q.label} className={(k === at ? "on" : "") + (q.guess ? " guess" : "")}><div className="ds-col">{ok(q.x) ? <i className={q.x < 0 ? "neg" : ""} style={{ bottom: (q.x < 0 ? zero - (100 * -q.x) / span : zero) + "%", height: Math.max(1, (100 * Math.abs(q.x)) / span) + "%", transitionDelay: k * 14 + "ms" }} /> : <u />}</div><span>{q.label}</span></div>)}
  </div>;
}
// cómo se llega de una línea a otra en un periodo
function Falls({ rows, label }) {
  const vals = rows.flatMap((r) => [r.a, r.b]), hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), span = hi - lo || 1, y = (x) => (100 * (x - lo)) / span;
  return <div className="ds-falls" role="img" aria-label={label + ": " + rows.map((r) => `${r.name} ${fmtUsd(r.x)}`).join(", ")}>{rows.map((r, k) => <div key={r.id}><div className="ds-col"><i className={r.sum ? "sum" : r.b < r.a ? "neg" : "up"} style={{ bottom: y(Math.min(r.a, r.b)) + "%", height: Math.max(0.8, y(Math.max(r.a, r.b)) - y(Math.min(r.a, r.b))) + "%", transitionDelay: k * 45 + "ms" }} /></div><b>{fmtUsd(r.x)}</b><span>{r.name}</span></div>)}</div>;
}
const PATH = { pl: [["rev"], ["cogs", -1], ["gp"], ["rd", -1], ["opx", -1], ["oi"], ["below", -1], ["ni"]], bs: [["ca", 1], ["nca", 1], ["as"], ["cl", -1], ["ncl", -1], ["eq"]], cf: [["ni"], ["adj", 1], ["cfo"], ["cx", -1], ["fcf"], ["div", -1], ["bb", -1], ["kept"]], eq: [["eq0"], ["ni", 1], ["div", -1], ["bb", -1], ["eqo", 1], ["eq"]] };
function steps(sheet, c) {
  const out = []; let run = 0; for (const [id, dir] of PATH[sheet]) { const x = c?.[id]; if (!ok(x)) continue; if (!dir) { out.push({ id, name: LINE[id][1], a: 0, b: x, x, sum: true }); run = x; } else if (x !== 0) { out.push({ id, name: LINE[id][1], a: run, b: run + dir * x, x: dir * x }); run += dir * x; } }
  return out.filter((r) => r.sum).length > 1 ? out : [];
}

// ---------- los cuatro estados
function Books({ K, go, start }) {
  const { S, sets } = K, [sheet, setSheet] = useState(start?.sheet ?? "pl"), [line, setLine] = useState(start?.line ?? null), [mode, setMode] = useState("usd"), [span, setSpan] = useState("y"), [ahead, setAhead] = useState(false), [col, setCol] = useState(null), box = useRef(null);
  useEffect(() => { if (start?.sheet) setSheet(start.sheet); if (start?.line) setLine(start.line); }, [start]);
  const def = STATEMENTS.find((s) => s.id === sheet), full = S.lines(sheet), some = span === "q" && S.quarters ? full.filter(([id]) => S.quarters.some((c) => ok(c[id]))) : full, lines = some.length ? some : full, cur = lines.some(([id]) => id === line) ? line : (lines.find(([id]) => id === { pl: "rev", bs: "as", cf: "fcf", eq: "eq" }[sheet]) ?? lines[0])?.[0];
  const run = useMemo(() => (sets[0] ? project(S, sets[0].s, K.mcap) : null), [S, sets, K.mcap]), q = span === "q" && S.quarters;
  const heads = q ? S.quarters.map((x) => ({ label: x.label, c: x })) : [...S.cols.map((c, k) => ({ label: String(S.years[k]), c })), { label: sheet === "bs" || sheet === "eq" ? "Último" : "12 meses", c: S.now, now: true }, ...(ahead && run ? run.rows.map((r) => ({ label: "+" + r.t, c: r, guess: true })) : [])];
  const at = clamp(col ?? heads.findIndex((h) => h.now) , 0, heads.length - 1) < 0 ? heads.length - 1 : clamp(col ?? (q ? heads.length - 1 : heads.findIndex((h) => h.now)), 0, heads.length - 1), base = sheet === "pl" || sheet === "cf" ? "rev" : "as";
  const val = (id, k) => { const x = heads[k].c[id]; if (!ok(x)) return null; if (mode === "usd" || COUNT.has(id) || UNIT.has(id)) return mode === "g" ? grow(id, k) : x; if (mode === "pct") { const b = heads[k].c[base]; return b > 0 ? (100 * x) / b : null; } return grow(id, k); };
  const grow = (id, k) => { const prev = q ? k - 4 : k - 1, a = heads[prev]?.c[id], b = heads[k].c[id]; if (heads[k].now || heads[prev]?.now && !heads[k].guess || (!q && !heads[k].now && !heads[k].guess && +heads[k].label !== +heads[prev]?.label + 1)) return null; return a > 0 && ok(b) ? 100 * (b / a - 1) : null; };
  const cell = (id, k) => { const x = val(id, k); return !ok(x) ? "·" : mode === "usd" || (mode === "pct" && (COUNT.has(id) || UNIT.has(id))) ? show(id, x) : (mode === "g" ? sg(x, Math.abs(x) < 10 ? 1 : 0) : pc(x, Math.abs(x) < 10 ? 1 : 0)); };
  useEffect(() => { const f = requestAnimationFrame(() => { const b = box.current; if (b) b.scrollLeft = b.scrollWidth; }); return () => cancelAnimationFrame(f); }, [sheet, span, ahead]); // cuando la capa ya es visible: abre en lo más reciente
  const flow = steps(sheet, heads[at].c), name = LINE[cur]?.[1], pickLine = (id) => setLine(id), here = val(cur, at), missing = PATH[sheet].filter(([id]) => !S.cols.some((c) => ok(c[id]))).length;
  const items = heads.map((h, k) => ({ label: h.label, x: val(cur, k), guess: h.guess }));
  return <div className="ds-books">
    <div className="ds-sheets" role="group" aria-label="Estado financiero">{STATEMENTS.map((s) => <button key={s.id} aria-pressed={s.id === sheet} onClick={() => { setSheet(s.id); setLine(null); }}><b>{s.name}</b><small>{s.ask}</small></button>)}</div>
    <div className="ds-tools">
      <div className="ds-seg" role="group" aria-label="Cómo leer las cifras">{[["usd", "Dólares"], ["pct", base === "rev" ? "% de las ventas" : "% de los activos"], ["g", "Crecimiento"]].map(([id, l]) => <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{l}</button>)}</div>
      {S.quarters && <div className="ds-seg" role="group" aria-label="Periodo">{[["y", "Años"], ["q", "Trimestres"]].map(([id, l]) => <button key={id} aria-pressed={span === id} onClick={() => { setSpan(id); setCol(null); }}>{l}</button>)}</div>}
      {run && !q && <button className="ds-toggle" aria-pressed={ahead} onClick={() => { setAhead(!ahead); setCol(null); }}>{ahead ? "Ocultar supuestos" : "Añadir cinco años de supuestos"}</button>}
    </div>
    <div className="ds-split">
      <div className="ds-grid" ref={box} tabIndex={0} role="region" aria-label={"Tabla de " + def.name}><table><thead><tr><th scope="col">{def.name}</th>{heads.map((h, k) => <th key={h.label} scope="col" className={(k === at ? "on" : "") + (h.guess ? " guess" : "")}><button onClick={() => setCol(k)} title={h.guess ? `Supuesto: ${sets[0].name}` : "Ver cómo se arma"}>{h.label}</button></th>)}</tr></thead>
        <tbody>{lines.map(([id, l, kind]) => <tr key={id} className={"k-" + kind + (id === cur ? " on" : "")}><th scope="row"><button aria-pressed={id === cur} onClick={() => pickLine(id)}>{l}{CALC.has(id) && <sup title="Se calcula con las demás líneas">calc.</sup>}</button></th>{heads.map((h, k) => <td key={h.label} className={(k === at ? "on" : "") + (h.guess ? " guess" : "") + (val(id, k) < 0 ? " neg" : "")} onClick={() => { pickLine(id); setCol(k); }}>{cell(id, k)}</td>)}</tr>)}</tbody></table></div>
      <aside className="ds-side">
        <div className="ds-read"><small>{name}, {heads[at].guess ? `supuesto del año ${heads[at].label}` : heads[at].now ? (heads[at].label === "Último" ? "último dato" : "últimos doce meses") : heads[at].label}</small><b>{ok(here) ? cell(cur, at) : "Sin dato"}</b></div>
        <Bars items={items} at={at} pick={setCol} label={`${name} por periodo`} fmt={(x) => (mode === "usd" ? show(cur, x) : pc(x, 1))} />
        <p>{LINE[cur]?.[3]}</p>
        {flow.length > 2 && <><h4>{sheet === "bs" ? "De lo que tiene a lo que es suyo" : sheet === "eq" ? "Cómo cambió" : "Cómo se llega al resultado"}, {heads[at].now ? "ahora" : heads[at].label}</h4><Falls rows={flow} label={def.name} /></>}
      </aside>
    </div>
    <p className="ds-fine">{S.us ? "Los años vienen de los informes que la empresa presentó a la SEC, comprobados con una segunda fuente." : missing ? "La fuente solo publica historia anual de ventas, utilidad bruta, utilidad neta, caja libre y deuda de esta empresa. El resto se muestra en el último periodo; un punto significa sin dato." : "Los años usan el cambio de moneda de hoy, para que el tipo de cambio no parezca crecimiento."} {ahead && run && <>Los años con + son el supuesto «{sets[0].name}», no historia. </>}«calc.» marca las líneas que se deducen de otras. {run && <button className="ds-link" onClick={() => go("future")}>Cambiar los supuestos</button>}</p>
  </div>;
}

// ---------- supuestos
function Future({ K, go }) {
  const { S, sets, mcap } = K, [id, setId] = useState(sets[0]?.id), [own, setOwn] = useState(null), [see, setSee] = useState("rev"), [at, setAt] = useState(null);
  if (!sets.length) return <p className="ds-empty">{K.bank ? "Una entidad financiera no se proyecta con ventas, margen y caja libre: su negocio es el balance. Mira sus estados y su retorno sobre el patrimonio." : "Falta la cifra de ventas de los últimos doce meses, así que no hay de dónde partir."}</p>;
  const set = sets.find((s) => s.id === id) ?? sets[0], s = own ?? set.s, run = project(S, s, mcap), end = run.rows.at(-1), hist = S.cols.slice(-8).map((c, k, a) => ({ label: String(S.years[S.years.length - a.length + k]), x: c[see === "csti" ? "none" : see] })), items = [...hist, { label: "Hoy", x: S.now[see] }, ...run.rows.map((r) => ({ label: "+" + r.t, x: r[see], guess: true }))], k = clamp(at ?? items.length - 1, 0, items.length - 1), all = sets.map((x) => ({ ...x, r: project(S, x.s, mcap) }));
  const turn = (key, x) => setOwn({ ...s, [key]: x });
  return <div className="ds-future">
    <p className="ds-lead"><b>Esto es un modelo, no un pronóstico.</b> Partes de los estados de hoy, mueves seis supuestos y ves qué estados saldrían en cinco años.</p>
    <div className="ds-cases" role="group" aria-label="Punto de partida">{all.map((x) => <button key={x.id} aria-pressed={!own && x.id === set.id} onClick={() => { setId(x.id); setOwn(null); }}><b>{x.name}</b><small>{x.why}</small><em>{x.r.times ? <>Valdría <b>{tx(x.r.times)}</b> lo de hoy</> : "Sin utilidad al final"}</em></button>)}</div>
    <div className="ds-split even">
      <div className="ds-knobs">{KNOBS.map(([key, l, a, b, st, u]) => { const p = precedent(S, key, s[key]); return <label key={key}><span>{l}<output>{(s[key] < 0 ? "−" : "") + nf(s[key], 1) + (u === "%" ? " %" : u)}</output></span><input type="range" min={a} max={b} step={st} value={s[key]} style={{ "--p": (100 * (s[key] - a)) / (b - a) + "%" }} onChange={(e) => turn(key, +e.target.value)} /><small>{p ? (p.hit === 0 ? `Nunca lo ha alcanzado en ${p.of} años.` : `Lo alcanzó en ${p.hit} de sus ${p.of} años.`) : key === "pay" ? "Dividendos y recompras. Lo demás se queda en su caja." : key === "pe" ? `Hoy se paga ${ok(K.v("pe")) && K.v("pe") > 0 ? tx(K.v("pe")) : "sin utilidad"}; lo típico de su industria es ${ok(K.med("pe")) ? tx(K.med("pe")) : "desconocido"}.` : "Sin historia suficiente para comparar."}</small></label>; })}</div>
      <aside className="ds-side">
        <div className="ds-seg" role="group" aria-label="Qué línea ver">{[["rev", "Ventas"], ["ni", "Utilidad"], ["fcf", "Caja libre"], ["csti", "Caja"], ["eq", "Patrimonio"]].map(([q, l]) => <button key={q} aria-pressed={see === q} onClick={() => setSee(q)}>{l}</button>)}</div>
        <div className="ds-read"><small>{items[k].guess ? `Supuesto, dentro de ${items[k].label.slice(1)} ${items[k].label === "+1" ? "año" : "años"}` : items[k].label === "Hoy" ? "Hoy" : `Ocurrió en ${items[k].label}`}</small><b>{ok(items[k].x) ? fmtUsd(items[k].x) : "Sin dato"}</b></div>
        <Bars tall items={items} at={k} pick={setAt} fmt={fmtUsd} label="Historia y supuestos" />
        <p className="ds-key"><i />Historia <i className="guess" />Supuesto</p>
      </aside>
    </div>
    <div className="ds-out">
      <div><small>Ventas al quinto año</small><b>{fmtUsd(end.rev)}</b><span>{tx(end.rev / S.now.rev)} las de hoy</span></div>
      <div><small>Utilidad al quinto año</small><b>{fmtUsd(end.ni)}</b><span>{pc((100 * end.ni) / end.rev, 1)} de las ventas</span></div>
      <div><small>Caja libre acumulada</small><b>{fmtUsd(run.rows.reduce((t, r) => t + r.fcf, 0))}</b><span>en cinco años</span></div>
      <div className={run.times ? (run.times >= 1 ? "good" : "bad") : ""}><small>Valor de la empresa entera</small><b>{run.times ? tx(run.times) : "No aplica"}</b><span>{run.times ? `${sg(run.cagr, 1)} anual, sin contar dividendos` : "sin utilidad no hay múltiplo que aplicar"}</span></div>
    </div>
    {run.short > 0 && <p className="ds-warn">Con estos supuestos se queda sin caja: le faltarían {fmtUsd(run.short)}. Tendría que endeudarse o emitir acciones, y eso no está en la cuenta.</p>}
    <details className="ds-more"><summary>Ver los estados proyectados y las reglas</summary><div className="ds-grid"><table><thead><tr><th scope="col">Supuesto</th><th scope="col">Hoy</th>{run.rows.map((r) => <th key={r.t} scope="col" className="guess">+{r.t}</th>)}</tr></thead><tbody>{["rev", "ni", "fcf", "div", "csti", "debt", "eq"].map((q) => <tr key={q}><th scope="row">{q === "div" ? "Dividendos y recompras" : LINE[q][1]}</th><td>{fmtUsd(q === "div" ? NaN : S.now[q])}</td>{run.rows.map((r) => <td key={r.t} className={"guess" + (r[q] < 0 ? " neg" : "")}>{fmtUsd(r[q])}</td>)}</tr>)}</tbody></table></div>
      <p>El crecimiento va en línea recta del primer al quinto año. Los márgenes viajan de los de hoy a los que eliges. La deuda no cambia. La caja sube con la caja libre que no se reparte y el patrimonio con la utilidad que no se reparte. El valor final es la utilidad del quinto año por el múltiplo, comparada con lo que hoy vale la empresa entera; no descuenta nuevas acciones ni impuestos.</p></details>
  </div>;
}

// ---------- analistas
function Street({ K }) {
  const { an, D, i, v } = K, cur = D.cur[i], [q, setQ] = useState(null), t = an.target, any = an.mark || t || an.targetUsd || ok(an.revFwd);
  if (!any) return <p className="ds-empty">La fuente no registra analistas que sigan a esta empresa. También es información: nadie ha publicado una estimación que puedas contrastar.</p>;
  const lo = t && Math.min(t.low, t.px) * 0.94, hi = t && Math.max(t.high, t.px) * 1.06, X = (x) => (100 * (x - lo)) / (hi - lo), done = an.done.filter((r) => ok(r[1]) && ok(r[2])).slice(-10), max = Math.max(...done.flatMap((r) => [Math.abs(r[1]), Math.abs(r[2])]), 1e-9), pick = done[clamp(q ?? done.length - 1, 0, done.length - 1)];
  const next = an.next.slice(0, 6);
  return <div className="ds-street">
    <div className="ds-pair">
      {an.mark && <section><h4>Qué recomiendan</h4><div className="ds-big">{an.label}</div><div className="ds-scale" role="img" aria-label={`Recomendación media ${nf(an.mark, 1)} en una escala de 1, compra clara, a 5, venta clara`}><i style={{ left: ((an.mark - 1) / 4) * 100 + "%" }} /><span>Compra clara</span><span>Mantener</span><span>Venta clara</span></div>
        {an.votes ? <><div className="ds-votes">{an.votes.filter((x) => x[1]).map(([l, n]) => <span key={l} style={{ flexGrow: n }} className={"v" + an.votes.findIndex((x) => x[0] === l)}><b>{n}</b>{l}</span>)}</div><p>{an.total} analistas en total.</p></> : <p>Media de {nf(an.mark, 1)} en una escala de 1 a 5. Cuanto más cerca de 1, más piden comprar.</p>}</section>}
      {t ? <section><h4>A qué precio la ven en doce meses</h4><div className={"ds-big " + (t.up >= 0 ? "good" : "bad")}>{sg(t.up)}</div><div className="ds-range" role="img" aria-label={`Objetivos entre ${money(t.low, cur)} y ${money(t.high, cur)}, medio ${money(t.avg, cur)}, precio ${money(t.px, cur)}`}><i style={{ left: X(t.low) + "%", right: 100 - X(t.high) + "%" }} /><b className="px" style={{ left: X(t.px) + "%" }}><span>Hoy {money(t.px, "")}</span></b><b className="avg" style={{ left: X(t.avg) + "%" }}><span>Media {money(t.avg, "")}</span></b></div><p>De {money(t.low, cur)} a {money(t.high, cur)}. {t.spread > 80 ? "Están muy lejos de ponerse de acuerdo: la media dice poco." : t.spread < 30 ? "Están bastante de acuerdo entre ellos." : "Hay un desacuerdo normal entre ellos."}</p></section>
        : an.targetUsd && <section><h4>Objetivo a doce meses</h4><div className="ds-big">${nf(an.targetUsd.avg, 2)}</div><p>De ${nf(an.targetUsd.low, 2)} a ${nf(an.targetUsd.high, 2)}, en dólares. La acción cotiza en {cur} y la fuente no confirma el cambio que usó, así que no lo comparo con el precio.</p></section>}
    </div>
    <section><h4>Qué esperan del próximo ejercicio</h4><div className="ds-out">
      {ok(an.revFwd) && <div><small>Ventas</small><b>{fmtUsd(an.revFwd)}</b><span>{ok(an.revG) ? `${sg(an.revG)} sobre los últimos doce meses` : ""}</span></div>}{ok(an.epsFwd) && <div><small>Utilidad por acción</small><b>${nf(an.epsFwd, 2)}</b><span>{ok(an.epsG) ? `${sg(an.epsG)} sobre los últimos doce meses` : "en dólares"}</span></div>}
      {ok(an.r90) && <div className={an.r90 > 0.5 ? "good" : an.r90 < -0.5 ? "bad" : ""}><small>Cambio en 90 días</small><b>{sg(an.r90, 1)}</b><span>en la utilidad que esperan</span></div>}{ok(an.up30) && ok(an.down30) && an.up30 + an.down30 > 0 && <div><small>En los últimos 30 días</small><b>{an.up30} suben, {an.down30} bajan</b><span>su estimación</span></div>}</div></section>
    {done.length >= 3 && <section><h4>¿Suele cumplir? {an.beats && `Igualó o superó lo esperado en ${an.beats.hit} de ${an.beats.of} trimestres`}</h4>
      <div className="ds-beats" onPointerLeave={() => setQ(null)}>{done.map((r, k) => { const y = (x) => 50 + (46 * x) / max; return <button key={r[0]} className={(r[1] >= r[2] ? "hit" : "miss") + (r === pick ? " on" : "")} onPointerEnter={() => setQ(k)} onClick={() => setQ(k)} aria-label={`${r[0]}: esperado ${r[2]}, real ${r[1]}`}><div><u style={{ bottom: y(r[2]) + "%" }} /><i style={{ bottom: y(r[1]) + "%" }} /></div><span>{r[0].slice(5).replace("Q", "T")} {r[0].slice(2, 4)}</span></button>; })}</div>
      <p><b>{pick[0].replace("-Q", ", trimestre ")}.</b> Esperaban {nf(pick[2], 2)} por acción y ganó {pick[1] < 0 ? "−" : ""}{nf(pick[1], 2)}. El aro es lo esperado; el punto, lo que pasó, en la moneda de sus cuentas.</p></section>}
    {next.length > 0 && <section><h4>Trimestre a trimestre, lo que viene</h4><div className="ds-grid"><table><thead><tr><th scope="col">Estimación</th>{next.map((r) => <th key={r[0]} className="guess" scope="col">{r[0].slice(5).replace("Q", "T")} {r[0].slice(2, 4)}</th>)}</tr></thead><tbody><tr><th scope="row">Utilidad por acción</th>{next.map((r) => <td key={r[0]} className="guess">{ok(r[2]) ? (r[2] < 0 ? "−" : "") + nf(r[2], 2) : "·"}</td>)}</tr></tbody></table></div></section>}
    <p className="ds-fine">Son opiniones agregadas por la fuente, sin los nombres de quienes las firman. Los objetivos de precio suelen pecar de optimistas. {an.when * 1000 > Date.now() && `Próximos resultados: ${new Date(an.when * 1000).toLocaleDateString("es", { day: "numeric", month: "long" })}, fecha estimada.`}</p>
  </div>;
}

// ---------- a favor, en contra y qué puede mejorar
function Point({ x, K, go }) {
  const [open, setOpen] = useState(false), S = K.S, [at, setAt] = useState(null), data = x.see ? S.cols.map((c, k) => ({ label: String(S.years[k]), x: c[x.see] })) : [], full = data.filter((d) => ok(d.x)).length >= 3, k = clamp(at ?? data.length - 1, 0, Math.max(0, data.length - 1)), sheet = x.see && STATEMENTS.find((s) => s.lines.some((l) => l[0] === x.see));
  return <li className={x.side + (open ? " open" : "")}><button aria-expanded={open} onClick={() => setOpen(!open)}><i style={{ "--k": x.k }} aria-hidden="true" /><b>{x.title}</b><span aria-hidden="true">{open ? "−" : "+"}</span></button><div className="ds-fold"><div><p>{x.why}</p>{open && full && <><div className="ds-read small"><small>{LINE[x.see][1]}, {data[k].label}</small><b>{show(x.see, data[k].x)}</b></div><Bars items={data} at={k} pick={setAt} fmt={(n) => show(x.see, n)} label={LINE[x.see][1]} /></>}{open && sheet && <button className="ds-link" onClick={() => go("books", { sheet: sheet.id, line: x.see })}>Verlo en sus estados</button>}</div></div></li>;
}
function Sides({ K, go }) {
  const { pros, cons, better } = K, w = (a) => a.reduce((s, x) => s + x.k, 0), a = w(pros), b = w(cons), tilt = clamp((b - a) * 1.3, -13, 13), top = Math.max(...better.map((x) => x.usd), 1);
  return <div className="ds-sides">
    <div className="ds-balance" style={{ "--t": tilt + "deg" }} role="img" aria-label={`${pros.length} puntos a favor y ${cons.length} en contra`}><div className="beam"><span>{pros.slice(0, 7).map((x) => <i key={x.id} style={{ "--k": x.k }} />)}<b>{pros.length} a favor</b></span><span>{cons.slice(0, 7).map((x) => <i key={x.id} style={{ "--k": x.k }} />)}<b>{cons.length} en contra</b></span></div><u /></div>
    <div className="ds-pair"><section><h4>Ventajas</h4>{pros.length ? <ul className="ds-points">{pros.map((x) => <Point key={x.id} x={x} K={K} go={go} />)}</ul> : <p className="ds-empty">Ninguna de las reglas encontró una ventaja con los datos disponibles.</p>}</section>
      <section><h4>Desventajas</h4>{cons.length ? <ul className="ds-points">{cons.map((x) => <Point key={x.id} x={x} K={K} go={go} />)}</ul> : <p className="ds-empty">Ninguna regla encontró una desventaja en las cifras. No significa que no las tenga: riesgos legales, de clientes o de tecnología no salen en estos datos.</p>}</section></div>
    <section><h4>Qué puede mejorar, y cuánto vale</h4>{better.length ? <ul className="ds-better">{better.map((x) => <li key={x.id}><div><b>{x.title}</b><p>{x.how} Hoy está en {pc(x.x, 1)}; {x.own ? `en ${x.own} llegó a` : "la empresa típica de su industria, en"} {pc(x.m, 1)}.</p></div><strong>{fmtUsd(x.usd)}<small>al año en {x.unit}</small></strong><i style={{ width: (100 * x.usd) / top + "%" }} /></li>)}</ul> : <p className="ds-empty">{K.bank ? "En una entidad financiera los márgenes no se comparan así." : "Está a la par o por encima de la empresa típica de su industria en todo lo que puedo medir."}</p>}
      <p className="ds-fine">Mide el tamaño de la brecha con sus ventas de hoy. No dice que vaya a cerrarla, y las cifras no se suman: unas contienen a otras.</p></section>
    <p className="ds-fine">Cada punto sale de una regla fija aplicada igual a todas las empresas. El tamaño de cada peso indica su importancia dentro de esas reglas, no una probabilidad.</p>
  </div>;
}

// ---------- moat: en cifras y en el negocio
function Pentagon({ moat, at, pick, mini }) {
  const R = 82, p = (k, r) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; return [110 + r * Math.cos(a), 104 + r * Math.sin(a)]; }, lv = (m) => ({ both: 1, words: 0.5, numbers: 0.5, none: 0.12 })[m.state], poly = (f) => moat.map((m, k) => p(k, f(m, k)).map((x) => x.toFixed(1)).join()).join(" ");
  return <svg className={"ds-penta" + (mini ? " mini" : "")} viewBox="0 0 220 208" role={mini ? "presentation" : "group"} aria-label={mini ? undefined : "Cinco fuentes de ventaja"}>{[1, 0.5].map((r) => <polygon key={r} className="web" points={poly(() => R * r)} />)}<polygon className="area" points={poly((m) => R * lv(m))} />{moat.map((m, k) => { const [x, y] = p(k, R * lv(m)); return <g key={m.id} className={k === at ? "on" : ""} onClick={mini ? undefined : () => pick(k)}><line className="web" x1="110" y1="104" x2={p(k, R)[0]} y2={p(k, R)[1]} />{!mini && <circle className="hit" cx={p(k, R)[0]} cy={p(k, R)[1]} r="24" />}<circle className="dot" cx={x} cy={y} r={k === at ? 8 : 5} /></g>; })}</svg>;
}
function Moat({ K, go, openCo }) {
  const { moat, nums, D, i } = K, [at, setAt] = useState(() => Math.max(0, moat.findIndex((m) => m.state === "both"))), m = moat[at], full = moat.filter((x) => x.state === "both").length, pass = nums.filter((x) => x.pass).length, rivals = useMemo(() => referenceGroup(D, i, "world").peers.slice(0, 5), [D, i]);
  return <div className="ds-moat">
    <section><h4>Moat en cifras</h4>{nums.length ? <><p className="ds-lead">Pasa <b>{pass} de {nums.length}</b> pruebas. Un moat de verdad se nota en los números durante años.</p><ul className="ds-tests">{nums.map((x) => { const top = Math.max(Math.abs(x.x), Math.abs(x.m), 1); return <li key={x.name} className={x.pass ? "pass" : ""}><b><i aria-hidden="true">{x.pass ? "✓" : "✕"}</i>{x.name}</b>{x.x != null && <div className="ds-duel" aria-hidden="true"><i style={{ width: (100 * Math.max(0, x.x)) / top + "%" }} /><u style={{ left: (100 * Math.max(0, x.m)) / top + "%" }} /></div>}<p>{x.text}</p></li>; })}</ul><p className="ds-fine">La raya marca a la empresa típica de su industria.</p></> : <p className="ds-empty">Faltan cifras para aplicar las pruebas.</p>}</section>
    <section><h4>Moat en el negocio</h4><p className="ds-lead">{full ? <>En <b>{full} de 5</b> fuentes posibles, lo que dice su descripción y lo que muestran sus cifras coinciden.</> : "En ninguna de las cinco fuentes coinciden a la vez su descripción y sus cifras."} Toca cada una.</p>
      <div className="ds-star"><Pentagon moat={moat} at={at} pick={setAt} /><div className="ds-names" role="group" aria-label="Fuentes de ventaja">{moat.map((x, k) => <button key={x.id} aria-pressed={k === at} className={x.state} onClick={() => setAt(k)}>{x.name}</button>)}</div></div>
      <div className="ds-source" key={m.id}><h5>{m.name}</h5><p>{m.what}</p><dl><dt>Resultado</dt><dd>{MOAT_STATES[m.state][0]}</dd><dt>Su descripción</dt><dd>{m.words.length ? <>menciona {m.words.map((w, k) => <React.Fragment key={w}>{k > 0 && ", "}<q lang="en">{w}</q></React.Fragment>)}</> : "no menciona nada de esto"}</dd><dt>Sus cifras</dt><dd>{m.trace ? `${m.trace.text} ${m.trace.ok ? "Encaja." : "No alcanza."}` : "sin datos para comprobarlo"}</dd><dt>Pregúntate</dt><dd>{m.ask}</dd></dl></div>
      <p className="ds-fine">Busco palabras concretas en la descripción de Yahoo Finance, en inglés, y una huella en los números. Es una pista para investigar, no una prueba de que el moat exista.</p></section>
    {rivals.length > 0 && <section className="wide"><h4>Quién podría cruzarlo</h4><div className="ds-rivals">{rivals.map((j) => <button key={j} onClick={() => openCo(j)}><b>{D.name[j]}</b><span>Margen bruto {pc(D.cols.gm?.[j])}, ventas {sg(D.cols.rev_g?.[j])}</span></button>)}</div><p className="ds-fine">Empresas de su industria con ventas parecidas. <button className="ds-link" onClick={() => go(null, { to: "bench-competition" })}>Ver toda la competencia</button></p></section>}
  </div>;
}
// las respuestas se quedan en este navegador, con el resto de lo personal
function Watch({ K }) {
  const sym = K.D.sym[K.i], mine = useInvestor().answers[sym] ?? {}, asks = K.ask, done = asks.filter(([t]) => mine[t]).length, [draft, setDraft] = useState({});
  const write = (t, x) => { setDraft((d) => ({ ...d, [t]: x })); setAnswer(sym, t, x); };
  return <div className="ds-watch"><p className="ds-lead">Las preguntas salen de sus propias cifras. Escribe lo que averigües: se guarda solo en este navegador. {done > 0 && <b>Llevas {done} de {asks.length}.</b>}</p>
    <ol>{asks.map(([t, q], k) => <li key={t} className={mine[t] ? "done" : ""}><label htmlFor={"dsn" + k}><b>{t}</b><span>{q}</span></label><textarea id={"dsn" + k} rows={3} value={draft[t] ?? mine[t] ?? ""} maxLength={1200} placeholder={t === "Próximos resultados" ? "Qué cifra vas a mirar ese día" : "Lo que encontraste y dónde"} onChange={(e) => write(t, e.target.value)} /></li>)}</ol></div>;
}

// ---------- resumen en la ficha
const Mini = {
  books: (K) => { const a = K.S.cols.slice(-9), hi = Math.max(...a.map((c) => c.rev || 0), 1); return a.length >= 3 ? <div className="dm-bars">{a.map((c, k) => <span key={k} style={{ "--n": k }}><i style={{ height: (100 * Math.max(0, c.rev || 0)) / hi + "%" }} /><u style={{ height: (100 * Math.max(0, c.ni || 0)) / hi + "%" }} /></span>)}</div> : <div className="dm-sheet">{["Resultados", "Balance", "Caja", "Patrimonio"].map((x) => <span key={x}>{x}</span>)}</div>; },
  future: (K) => { const r = K.sets.map((s) => project(K.S, s.s, K.mcap)).filter((x) => x?.times), hi = Math.max(1.6, ...r.map((x) => x.times)), y = (x) => 92 - (84 * x) / hi; return <svg viewBox="0 0 200 100" preserveAspectRatio="none">{r.map((x, k) => <path key={k} pathLength="1" d={`M0 ${y(1)} Q 110 ${y(1 + (x.times - 1) * 0.25)} 200 ${y(x.times)}`} />)}<line x1="0" x2="200" y1={y(1)} y2={y(1)} /></svg>; },
  street: (K) => (K.an.mark ? <div className="ds-scale mini"><i style={{ left: ((K.an.mark - 1) / 4) * 100 + "%" }} /></div> : <div className="dm-none">?</div>),
  sides: (K) => { const w = (a) => a.reduce((s, x) => s + x.k, 0); return <div className="ds-balance mini" style={{ "--t": clamp((w(K.cons) - w(K.pros)) * 1.3, -13, 13) + "deg" }}><div className="beam"><span>{K.pros.slice(0, 6).map((x) => <i key={x.id} style={{ "--k": x.k }} />)}</span><span>{K.cons.slice(0, 6).map((x) => <i key={x.id} style={{ "--k": x.k }} />)}</span></div><u /></div>; },
  moat: (K) => <Pentagon moat={K.moat} mini />,
  watch: (K) => (K.an.when * 1000 > Date.now() ? <time className="dm-date"><b>{new Date(K.an.when * 1000).getDate()}</b>{new Date(K.an.when * 1000).toLocaleDateString("es", { month: "long" })}</time> : <div className="dm-none">?</div>),
};
function gist(id, K) {
  const { S, an, pros, cons, moat, nums, ask } = K, r = S.at("rev"), f = r.findIndex(ok);
  if (id === "books") return f >= 0 && S.cols.length > 2 ? [`De ${fmtUsd(r[f])} a ${fmtUsd(S.now.rev)} en ventas`, `${S.years.length} ejercicios, cuatro estados y cada línea explicada.`] : ["Último periodo disponible", "Cuatro estados, línea por línea."];
  if (id === "future") { const t = K.sets.map((s) => project(S, s.s, K.mcap)?.times).filter(ok); return t.length > 1 ? [`Entre ${tx(Math.min(...t))} y ${tx(Math.max(...t))} su valor de hoy`, "Según el supuesto que creas. Muévelos tú."] : [K.bank ? "Una entidad financiera se lee distinto" : "Parte de sus estados de hoy", K.bank ? "Aquí se explica por qué." : "Mueve seis supuestos y mira qué sale."]; }
  if (id === "street") return an.label ? [`Recomiendan: ${an.label.toLowerCase()}`, an.target ? `Esperan ${sg(an.target.up)} en doce meses.` : ok(an.revG) ? `Esperan ventas ${sg(an.revG)}.` : "Consenso y sus límites."] : ["Nadie la sigue", "Sin consenso publicado."];
  if (id === "sides") return [`${pros.length} a favor, ${cons.length} en contra`, cons[0] ? `Lo que más pesa en contra: ${cons[0].title.toLowerCase()}.` : pros[0] ? `Lo que más pesa: ${pros[0].title.toLowerCase()}.` : "Pocas cifras para juzgar."];
  if (id === "moat") { const b = moat.filter((m) => m.state === "both"); return [nums.length ? `Pasa ${nums.filter((x) => x.pass).length} de ${nums.length} pruebas` : "Sin cifras suficientes", b.length ? `En el negocio: ${b.map((m) => m.name.toLowerCase()).join(" y ")}.` : "Sin una fuente clara en su descripción."]; }
  return [an.when * 1000 > Date.now() ? "Próximos resultados" : "Lo que falta por responder", ask.find(([t]) => t !== "Próximos resultados")?.[1] ?? "Preguntas hechas a su medida."];
}
export default function Dossier({ K, D, i, open, onOpen, close, openCo, css, scrollTo }) {
  return <section className="ds" id="dossier" aria-label="A fondo"><header><h3>{D.name[i]}, a fondo</h3><p>Seis piezas. Aquí ves lo esencial; toca una y se abre entera.</p></header>
    <div className="ds-tiles">{PANELS.map(([id, l]) => { const [a, b] = K ? gist(id, K) : ["Preparando", "Reuniendo sus datos."]; return <button key={id} className={"ds-tile live t-" + id + (K ? " on" : "")} disabled={!K} onClick={() => onOpen(id)}><small>{l}</small><div className="dm" aria-hidden="true">{K && Mini[id](K)}</div><b>{a}</b><span>{b}</span></button>; })}</div>
    {K && open && <Layer K={K} D={D} i={i} open={open} onOpen={onOpen} close={close} openCo={openCo} css={css} scrollTo={scrollTo} />}
  </section>;
}
function Layer({ K, D, i, open, onOpen, close, openCo, css, scrollTo }) {
  const ref = useRef(null), body = useRef(null), tabs = useRef(null), at = open.id;
  useEffect(() => { const d = ref.current, back = document.activeElement; d.showModal(); return () => { d.close(); back?.focus?.({ preventScroll: true }); }; }, []);
  useEffect(() => { body.current.scrollTop = 0; const n = tabs.current, b = n.querySelector("[aria-selected=true]"); if (b) n.scrollTo({ left: b.offsetLeft - n.offsetLeft - n.clientWidth / 2 + b.offsetWidth / 2, behavior: "smooth" }); }, [at]);
  const go = (id, more) => { if (id) onOpen(id, more); else { close(); scrollTo?.(more.to); } }, P = { books: Books, future: Future, street: Street, sides: Sides, moat: Moat, watch: Watch }[at];
  const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && e.target.role === "tab") { const k = PANELS.findIndex((p) => p[0] === at), n = PANELS[(k + (e.key === "ArrowRight" ? 1 : PANELS.length - 1)) % PANELS.length][0]; onOpen(n); requestAnimationFrame(() => tabs.current?.querySelector("[aria-selected=true]")?.focus()); } };
  return <dialog className="ds-layer" ref={ref} style={css} aria-label={`${D.name[i]} a fondo`} onKeyDown={key} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); close(); }}>
    <header><b className="ds-tick">{D.ticker[i]}</b><div className="ds-tabs" role="tablist" ref={tabs}>{PANELS.map(([id, l]) => <button key={id} role="tab" id={"dst-" + id} aria-selected={id === at} aria-controls="ds-body" tabIndex={id === at ? 0 : -1} onClick={() => onOpen(id)}>{l}</button>)}</div><button className="btn" onClick={close}>Cerrar</button></header>
    <div className="ds-body" id="ds-body" role="tabpanel" aria-labelledby={"dst-" + at} ref={body}><div key={at} className="ds-in"><h3>{PANELS.find((p) => p[0] === at)[1]} <span>de {D.name[i]}</span></h3><P K={K} go={go} start={open.more} openCo={(j) => { close(); openCo(j); }} /></div></div>
  </dialog>;
}
