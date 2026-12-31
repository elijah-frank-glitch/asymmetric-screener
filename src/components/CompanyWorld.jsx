import { callOf } from "../format.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import "./company-world.css";
import World, { Stamp } from "../world/World.jsx";
import { LEGEND, KINDS, identityOf, lender } from "../world/identity.js";
import { industryMedian } from "../search/run.js";
import { referenceGroup } from "../benchmark.js";
import { timeline } from "../annual.js";
import { loadYears } from "../data.js";
import { fmtUsd, fmtX } from "../format.js";

// Portada viva de una empresa. La lógica es la misma para todas; el mundo, el titular, la composición y los colores salen de sus datos.
const ok = Number.isFinite, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const n1 = (x, d = 0) => Math.abs(x).toLocaleString("es", { maximumFractionDigits: d, useGrouping: "always" }), pc = (x, d = 0) => (x < 0 ? "−" : "") + n1(x, d) + " %", times = (x) => n1(x, x < 10 ? 1 : 0) + " veces";
const SERIES = [
  { id: "rev", label: "Ventas", val: (r) => r.rev, show: (r) => fmtUsd(r.rev), sub: (r) => (ok(r.g) ? (r.g >= 0 ? "+" : "−") + n1(r.g) + " % en ese año" : "primer año") },
  { id: "gm", label: "Margen bruto", val: (r) => r.gm, show: (r) => pc(r.gm), sub: () => "de cada venta" },
  { id: "ni", label: "Utilidad", val: (r) => r.ni, show: (r) => fmtUsd(r.ni), sub: (r) => (ok(r.nm) ? pc(r.nm) + " de las ventas" : "") },
  { id: "fcf", label: "Caja libre", val: (r) => r.fcf, show: (r) => fmtUsd(r.fcf), sub: (r) => (ok(r.fm) ? pc(r.fm) + " de las ventas" : "") },
  { id: "debt", label: "Deuda", val: (r) => r.debt, show: (r) => fmtUsd(r.debt), sub: (r) => (r.fcf > 0 ? times(r.debt / r.fcf) + " su caja libre" : "sin caja para pagarla") },
];
const LENS = { growth: "rev", cash: "fcf", debt: "debt", price: "rev" };
// un símbolo solo numérico (Asia) no le dice nada a nadie: se muestra el nombre corto
function tale(id, rows, at) {
  const s = SERIES.find((x) => x.id === id), a = rows.filter((r) => ok(s.val(r))), f = a[0], l = a.at(-1); if (a.length < 2) return ""; const up = rows.filter((r) => ok(r.g)), yes = a.filter((r) => s.val(r) > 0).length, sum = (k) => a.reduce((t, r) => t + (ok(r[k]) ? r[k] : 0), 0);
  if (id === "rev") return `De ${fmtUsd(f.rev)} en ${f.year} a ${fmtUsd(l.rev)} en ${l.year}${l.rev > f.rev ? `, ${times(l.rev / f.rev)} más grande` : ""}. Creció en ${up.filter((r) => r.g > 0).length} de ${up.length} años.`;
  if (id === "gm") { const v = a.map((r) => r.gm), lo = Math.min(...v), hi = Math.max(...v); return `Se movió entre ${pc(lo)} y ${pc(hi)}. ${hi - lo <= 6 ? "Un margen así de estable suele indicar que puede defender su precio." : l.gm > f.gm ? "Hoy se queda con más de cada venta que al principio." : "Hoy se queda con menos de cada venta que al principio."}`; }
  if (id === "ni") return `Ganó dinero en ${yes} de ${a.length} años. ${sum("ni") >= 0 ? "En total ganó " : "En total perdió "}${fmtUsd(Math.abs(sum("ni")))}.`;
  if (id === "fcf") { const e = sum("ni"), c = sum("fcf"); return `Generó caja en ${yes} de ${a.length} años.${e > 0 && c > 0 ? ` Por cada dólar de utilidad entraron ${n1((100 * c) / e)} centavos de caja.` : ""}`; }
  const r = rows[at]; return !(r.debt > 0) ? `En ${r.year} no reportó deuda.` : r.fcf > 0 ? `Con toda la caja libre de ${r.year}, pagar la deuda de ese año tomaría ${n1(r.debt / r.fcf, 1)} años.` : `En ${r.year} no generó caja con la que pagarla.`;
}

