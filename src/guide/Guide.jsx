import React, { useMemo, useState } from "react";
import "./guide.css";
import { readView, saveView } from "../vista/prefs.js";
import { getRank } from "../engine.js";

// Cada sección se explica con algo que se puede mover, desde la idea más simple hasta la que se usa abajo.
// Las cifras son las mismas que alimentan la sección; cuando algo es un ejemplo inventado, lo dice.
const ok = Number.isFinite, nf = (x, d = 0) => x.toLocaleString("es", { maximumFractionDigits: d, useGrouping: "always" }), pct = (x, d = 0) => nf(100 * x, d) + " %", usd = (x) => "$" + nf(Math.round(x));
export default function Guide({ id, title, steps, first = true }) {
  const [open, setOpen] = useState(() => readView("guide." + id, first)), [at, setAt] = useState(0), s = steps[at], flip = () => { saveView("guide." + id, !open); setOpen(!open); };
  if (!open) return <button className="gd-closed" onClick={flip}><b>{title}</b><span>Ver la explicación paso a paso</span></button>;
  return (
    <section className="gd" aria-label={title}>
      <div className="gd-text"><h3>{title}</h3>
        <div className="gd-steps" role="group" aria-label="Pasos">{steps.map((x, k) => <button key={x.name} aria-current={k === at ? "step" : undefined} className={k < at ? "past" : ""} onClick={() => setAt(k)}><i aria-hidden="true" />{x.name}</button>)}</div>
        <div className="gd-say" key={at} aria-live="polite">{s.say}</div>
        <div className="gd-nav">{at > 0 && <button className="btn small" onClick={() => setAt(at - 1)}>Atrás</button>}{at < steps.length - 1 ? <button className="btn small primary" onClick={() => setAt(at + 1)}>Siguiente: {steps[at + 1].name.toLowerCase()}</button> : <button className="btn small primary" onClick={flip}>Entendido, guardar la guía</button>}{at < steps.length - 1 && <button className="gd-skip" onClick={flip}>Ocultar</button>}</div>
      </div>
      <div className="gd-scene">{s.view}</div>
    </section>
  );
}
const Slide = ({ label, value, show, ...p }) => <label className="gd-slide"><span>{label}</span><input type="range" value={value} {...p} /><b>{show}</b></label>;

// ---------- cien empresas
function Hundred({ groups }) {
  return <div className="gd-hundreds">{groups.map((g) => { const win = Math.round(100 * g.win), lose = Math.round(100 * g.lose); return <figure key={g.name}><div className="gd-dots" role="img" aria-label={`${g.name}: ${win} de cada cien lo lograron${g.lose != null ? `, ${lose} perdieron` : ""}`}>{Array.from({ length: 100 }, (_, k) => <i key={k} className={g.off ? "" : k < win ? "win" : k >= 100 - lose ? "lose" : "mid"} style={{ transitionDelay: k * 6 + "ms" }} />)}</div><figcaption><b>{g.name}</b>{!g.off && <span><u className="win" />{win} llegaron a la meta</span>}{!g.off && <span><u className="lose" />{lose} terminaron perdiendo</span>}</figcaption></figure>; })}</div>;
}
export function ChanceGuide({ study, h, j, goal, dur }) {
  const t = study?.results?.["US-all-" + h], r = t?.reliability?.[j], lose = t?.reliability?.[3], top = t?.scores?.["ml" + goal]; if (!r || !lose || !top) return null;
  const all = { name: `Todas las observaciones (${nf(r.n)})`, win: r.actual, lose: lose.actual }, best = { name: "Las veinte que eligió el modelo", win: top.hits[j], lose: top.hits[3] }, up = best.win - all.win;
  return <Guide id="ml" title="¿Qué significa una probabilidad aquí?" steps={[
    { name: "Junta cien", say: <p>Nadie sabe qué hará una empresa. Pero si juntas cien parecidas y esperas {dur}, algunas llegarán a tu meta y otras perderán. Cada punto es una de ellas.</p>, view: <Hundred groups={[{ ...all, name: "Cien empresas, antes de saber", off: true }]} /> },
    { name: "Cuenta qué pasó", say: <p>En el historial de EE. UU., <b>{Math.round(100 * r.actual)} de cada cien</b> llegaron a {goal}× en {dur} y {Math.round(100 * lose.actual)} terminaron valiendo menos. Eso es una probabilidad: contar, no adivinar. Cambia la meta o el plazo arriba y vuelve a mirar.</p>, view: <Hundred groups={[all]} /> },
    { name: "Compara con el modelo", say: <p>De las que el modelo eligió, llegaron <b>{Math.round(100 * best.win)} de cada cien</b>. {up > 0.02 ? "Acertó más que elegir al azar entre todas." : up < -0.02 ? "Aquí acertó menos que elegir al azar entre todas, y conviene que lo sepas antes de usarlo." : "Es casi lo mismo que elegir al azar entre todas."} Por eso abajo cada cifra ya viene corregida con lo que ocurrió.</p>, view: <Hundred groups={[all, best]} /> },
  ]} />;
}

