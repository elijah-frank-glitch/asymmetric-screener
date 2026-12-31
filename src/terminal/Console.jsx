import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { execute, suggest, toCsv, COMMANDS, MAX_COMMAND } from "./commands.js";
import { Relief } from "../vista/Charts.jsx";
import { getInvestor } from "../investor/store.js";

const MAX_BLOCKS = 40;
// La sesión sobrevive a cerrar y abrir el cajón, no a recargar la página
const session = { blocks: [], past: [], seq: 0 };
const IDEAS = {
  ideas: ["filtra roic > 20 y p/e < 15", "top 10 software en Canadá", "historia crecimiento > 25 y roic > 15"],
  ml: ["correlacion AAPL MSFT KO", "historia roic > 20 y p/e < 15", "NVDA"],
  screener: ["top 15 salud en Japón", "distribucion roic", "comparar NVDA AMD AVGO"],
  portfolio: ["riesgo", "tormenta 40", "posicion AAPL 10 a 180", "tamano capital 10000 riesgo 1 entrada 50 salida 42"],
  track: ["top 10", "correlacion NVDA AMD AVGO", "kelly 40 gana 150 pierde 60"],
  backtest: ["historia roic > 20", "historia p/e < 10", "historia crecimiento > 30 y margen bruto > 60"],
  metrics: ["distribucion roic NVDA", "distribucion p/e KO", "distribucion margen bruto MSFT"],
  method: ["NVDA", "distribucion p/s", "ayuda"],
  home: ["alertas", "alerta AAPL < 150", "meta 10000 a 100000 en 10 con 200", "riesgo"],
};
const es2 = (x) => (Number.isFinite(x) ? x.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—");

function Body({ b, open, run }) {
  if (b.kind === "help") return <div className="tm-help">{b.rows.map((c) => <button key={c.id} onClick={() => run(c.use)}><code>{c.use}</code><span>{c.what}</span></button>)}</div>;
  if (b.kind === "ok") return <p className="tm-ok"><span aria-hidden="true">✓</span> {b.text}{b.go?.[0] && <button onClick={() => run(b.go[0])}>{b.go[0]}</button>}</p>;
  if (b.kind === "error") return <p className="tm-err">{b.text}{b.hint && <> {/^(\p{L}+ )?[\p{L}\d<>/ .]+$/u.test(b.hint) && COMMANDS.some((c) => b.hint.startsWith(c.id)) ? <button onClick={() => run(b.hint)}>{b.hint}</button> : b.hint}</>}</p>;
  const note = b.note && <p className="tm-note">{b.note}</p>;
  if (b.kind === "card") return <><dl className="tm-card">{b.items.map(([l, v, t]) => <div key={l}><dt>{l}</dt><dd className={t || ""}>{v}</dd></div>)}</dl>{note}{b.i != null && <button className="tm-link" onClick={() => open(b.i)}>Abrir la ficha de {b.title}</button>}</>;
  if (b.kind === "hist") return <div className="tm-hist"><Relief h={b.h} format={b.fmt} height={170} marks={b.mark ? [{ x: b.mark.x, label: b.mark.label }] : []} /><div><dl className="tm-card">{b.items.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>{note}</div></div>;
  if (b.kind === "matrix") return <><div className="tm-scroll"><table className="tm-matrix"><thead><tr><th />{b.names.map((n) => <th key={n}>{n}</th>)}</tr></thead><tbody>{b.m.map((r, a) => <tr key={a}><th><button onClick={() => open(b.ids[a])}>{b.names[a]}</button></th>{r.map((v, k) => <td key={k} style={{ background: a === k ? "none" : `color-mix(in srgb, var(--${v < 0 ? "exp" : "base"}) ${Math.round(62 * Math.abs(v || 0))}%, transparent)` }}>{a === k ? "·" : es2(v)}</td>)}</tr>)}</tbody></table></div>{note}</>;
  return <><div className="tm-scroll"><table className="tm-table"><thead><tr>{b.cols.map((c, k) => <th key={k} className={c.n ? "n" : ""}>{c.i != null ? <button onClick={() => open(c.i)}>{c.l}</button> : c.l}</th>)}</tr></thead><tbody>{b.rows.map((r, k) => <tr key={k}>{r.cells.map((v, c) => <td key={c} className={(b.cols[c].n ? "n " : "") + (r.tones?.[c] || "")}>{c === 0 && r.i != null ? <button onClick={() => open(r.i)}><b>{v}</b><small>{r.sub}</small></button> : c === 0 && r.sub ? <><b>{v}</b><small>{r.sub}</small></> : v}</td>)}</tr>)}</tbody></table></div>{note}</>;
}

const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const Block = React.memo(function Block({ x, act }) {
  const b = x.block, quiet = b && (b.kind === "ok" || b.kind === "error");
  const save = () => { const u = URL.createObjectURL(new Blob(["\ufeff" + toCsv(b)], { type: "text/csv;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = "asymmetric-" + x.input.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").slice(0, 40) + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return <article className={"tm-block" + (quiet ? " quiet" : "")}>
    <header><button className="tm-in" aria-expanded={!x.shut} onClick={() => act.fold(x.id)}><Icon d={x.shut ? "m9 6 6 6-6 6" : "m6 9 6 6 6-6"} /><code>{x.input}</code>{b?.title && <span>{b.title}{b.sub ? ", " + b.sub : ""}</span>}{b?.count != null && <em>{b.count.toLocaleString("es")}</em>}</button>
      <span className="tm-acts">{b?.kind === "table" && <button onClick={save} title="Descargar en CSV" aria-label="Descargar en CSV">CSV</button>}{!quiet && <button onClick={() => act.again(x.id)} title="Repetir con los datos de ahora" aria-label="Repetir"><Icon d="M19 12a7 7 0 1 1-2-5M19 3v4h-4" /></button>}{!quiet && <button className={x.pin ? "on" : ""} aria-pressed={!!x.pin} onClick={() => act.pin(x.id)} title={x.pin ? "Soltar" : "Fijar a un lado"} aria-label="Fijar"><Icon d="M9 4h6l-1 7 3 3H7l3-3zM12 14v6" /></button>}<button onClick={() => act.close(x.id)} title="Quitar" aria-label="Quitar"><Icon d="M7 7l10 10M17 7 7 17" /></button></span></header>
    {!x.shut && <div className="tm-out" aria-busy={!b}>{b ? <Body b={b} open={act.open} run={act.run} /> : <p className="tm-note">Calculando…</p>}</div>}
  </article>;
});

export default function Console({ ctx, tab, max, onMax, onClose }) {
  const [blocks, setBlocks] = useState(session.blocks), [q, setQ] = useState(""), [at, setAt] = useState(-1), [focus, setFocus] = useState(false), back = useRef(-1);
  const input = useRef(null), flowRef = useRef(null), live = useRef(ctx), grow = useRef(false); live.current = ctx;
  const put = (f) => setBlocks((b) => (session.blocks = f(b)));
  useEffect(() => { if (matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true }); }, []);
  useLayoutEffect(() => { if (grow.current) { grow.current = false; const f = flowRef.current, last = f?.lastElementChild; if (last) f.scrollTop = last.offsetTop - f.offsetTop - 10; } }, [blocks]);
  const start = async (id, text) => {
    for (let k = 0; !live.current.R && k < 200; k++) await new Promise((ok) => setTimeout(ok, 100)); // al abrir la página, espera al modelo
    const c = live.current, block = c.R ? await execute(text, { ...c, investor: getInvestor(), now: Date.now() }) : { kind: "error", text: "El modelo tarda más de lo normal. Repite la orden en un momento." };
    if (block?.kind === "clear") return put((b) => b.filter((x) => x.pin));
    grow.current = !session.blocks.find((x) => x.id === id)?.pin; put((b) => b.map((x) => (x.id === id ? { ...x, block, shut: false } : x)));
  };
  const run = (text) => { const t = text.trim().slice(0, MAX_COMMAND); if (!t) return; const id = ++session.seq; session.past = [...session.past.filter((x) => x !== t), t].slice(-60); back.current = -1; setQ(""); setAt(-1); grow.current = true;
    put((b) => { const all = [...b, { id, input: t }]; const drop = all.length > MAX_BLOCKS ? all.find((x) => !x.pin)?.id : null; return drop ? all.filter((x) => x.id !== drop) : all; }); start(id, t); };
  const act = useMemo(() => ({ run, open: (i) => live.current.act.open(i), fold: (id) => put((b) => b.map((x) => (x.id === id ? { ...x, shut: !x.shut } : x))), pin: (id) => put((b) => b.map((x) => (x.id === id ? { ...x, pin: !x.pin } : x))), close: (id) => put((b) => b.filter((x) => x.id !== id)), again: (id) => { const x = session.blocks.find((y) => y.id === id); if (x) start(id, x.input); } }), []);
  const hints = useMemo(() => (q ? suggest(q, ctx.D) : []), [q, ctx.D]), take = (h) => { setQ(h.text); setAt(-1); input.current?.focus(); };
  const key = (e) => {
    if (e.key === "Enter") { e.preventDefault(); if (at >= 0 && hints[at]) take(hints[at]); else run(q); }
    else if (e.key === "Tab" && hints.length && !e.shiftKey) { e.preventDefault(); take(hints[Math.max(0, at)]); }
    else if (e.key === "Escape") { if (q) setQ(""); else onClose(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") { const up = e.key === "ArrowUp", past = session.past;
      if (q && hints.length && back.current < 0) { e.preventDefault(); setAt((a) => (up ? (a <= 0 ? hints.length - 1 : a - 1) : (a + 1) % hints.length)); }
      else if (past.length) { e.preventDefault(); back.current = Math.min(past.length - 1, Math.max(-1, back.current + (up ? 1 : -1))); setQ(back.current < 0 ? "" : past[past.length - 1 - back.current]); } }
  };
  const pinned = blocks.filter((x) => x.pin), flow = blocks.filter((x) => !x.pin), ideas = IDEAS[tab] ?? IDEAS.ideas;
  return (
    <div className="tm">
      <div className="tm-top"><span>Escribe un símbolo, una condición o una orden</span><button onClick={() => run("ayuda")}>Ver comandos</button>{blocks.length > 0 && <button onClick={() => put((b) => b.filter((x) => x.pin))}>Limpiar</button>}<span className="dk-fill" /><button onClick={onMax} aria-pressed={max} aria-label={max ? "Reducir" : "Agrandar"} title={max ? "Reducir" : "Agrandar"}><Icon d={max ? "M9 4v5H4M15 20v-5h5" : "M14 5h5v5M10 19H5v-5"} /></button><button onClick={onClose} aria-label="Cerrar la terminal" title="Cerrar"><Icon d="M7 7l10 10M17 7 7 17" /></button></div>
      <div className={"tm-panes" + (pinned.length ? " two" : "")}>
        <div className="tm-flow" ref={flowRef} role="log" aria-live="polite">
          {!flow.length && <div className="tm-start"><p>Para empezar en esta sección</p>{ideas.map((x) => <button key={x} onClick={() => run(x)}><code>{x}</code></button>)}</div>}
          {flow.map((x) => <Block key={x.id} x={x} act={act} />)}
        </div>
        {pinned.length > 0 && <aside className="tm-pins" aria-label="Bloques fijados">{pinned.map((x) => <Block key={x.id} x={x} act={act} />)}</aside>}
      </div>
      <div className="tm-prompt">
        {focus && hints.length > 0 && back.current < 0 && <ul role="listbox" id="tm-hints">{hints.map((h, k) => <li key={h.kind + h.text} role="option" aria-selected={k === at}><button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => take(h)}><b>{h.label}</b><span>{h.sub}</span></button></li>)}</ul>}
        <label htmlFor="tm-q" aria-hidden="true">&gt;</label>
        <input id="tm-q" ref={input} value={q} maxLength={MAX_COMMAND} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Orden para la terminal" role="combobox" aria-expanded={focus && hints.length > 0} aria-controls="tm-hints" placeholder={ideas[0]} onChange={(e) => { setQ(e.target.value); setAt(-1); back.current = -1; }} onKeyDown={key} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} />
        <button className="tm-run" disabled={!q.trim()} onClick={() => run(q)}>Ejecutar</button>
      </div>
    </div>
  );
}