function Ribbon({ rows, s, k, pick }) {
  const ref = useRef(null), vals = rows.map(s.val), hi = Math.max(0, ...vals.filter(ok)), lo = Math.min(0, ...vals.filter(ok)), span = hi - lo || 1, zero = (100 * -lo) / span, r = rows[k];
  const at = (e) => { const b = ref.current.getBoundingClientRect(); pick(clamp(Math.floor(((e.clientX - b.left) / b.width) * rows.length), 0, rows.length - 1)); };
  const key = (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); pick(clamp(k + d, 0, rows.length - 1)); } else if (e.key === "Home") pick(0); else if (e.key === "End") pick(rows.length - 1); };
  return (
    <div className="cw-ribbon" ref={ref} role="slider" tabIndex={0} aria-label="Año" aria-valuemin={rows[0].year} aria-valuemax={rows.at(-1).year} aria-valuenow={r.year} aria-valuetext={`${r.year}, ${s.label}: ${ok(s.val(r)) ? s.show(r) : "sin dato"}`}
      onKeyDown={key} onPointerDown={(e) => { ref.current.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.buttons || e.pointerType === "mouse") at(e); }}>
      {rows.map((x, j) => { const v = vals[j]; return <div key={x.year} className={"cw-year" + (j === k ? " on" : "") + (j > k ? " later" : "")}><div className="cw-col">{ok(v) ? <i className={v < 0 ? "neg" : ""} style={{ bottom: (v < 0 ? zero - (100 * -v) / span : zero) + "%", height: Math.max(1.5, (100 * Math.abs(v)) / span) + "%" }} /> : <u>sin dato</u>}</div><span>{x.year}</span></div>; })}
    </div>
  );
}

const TRAIT = { Aire: ["gm", (x) => pc(x) + " hoy"], Anillos: ["net_cash_pct", (x) => (x > 3 ? `caja neta de ${pc(x)} de su precio` : "no tiene: debe más de lo que guarda, o casi")], Grietas: ["nd_ebitda", (x) => (x > 0 ? `debe ${n1(x, 1)} años de EBITDA` : "ninguna: no tiene deuda neta")], "Luces en la noche": ["roic", (x) => `ROIC de ${pc(x)}`], Nubes: ["beta", (x) => `beta de ${n1(x, 2)}`], Giro: ["rev_g", (x) => `ventas ${x >= 0 ? "+" : ""}${pc(x)} en un año`] };