// ---------- viajar a un año pasado
export function PastGuide({ pit }) {
  const [h, setH] = useState(3), [k, setK] = useState(0), d = pit?.byHorizon?.[h], ps = d?.periods ?? [], p = ps[Math.min(k, ps.length - 1)]; if (!p) return null;
  const a = 1000 * p.learned.m, b = 1000 * p.spy, top = Math.max(1000, ...ps.flatMap((x) => [1000 * x.learned.m, 1000 * x.spy])), won = ps.filter((x) => x.learned.m > x.spy).length, tie = Math.abs(a - b) < 10;
  const pick = <><div className="gd-pick" role="group" aria-label="Cuánto esperas">{[1, 3, 5].map((x) => <button key={x} aria-pressed={x === h} onClick={() => { setH(x); setK(0); }}>{x === 1 ? "un año" : x + " años"}</button>)}</div><Slide label="Compras en abril de" min={0} max={ps.length - 1} step={1} value={Math.min(k, ps.length - 1)} show={p.year} aria-valuetext={String(p.year)} onChange={(e) => setK(+e.target.value)} /></>;
  const tubes = (list) => <div className="gd-tubes">{list.map(([n, x, c]) => <div key={n}><b>{usd(x)}</b><div><i className={c} style={{ height: (100 * x) / top + "%" }} /><u style={{ bottom: 100000 / top + "%" }} /></div><span>{n}</span></div>)}</div>;
  return <Guide id="backtest" title="¿Y si hubieras usado estas reglas hace años?" steps={[
    { name: "Viaja a un año", say: <><p>Muévete a un año pasado y pon mil dólares. El modelo solo puede usar lo que se sabía ese día; lo que vino después está tapado.</p>{pick}</>, view: tubes([["Tus mil dólares, el día de la compra", 1000, "base"]]) },
    { name: "Compara con el mercado", say: <><p>{h === 1 ? "Un año" : `${h} años`} después, las reglas dejaron <b>{usd(a)}</b>. Comprar las quinientas grandes de EE. UU. sin pensar habría dejado <b>{usd(b)}</b>. {tie ? "Fue casi igual." : a > b ? "Esa vez ganaron las reglas." : "Esa vez ganó no hacer nada especial."}</p>{pick}</>, view: tubes([["Reglas del modelo", a, "own"], ["Todo el mercado", b, "base"]]) },
    { name: "Repite todos los años", say: <><p>Un año bueno puede ser suerte. Repetido desde {ps[0].year}, las reglas ganaron al mercado en <b>{won} de {ps.length}</b> fechas. {won * 2 > ps.length ? "Más de la mitad, con pocas fechas todavía para estar seguros." : "No es una ventaja demostrada, y por eso se muestra entero."}</p>{pick}</>, view: <div className="gd-years">{ps.map((x, n) => { const g = x.learned.m - x.spy, m = Math.max(...ps.map((y) => Math.abs(y.learned.m - y.spy))) || 1; return <button key={x.year} aria-pressed={n === k} onClick={() => setK(n)} title={`${x.year}: reglas ${usd(1000 * x.learned.m)}, mercado ${usd(1000 * x.spy)}`}><span className="gd-half">{g >= 0 && <i className="own" style={{ height: (100 * g) / m + "%" }} />}</span><span className="gd-half dn">{g < 0 && <i className="lose" style={{ height: (-100 * g) / m + "%" }} />}</span><small>{String(x.year).slice(2)}</small></button>; })}<p><u className="own" />Las reglas ganaron <u className="lose" />Ganó el mercado</p></div> },
  ]} />;
}