export default function CompanyWorld({ D, meta, i, co, ev, H, id, chips, quote, actions, onOpen }) {
  const [raw, setRaw] = useState(undefined), [k, setK] = useState(-1), [lens, setLens] = useState(null), [future, setFuture] = useState(false), [legend, setLegend] = useState(false), [calm, setCalm] = useState(false), run = useRef(0), root = useRef(null), sky = useRef(null);
  useEffect(() => { let on = true; loadYears(i).then((r) => on && setRaw(r)).catch(() => on && setRaw(null)); return () => { on = false; clearInterval(run.current); }; }, [i]);
  const bank = lender(D, i), usd = raw && co?.vals?.revenue_fy > 0 && raw[1]?.[0] > 0 ? co.vals.revenue_fy / raw[1][0] : null;
  const rows = useMemo(() => (usd ? timeline(raw, usd) : []), [raw, usd]), many = rows.length >= 3, at = clamp(k < 0 ? rows.length - 1 : k, 0, Math.max(0, rows.length - 1)), row = rows[at], best = rows.length ? Math.max(...rows.map((r) => r.rev)) : 1;
  const play = () => { clearInterval(run.current); setFuture(false); let n = 0; setK(0); run.current = setInterval(() => { n++; setK(n); if (n >= rows.length - 1) clearInterval(run.current); }, 2600 / rows.length); };
  // al entrar, su historia pasa una vez ante el lector; cualquier gesto la detiene
  useEffect(() => { if (many && !still()) play(); }, [many]);
  const pick = (j) => { clearInterval(run.current); setFuture(false); setK(j); };
  const series = SERIES.filter((s) => (!bank || s.id === "rev" || s.id === "ni") && rows.filter((r) => ok(s.val(r))).length >= 2), cur = series.find((s) => s.id === (lens ?? LENS[id.catch.lens])) ?? series[0];
  const peers = useMemo(() => referenceGroup(D, i, "world").peers.slice(0, 4).map((j) => ({ j, look: identityOf(D, j).look })), [D, i]);
  const past = many && at < rows.length - 1, g = row && ok(row.g) ? row.g : id.v("rev_g"), look = row && ok(row.gm) ? { ...id.look, atm: clamp(row.gm / 85, 0.06, 1) } : id.look;
  const fan = ev ? [["Alcista", ev.bull], ["Base", ev.base], ["Bajista", ev.bear]].filter((x) => ok(x[1]) && x[1] > 0) : [], top = Math.sqrt(Math.max(1, ...fan.map((x) => x[1]))), size = future ? 1 / top : row ? Math.max(0.16, Math.sqrt(row.rev / best)) : 1;
  const drift = (e) => { if (e.pointerType === "touch" || still() || calm) return; const b = root.current.getBoundingClientRect(); root.current.style.setProperty("--mx", ((e.clientX - b.left) / b.width - 0.5).toFixed(3)); root.current.style.setProperty("--my", ((e.clientY - b.top) / b.height - 0.5).toFixed(3)); };
  useEffect(() => {
    const c = sky.current, x = c.getContext("2d"), draw = () => { const w = (c.width = c.clientWidth), h = (c.height = c.clientHeight); let s = Math.floor(id.look.seed * 9973) || 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let n = 0; n < 190; n++) { x.globalAlpha = 0.12 + 0.6 * r() ** 3; x.fillStyle = "#dfe9f2"; const q = r() > 0.94 ? 2 : 1; x.fillRect(r() * w, r() * h, q, q); } }, o = new ResizeObserver(draw); o.observe(c); return () => o.disconnect();
  }, [id.look.seed]);
  return (
    <section ref={root} className={`cw st-${id.story.stage}${future ? " future" : ""}${calm ? " calm" : ""}`} id="world" onPointerMove={drift} aria-label={"El mundo de " + D.name[i]}>
      <canvas className="cw-sky" ref={sky} aria-hidden="true" />
      <div className="cw-world"><World look={look} scale={size} fill={0.2} sun={id.story.stage === "eclipse" ? [0.74, 0.34, -0.36] : undefined} speed={calm ? 0 : 0.08 + clamp((g || 0) / 130, -0.05, 0.5)} label={`Representación de ${D.name[i]}: ${KINDS[id.look.kind]}. ${row ? `Tamaño según sus ventas de ${row.year}.` : ""}`} />
        {future && fan.map(([l, m], q) => <span key={l} className={"cw-orbit o" + q} style={{ "--d": Math.sqrt(m) / top }}><b>{l} {fmtX(m)}</b></span>)}</div>
      <div className="cw-peers" aria-label="Empresas vecinas">{peers.map(({ j, look: l }, q) => <button key={j} className={"p" + q} onClick={() => onOpen(j)} title={`${D.name[j]}: misma industria, tamaño parecido`}><Stamp look={l} size={Math.round((q % 2 ? 58 : 74) * (l.ring ? 1.5 : 1))} fill={l.ring ? 0.225 : 0.34} /><span>{callOf(D, j)}</span></button>)}</div>
      <div className="cw-say"><p className="cw-kind">{id.story.label}</p><h2 className={co ? "on" : ""}>{co ? id.catch.title : D.name[i]}</h2><p className="cw-note">{co ? id.catch.note : ""}</p>{quote}{chips}<div className="cw-do">{actions}</div></div>
      <div className="cw-deck">
        {many && cur ? <>
          <div className="cw-reads" role="group" aria-label="Qué quieres mirar">{series.map((s) => <button key={s.id} aria-pressed={!future && s.id === cur.id} onClick={() => { setLens(s.id); setFuture(false); }}><small>{s.label}</small><b>{ok(s.val(row)) ? s.show(row) : "sin dato"}</b><em>{ok(s.val(row)) ? s.sub(row) : ""}</em></button>)}</div>
          {future ? <div className="cw-future"><p><b>Esto es un supuesto, no historia.</b> El planeta es un dólar puesto hoy. Los círculos son lo que valdría en {H} años en cada escenario del modelo, y también puede perderse casi todo ({Math.round(100 * ev.probs.ruin)} % de probabilidad supuesta).</p></div> : <Ribbon rows={rows} s={cur} k={at} pick={pick} />}
          <div className="cw-tale"><strong>{future ? `Dentro de ${H} años` : row.year}</strong><p>{future ? "En la sección Tu escenario puedes cambiar cada supuesto." : tale(cur.id, rows, at)}</p><div><button onClick={play}>{past ? "Seguir hasta hoy" : "Repetir su historia"}</button>{fan.length > 0 && <button aria-pressed={future} onClick={() => { clearInterval(run.current); setFuture(!future); }}>{future ? "Volver a los datos" : "Ver futuros posibles"}</button>}<button aria-expanded={legend} onClick={() => setLegend(!legend)}>Cómo leer este mundo</button><button aria-pressed={calm} onClick={() => setCalm(!calm)}>{calm ? "Mover" : "Pausar"}</button></div></div>
        </> : <div className="cw-tale"><p>{raw === undefined || !co ? "Buscando su historia anual." : "La fuente no publica una historia anual comparable de esta empresa. Su mundo muestra solo el último dato."}</p><div>{fan.length > 0 && <button aria-pressed={future} onClick={() => setFuture(!future)}>{future ? "Volver a los datos" : "Ver futuros posibles"}</button>}<button aria-expanded={legend} onClick={() => setLegend(!legend)}>Cómo leer este mundo</button></div></div>}
      </div>
      {legend && <aside className="cw-legend" aria-label="Cómo leer este mundo"><header><h3>Cada rasgo es un dato</h3><button onClick={() => setLegend(false)} aria-label="Cerrar">✕</button></header><dl>{LEGEND.map(([t, why]) => { const q = TRAIT[t], x = q && id.v(q[0]); return <div key={t}><dt>{t}</dt><dd>{why}. <b>{q ? (t === "Grietas" && id.look.crack === 0 && !(x > 0) ? "ninguna" : ok(x) ? q[1](x) : "sin dato, por eso no se dibuja") : t === "Tamaño" ? (row ? `${fmtUsd(row.rev)} en ${row.year}` : "sin historia") : `${meta.industryEs[D.industry[i]]}: ${KINDS[id.look.kind]}`}</b></dd></div>; })}</dl><p>Al mover el año cambian tamaño, aire y giro. Los demás rasgos solo se conocen al día de hoy. Las cifras de años pasados están convertidas a dólares con el cambio actual, para que comparen el negocio y no la moneda.</p></aside>}
    </section>
  );
}