// ---------- predicciones guardadas
export function RecordGuide({ snaps, theories, spy }) {
  const list = useMemo(() => [...snaps].reverse().filter((s) => ok(s.days)), [snaps]), [k, setK] = useState(0), s = list[Math.min(k, list.length - 1)]; if (!s) return null;
  const all = theories.map((t) => ({ name: t.name, r: s.theories?.[t.id]?.portfolio?.ret })).filter((x) => ok(x.r)).sort((a, b) => b.r - a.r), ref = s.bench?.[spy], total = Math.round(365.25 * (s.horizon || 5)), day = (d) => new Date(d + "T12:00:00").toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
  const beat = ok(ref) ? all.filter((x) => x.r > ref).length : null, m = Math.max(0.01, ...all.map((x) => Math.abs(x.r)), Math.abs(ref || 0)), rows = [...all, ...(ok(ref) ? [{ name: "Todo el mercado", r: ref, ref: true }] : [])].sort((a, b) => b.r - a.r);
  const pick = list.length > 1 && <Slide label="Predicción guardada el" min={0} max={list.length - 1} step={1} value={k} show={day(s.date)} aria-valuetext={day(s.date)} onChange={(e) => setK(+e.target.value)} />;
  return <Guide id="track" title="¿Acierta de verdad? Se anota antes y se mira después" steps={[
    { name: "Se anota", say: <><p>Cada cierto tiempo el sistema escribe qué compraría y a qué precio. Queda guardado con fecha y no se corrige: así nadie puede decir después que ya lo sabía.</p>{pick}</>, view: <div className="gd-seal"><b>{day(s.date)}</b><span>{theories.filter((t) => s.theories?.[t.id]).length} estrategias anotadas</span><span>Plazo: {s.horizon || 5} años</span></div> },
    { name: "Se espera", say: <><p>Han pasado <b>{nf(s.days)} días</b> de los {nf(total)} que dura el plazo. Con el {pct(s.days / total, 1)} del camino hecho, cualquier resultado es provisional.</p>{pick}</>, view: <div className="gd-wait" role="img" aria-label={`${pct(s.days / total, 1)} del plazo`}><div><i style={{ width: Math.max(0.6, (100 * s.days) / total) + "%" }} /></div><p><span>{day(s.date)}</span><span>vence en {new Date(s.date).getFullYear() + (s.horizon || 5)}</span></p></div> },
    { name: "Se compara", say: <><p>{beat == null ? "Falta el precio del mercado para comparar." : <><b>{beat} de {all.length}</b> estrategias van por delante de comprar todo el mercado{ok(ref) && `, que lleva ${pct(ref, 1)}`}.</>} Los aciertos y los fallos se ven igual de grandes.</p>{pick}</>, view: <div className="gd-race">{rows.map((x) => <div key={x.name} className={x.ref ? "ref" : ""}><span>{x.name}</span><div><i className={x.ref ? "base" : x.r > (ref ?? 0) ? "own" : "lose"} style={{ [x.r < 0 ? "right" : "left"]: "50%", width: (50 * Math.abs(x.r)) / m + "%" }} /></div><b>{x.r > 0 ? "+" : ""}{pct(x.r, 1)}</b></div>)}</div> },
  ]} />;
}

// ---------- por qué repartir
export function SpreadGuide() {
  const [n, setN] = useState(8), [r, setR] = useState(30), one = 0.45, vol = (q, c) => one * Math.sqrt(1 / q + (1 - 1 / q) * c), lines = useMemo(() => { let s = 77; const u = () => (s = (s * 16807) % 2147483647) / 2147483647, z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(6.2832 * u()); return Array.from({ length: 34 }, () => Array.from({ length: 24 }, z)); }, []);
  const draw = (v) => <svg viewBox="0 0 520 250" className="gd-paths" role="img" aria-label={`Ejemplo simulado: el dinero varía ${pct(v)} al año`}><line x1="0" x2="520" y1="125" y2="125" />{lines.map((z, q) => { let y = 0; return <polyline key={q} points={"0,125 " + z.map((x, t) => { y += (x * v) / Math.sqrt(12); return `${((t + 1) * 520) / 24},${(125 - y * 92).toFixed(1)}`; }).join(" ")} className={y < 0 ? "lose" : "own"} />; })}</svg>;
  const v1 = vol(n, 0.3), v2 = vol(n, r / 100), floor = one * Math.sqrt(r / 100), num = <Slide label="Empresas" min={1} max={30} step={1} value={n} show={n} onChange={(e) => setN(+e.target.value)} />, note = "Ejemplo simulado: treinta y cuatro futuros de dos años para empresas que varían 45 % al año. No son datos tuyos.";
  return <Guide id="portfolio" title="¿Por qué repartir el dinero?" steps={[
    { name: "Una sola", say: <><p>Con todo en una empresa, tu dinero sube y baja lo mismo que ella. Cada línea es un futuro posible: verde si terminas ganando, rojo si no.</p><p className="gd-note">{note}</p></>, view: draw(one) },
    { name: "Añade más", say: <><p>Mueve el número. Cuando unas caen, otras suben, y las líneas se juntan. Con {n}, tu dinero varía cerca de <b>{pct(v1)}</b> al año en vez de 45 %.</p>{num}<p className="gd-note">{note}</p></>, view: draw(v1) },
    { name: "Que no caigan juntas", say: <><p>Si todas dependen de lo mismo, sumar no ayuda. Con un parecido de {nf(r / 100, 2)}, ni cien empresas bajarían de <b>{pct(floor)}</b>. Por eso abajo se mide cuánto se mueven juntas las tuyas.</p>{num}<Slide label="Cuánto se parecen" min={0} max={95} step={5} value={r} show={nf(r / 100, 2)} onChange={(e) => setR(+e.target.value)} /></>, view: draw(v2) },
  ]} />;
}