// ---------- De cada dólar que vende: cien centavos que se reparten paso a paso
export function DollarFlow({ D, i, v }) {
  const gm = v("gm"), om = v("om"), nm = v("nm"), root = useRef(null), [step, setStep] = useState(0), timer = useRef(0);
  const plan = useMemo(() => {
    if (!ok(nm) || Math.abs(nm) > 150) return null; const c = Math.round, left = c(nm); if (left > 100) return null;
    const list = [], hasG = ok(gm) && gm >= 0 && gm <= 100, hasO = hasG && ok(om) && om <= gm && om >= nm;
    if (hasG) list.push(["Producir", "Hacer o comprar lo que vende.", 100 - c(gm)]); if (hasO) { list.push(["Operar", "Sueldos, tecnología, publicidad y oficinas.", c(gm) - c(om)]); list.push(["Intereses e impuestos", "Bancos, Estado y otras partidas.", c(om) - left]); } else list.push([hasG ? "Todo lo demás" : "Todos sus costos", hasG ? "Operar, intereses e impuestos." : "La fuente no los separa.", (hasG ? c(gm) : 100) - left]);
    if (list.some((x) => x[2] < 0)) return null; return { list: list.filter((x) => x[2] > 0), left };
  }, [gm, om, nm]);
  const last = plan ? plan.list.length : 0;
  useEffect(() => { if (!plan) return; if (still()) return setStep(last); const see = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; see.disconnect(); let n = 0; timer.current = setInterval(() => { n++; setStep(n); if (n >= last) clearInterval(timer.current); }, 1000); }, { threshold: 0.45 }); see.observe(root.current); return () => { see.disconnect(); clearInterval(timer.current); }; }, [plan, last]);
  if (!plan) return null;
  const go = (n) => { clearInterval(timer.current); setStep(n); }, piles = [...plan.list, [plan.left >= 0 ? "Le queda" : "Pone de su bolsillo", plan.left >= 0 ? "Utilidad neta: esto sí es de los dueños." : "Lo que gasta de más sale de su caja, deuda o acciones nuevas.", Math.abs(plan.left)]], cols = piles.length;
  // el montón de partida está ordenado: arriba lo que se gasta primero, abajo lo que queda. En pérdidas, los últimos gastos no tienen venta que los pague: van en rojo.
  const coins = []; plan.list.forEach(([, , n], p) => { for (let q = 0; q < n; q++) coins.push([p, q]); }); for (let q = 0; q < plan.left; q++) coins.push([cols - 1, q]);
  const mid = industryMedian(D, "nm", D.industry[i]);
  return (
    <section className="ov-card flow" ref={root} id="ov-dollar"><div className="hm-head"><h3>{plan.left >= 0 ? `De cada dólar que vende, le quedan ${plan.left} centavos` : `Por cada dólar que vende, pierde ${-plan.left} centavos`}</h3><div className="flow-steps" role="group" aria-label="Paso"><button disabled={step <= 0} onClick={() => go(step - 1)}>Atrás</button><button disabled={step >= last} onClick={() => go(step + 1)}>Siguiente paso</button><button onClick={() => go(0)}>Empezar</button></div></div>
      <p className="ov-sub" aria-live="polite">{step === 0 ? "Un cliente paga un dólar. Son estos cien centavos." : <><b>{piles[step - 1][0]}: {piles[step - 1][2]} centavos.</b> {piles[step - 1][1]}{step === last ? ` ${plan.left >= 0 ? `Le quedan ${plan.left}.` : `Faltan ${-plan.left}.`}` : ""}</>}{step === last && ok(mid) && ` En la empresa típica de su industria ${mid >= 0 ? "quedan" : "faltan"} ${n1(mid)}.`}</p>
      <div className="flow-stage" style={{ "--n": cols }} role="img" aria-label={piles.map((p) => `${p[0]}: ${p[2]} centavos`).join(", ")}>
        {coins.map(([p, q], n) => { const set = p < step, pos = set ? q : 99 - n, red = n >= 100; return <i key={n} className={(red ? "red" : p === cols - 1 ? "keep" : "") + (red && !set ? " off" : "")} style={{ "--c": set ? p : cols - 1, "--x": pos % 10, "--y": Math.floor(pos / 10), transitionDelay: (set ? q : 0) * 7 + "ms" }} />; })}
        {piles.map((p, n) => <button key={p[0]} className={"flow-pile" + (n < step || (n === cols - 1 && step === last) ? " on" : "")} style={{ "--c": n }} onClick={() => go(Math.min(last, n + 1))}><b>{n < step || (n === cols - 1 && step === last) ? (n === cols - 1 && plan.left < 0 ? "−" : "") + p[2] : n === cols - 1 ? Math.max(0, 100 - plan.list.slice(0, step).reduce((s, x) => s + x[2], 0)) : ""}</b><span>{n === cols - 1 && step < last ? "Todavía suyo" : p[0]}</span></button>)}
      </div>
      <p className="ov-fine">Últimos doce meses, redondeado a centavos. Es contabilidad: la caja que entra puede ser distinta y se explica más abajo.</p>
    </section>
  );
}

// Las tarjetas entran cuando se llega a ellas y sus barras crecen entonces; lo que se carga después también cuenta.
export function useReveal(ref, on = true) {
  useEffect(() => {
    const box = ref.current; if (!on || !box || still() || !("IntersectionObserver" in window)) return; const what = ".ov-card,.box,.cards,.kpis,.tcards,.research-summary,.ql-divider", mine = box.closest("dialog"); // lo que está en otra ventana lo anima esa ventana
    const see = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); see.unobserve(e.target); } }, { root: box, rootMargin: "0px 0px 14% 0px" }), scan = () => { for (const el of box.querySelectorAll(what)) if (!el.dataset.rv && el.closest("dialog") === mine) { el.dataset.rv = "1"; el.classList.add("rv"); see.observe(el); } }; scan();
    const mo = new MutationObserver(scan); mo.observe(box, { childList: true, subtree: true }); return () => { see.disconnect(); mo.disconnect(); for (const el of box.querySelectorAll(".rv:not(.in)")) el.classList.add("in"); };
  }, [on]);
}