// ---------- cuánto pesa cada dato: ordena empresas reales al momento
const PULL = [["rev_g", "Crecer"], ["roic", "Rendir"], ["fcf_yield", "Estar barata"]];
export function WeightGuide({ D, ranked, setSel }) {
  const [w, setW] = useState([50, 30, 20]), ranks = useMemo(() => PULL.map(([k]) => getRank(D, k)), [D]), pool = useMemo(() => ranked.filter((i) => D.cols.mcap[i] > 2e10 && ranks.every((r) => ok(r[i]))).slice(0, 400), [ranked, ranks, D]);
  const sum = w[0] + w[1] + w[2] || 1, score = (i) => ranks.reduce((s, r, k) => s + (w[k] / sum) * r[i], 0), top = useMemo(() => pool.map((i) => [i, score(i)]).sort((a, b) => b[1] - a[1]).slice(0, 7), [pool, w]); if (pool.length < 7) return null;
  const sliders = PULL.map(([k, l], q) => <Slide key={k} label={l} min={0} max={100} step={5} value={w[q]} show={pct(w[q] / sum)} onChange={(e) => setW(w.map((x, j) => (j === q ? +e.target.value : x)))} />);
  const list = (n) => <div className="gd-order">{top.map(([i, s], q) => <button key={i} onClick={() => setSel(i)} style={{ top: q * 38 + "px" }}><b>{D.ticker[i]}</b><span className="gd-parts">{ranks.slice(0, n).map((r, k) => <i key={k} className={"q" + k} style={{ width: 100 * (w[k] / sum) * r[i] + "%" }} title={`${PULL[k][1]}: mejor que ${pct(r[i])} de las empresas`} />)}</span><em>{Math.round(100 * s)}</em></button>)}{n === 3 && <p>{PULL.map(([, l], k) => <React.Fragment key={l}><u className={"q" + k} />{l} </React.Fragment>)}</p>}</div>;
  return <Guide id="metrics" title="¿Cómo decide el modelo qué va primero?" steps={[
    { name: "Compara", say: <p>Cada dato se convierte en una pregunta sencilla: ¿a cuántas empresas supera? Quien supera al 90 % en crecimiento recibe 90 en crecimiento. Así se pueden sumar cosas distintas.</p>, view: list(1) },
    { name: "Reparte el peso", say: <><p>Decide qué te importa. Mueve los pesos y mira cómo cambia el orden de estas grandes empresas de tu ranking.</p>{sliders}</>, view: list(3) },
    { name: "Llévalo al modelo", say: <><p>Abajo están los datos completos, con la misma idea. Un peso alto no hace verdadera una tesis: solo dice qué miras primero.</p>{sliders}<p className="gd-note">Esta demostración no cambia tu modelo.</p></>, view: list(3) },
  ]} />;
}

// ---------- filtrar: un punto por cada cien empresas
export function SieveGuide({ D }) {
  const [a, setA] = useState(15), [b, setB] = useState(15), n = D.n, dots = Math.round(n / 100), g = D.cols.rev_g, r = D.cols.roic;
  const c = useMemo(() => { let x = 0, y = 0, z = 0; for (let i = 0; i < n; i++) { const p = g[i] >= a, q = r[i] >= b; if (p) x++; if (p && q) y++; if (!ok(g[i]) || !ok(r[i])) z++; } return { x, y, z }; }, [D, a, b]);
  const grid = (left, kept) => <div className="gd-sieve" role="img" aria-label={`Quedan ${nf(kept)} de ${nf(n)} empresas`}>{Array.from({ length: dots }, (_, k) => <i key={k} className={k < Math.max(1, Math.round(kept / 100)) ? "in" : ""} style={{ transitionDelay: (k % 40) * 5 + "ms" }} />)}<p><b>{nf(kept)}</b> {left}. Cada punto son cien empresas.</p></div>;
  const s1 = <Slide label="Ventas que crecen al menos" min={0} max={60} step={5} value={a} show={a + " %"} onChange={(e) => setA(+e.target.value)} />, s2 = <Slide label="Rinden sobre su capital al menos" min={0} max={40} step={5} value={b} show={b + " %"} onChange={(e) => setB(+e.target.value)} />;
  return <Guide id="screener" first={false} title="¿Cómo pasar de miles de empresas a unas pocas?" steps={[
    { name: "Empieza con todas", say: <p>Hay {nf(n)} empresas en los datos. Nadie puede leerlas todas. Filtrar es poner límites hasta que quede una lista que sí puedas estudiar.</p>, view: grid("empresas en total", n) },
    { name: "Pon un límite", say: <><p>Muévelo y mira cuántas aguantan. Un solo límite deja pasar mucho ruido: crecer también se puede comprar con deuda.</p>{s1}</>, view: grid("superan tu límite", c.x) },
    { name: "Cruza dos", say: <><p>Exigir además que rindan sobre su capital separa a quien crece bien de quien solo crece. A {nf(c.z)} les falta alguno de los dos datos: quedan fuera por eso, no por ser malas.</p>{s1}{s2}</>, view: grid("superan los dos", c.y) },
  ]} />;
}
