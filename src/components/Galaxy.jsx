import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./galaxy.css";
import { Galaxy as Engine } from "../world/galaxy.js";
import { constellation, LENSES, lensColors, bucket, paintLens, mapX, mapY, GREY } from "../world/constellation.js";
import { identityOf, tintOf, IDENTITY_IDS } from "../world/identity.js";
import World from "../world/World.jsx";
import { ensureMetrics, loadCompany } from "../data.js";
import { fold } from "../search/text.js";
import { resolveIdea, baseMask } from "../search/resolve.js";
import { runIdea, relevance, industryMedian } from "../search/run.js";
import { criterionLabel, MAX_QUERY } from "../search/parse.js";
import { getFile, fileUrl } from "../ml/research.js";
import { fmtUsd, fmtMetric } from "../format.js";
import { countryEs } from "../countries.js";

const num = (x) => x.toLocaleString("es", { useGrouping: "always" }), rgb = (c) => `rgb(${c.map((x) => Math.round(255 * x))})`;
const TRY = ["Venden más cada año y generan caja", "Negocio aburrido que resiste crisis", "Tecnológicas resistentes a la IA"];
const READ = [["rev_g", "Ventas en un año"], ["gm", "Margen bruto"], ["fcf_m", "Caja libre"], ["roic", "Rinde su capital"]];
let kept = null; // la vista anterior, para volver al mismo sitio

export default function GalaxyTab({ D, meta, R, goal, setGoal, setSel, openIdea, cmpSet, toggleCmp, full }) {
  const root = useRef(null), gl = useRef(null), ink = useRef(null), names = useRef([]), engine = useRef(null), still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const field = useMemo(() => constellation(D), [D]), order = useMemo(() => Int32Array.from({ length: D.n }, (_, i) => i).sort((a, b) => (D.cols.mcap[b] || 0) - (D.cols.mcap[a] || 0)), [D]);
  const kid = useMemo(() => { const m = new Map(); for (const s of field.sectors) for (const c of s.kids) m.set(s.s + ":" + c.d, c); return (i) => m.get(D.sector[i] + ":" + D.industry[i]); }, [field, D]);
  const [lens, setLens] = useState(kept?.lens ?? "kind"), [map, setMap] = useState(false), [zone, setZone] = useState(null), [near, setNear] = useState(null), [here, setHere] = useState(null), [ready, setReady] = useState(false);
  const [q, setQ] = useState(""), [lit, setLit] = useState(null), [busy, setBusy] = useState(false), [say, setSay] = useState(""), [flat, setFlat] = useState(false), [drift, setDrift] = useState(!still), [open, setOpen] = useState(() => innerWidth > 860);
  const L = LENSES.find((x) => x.id === lens), live = useRef({}); live.current = { near, here, lit, map, field, zone, open };

  const wide = () => root.current.clientWidth > 860, rest = () => (wide() ? [0.13, -0.04] : [0, -0.05]);
  // ---------- etiquetas: se dibujan encima, solo las que caben
  const label = useCallback((g) => {
    const cv = ink.current; if (!cv) return; const c = cv.getContext("2d"), d = g.dpr, { near, lit, map } = live.current, here = live.current.here?.i ?? null, used = live.current.open && g.w > 860 ? [[0, 0, 356, g.h]] : []; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, g.w, g.h);
    const room = (x, y, w, h) => { if (x < 4 || x + w > g.w - 4 || y < g.top || y > g.h - 8 || used.some((u) => x < u[0] + u[2] && x + w > u[0] && y < u[1] + u[3] && y + h > u[1])) return false; used.push([x, y, w, h]); return true; };
    const far = Math.min(1, Math.max(0, (g.cam.dist - 55) / 60)) * (1 - g.mix);
    field.sectors.forEach((s, k) => { const el = names.current[k]; if (!el) return; const [x, y, w] = g.screen([s.x, s.y + s.r * 0.3, s.z]), o = w > 1 && !g.fly && here == null ? far : 0; el.style.opacity = o; el.style.visibility = o < 0.05 ? "hidden" : "visible"; el.style.transform = `translate(${(x - el.offsetWidth / 2).toFixed(1)}px,${(y - 14).toFixed(1)}px)`; if (o > 0.3 && !room(x - el.offsetWidth / 2, y - 14, el.offsetWidth, 28)) { el.style.opacity = 0; el.style.visibility = "hidden"; } });
    c.textBaseline = "middle"; c.textAlign = "center"; c.lineJoin = "round"; const text = (s, x, y, font, color) => { c.font = font; c.lineWidth = 4; c.strokeStyle = "#050912cc"; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y); };
    if (g.mix < 0.05 && here == null) for (const s of field.sectors) for (const k of s.kids) { const [x, y, w, r] = g.screen([k.cx, k.cy, k.cz], k.r); if (w < 2 || r < 62 || r > g.h * 1.5) continue; const n = meta.industryEs[k.d]; if (!n || n === "—") continue; c.font = "600 13px " + SANS; const W = c.measureText(n).width; if (room(x - W / 2 - 6, y - r * 0.56 - 9, W + 12, 18)) text(n, x, y - r * 0.56, "600 13px " + SANS, "#c9d6e6"); }
    if (lit && here == null) { c.save(); c.globalCompositeOperation = "lighter"; for (const i of lit.ids.slice(0, 900)) { const [x, y, w, r] = g.screen(g.at(i), field.size[i]); if (w < 0.8 || r > 9 || x < 0 || x > g.w || y < 0 || y > g.h) continue; c.fillStyle = "#9fe9d02e"; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.fillStyle = "#e6fff6"; c.beginPath(); c.arc(x, y, Math.max(2.3, r), 0, 7); c.fill(); } c.restore(); }
    const list = lit ? lit.ids : order, cap = lit ? 260 : g.cam.dist < 80 ? field.n : 700; let made = 0;
    for (let k = 0; k < list.length && k < cap && made < 70; k++) { const i = list[k]; if (i === here || (g.lit && !g.lit[i])) continue; const [x, y, w, r] = g.screen(g.at(i), field.size[i]); if (w < 0.8 || r < (lit ? 0 : 3.4) || x < 0 || x > g.w || y < 0 || y > g.h) continue; const s = D.ticker[i]; c.font = `600 ${r > 14 ? 13 : 12}px ${MONO}`; const W = c.measureText(s).width; if (!room(x - W / 2 - 3, y + r + 4, W + 6, 15)) continue; made++; text(s, x, y + r + 12, c.font, "#e2eaf3"); }
    if (near != null && near !== here) { const [x, y, w, r] = g.screen(g.at(near), field.size[near]); if (w > 0) { c.strokeStyle = "#e9f2f8"; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, Math.max(8, r + 5), 0, 7); c.stroke(); } const tip = document.getElementById("gx-tip"); if (tip) tip.style.transform = `translate(${Math.min(g.w - 300, Math.max(8, x + Math.max(12, r + 12))).toFixed(0)}px,${Math.min(g.h - 120, Math.max(64, y - 20)).toFixed(0)}px)`; }
    if (map) { for (const el of root.current?.querySelectorAll("[data-at]") ?? []) { const [a, v] = el.dataset.at.split(":"), p = g.screen(a === "x" ? [mapX(+v), -112, 0] : [-158, mapY(+v), 0]); el.style.transform = `translate(${p[0].toFixed(0)}px,${p[1].toFixed(0)}px) translate(-50%,-50%)`; el.style.opacity = g.mix; } }
  }, [field, D, meta, order]);
  const draw = useRef(label); draw.current = label;

  // ---------- motor
  useEffect(() => {
    const clouds = field.sectors.flatMap((s) => [{ x: s.x, y: s.y, z: s.z, r: s.r * 1.5, rgb: tintOf(D, s.kids[0].ids[0]).map((x) => x * 0.5) }, ...s.kids.filter((c) => c.ids.length > 60).map((c) => ({ x: c.cx, y: c.cy, z: c.cz, r: c.r * 1.5, rgb: tintOf(D, c.ids[0]).map((x) => x * 0.75) }))]);
    let g; try { g = new Engine(gl.current, field, clouds, { still, onFrame: (x) => draw.current(x) }); } catch { setFlat(true); return; } engine.current = g; if (import.meta.env.DEV) window.__gx = g;
    if (kept?.cam) g.cam = { ...kept.cam };
    const size = new ResizeObserver(() => { const r = root.current.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), top = (document.querySelector("header.top")?.offsetHeight || 60) + 10; root.current.style.setProperty("--head", top + "px"); g.top = top; if (!live.current.here) g.shiftTo = wide() ? [0.13, -0.04] : [0, -0.05]; ink.current.width = Math.round(r.width * d); ink.current.height = Math.round(r.height * d); g.resize(r.width, r.height, d); }); size.observe(root.current);
    if (!kept?.cam && goal?.i == null) { g.go({ ...g.home, yaw: 0.9 }, 2200).then((ok) => { if (ok && !still) { g.drift = true; g.wake(); } }); }
    setReady(true);
    return () => { kept = { cam: { ...g.cam }, lens: kept?.lens }; size.disconnect(); g.free(); engine.current = null; };
  }, [field]);
  useEffect(() => { const g = engine.current; if (!g || !ready) return; let on = true; kept = { ...kept, lens }; (L.id === "kind" || L.id === "base" ? Promise.resolve() : ensureMetrics(D, [L.id])).then(() => on && engine.current?.paint(paintLens(D, L, R, (_, i) => tintOf(D, i)))).catch(() => {}); return () => { on = false; }; }, [lens, ready, L.id === "base" ? R : null]);
  useEffect(() => { engine.current?.light(lit?.ids ?? null); }, [lit, ready]);
  useEffect(() => { engine.current?.wake(); }, [near, here, map]);

  // ---------- viajes
  const travel = useCallback((i) => {
    const g = engine.current; setNear(null); setZone(null); setDrift(false); if (!g) return setHere({ i, landed: true });
    setHere({ i, landed: false }); setOpen(false); const [x, y, z] = g.at(i); g.shiftTo = wide() ? [-0.42, 0.02] : [0, 0.5];
    g.go({ x, y, z, dist: 3.4 + field.size[i] * 7, pitch: g.mixTo ? 0.06 : 0.3, yaw: g.cam.yaw + (g.mixTo ? 0 : 0.7) }, 1250).then((ok) => { if (ok) { g.hide(i); setHere({ i, landed: true }); } });
  }, [field]);
  const leave = useCallback(() => { const g = engine.current; setHere(null); setOpen(wide()); if (!g) return; g.hide(null); g.shiftTo = rest(); g.go(g.mixTo ? { ...FRONT } : { dist: 34, pitch: 0.62 }, 900); }, []);
  const all = () => { const g = engine.current; setHere(null); setZone(null); setNear(null); if (!g) return; g.hide(null); g.shiftTo = rest(); g.go(g.mixTo ? FRONT : g.home, 1100); };
  const visit = (s) => { const g = engine.current; setZone(s); setOpen(true); g?.go({ x: s.x, y: s.y, z: s.z, dist: s.r * 2.5, pitch: 0.75 }, 1100); };
  const flip = (on) => { const g = engine.current; setMap(on); setHere(null); setZone(null); setNear(null); setDrift(false); if (!g) return; g.hide(null); g.shiftTo = on && wide() ? [0.2, 0] : rest(); g.mixTo = on ? 1 : 0; g.go(on ? FRONT : g.home, 1700); };
  useEffect(() => { if (!map) return; let on = true; ensureMetrics(D, ["rev_g", "roic"]).then(() => on); return () => { on = false; }; }, [map]);
  useEffect(() => { if (ready && goal) { if (goal.ids) setLit({ ids: goal.ids, title: goal.title, idea: goal.idea }); if (goal.i != null) travel(goal.i); setGoal(null); } }, [ready, goal]);

  // ---------- puntero, rueda y teclado
  useEffect(() => {
    const el = ink.current, on = new Map(); let from = null, dragged = false, pinch = 0, wait = 0; if (!el) return;
    const xy = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e) => { el.setPointerCapture(e.pointerId); on.set(e.pointerId, xy(e)); from = xy(e); dragged = on.size > 1; pinch = 0; };
    const move = (e) => {
      const g = engine.current, p = xy(e); if (!g) return;
      if (!on.has(e.pointerId)) { if (e.pointerType === "touch" || live.current.here || wait) return; wait = requestAnimationFrame(() => { wait = 0; const i = g.fly ? -1 : g.pick(p[0], p[1], 12); setNear(i < 0 ? null : i); el.style.cursor = i < 0 ? "grab" : "pointer"; }); return; }
      const last = on.get(e.pointerId); on.set(e.pointerId, p);
      if (on.size === 2) { const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) g.zoom(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; g.move((p[0] - last[0]) / 2, (p[1] - last[1]) / 2, true); setDrift(false); return; }
      if (!dragged && Math.hypot(p[0] - from[0], p[1] - from[1]) < 5) return; if (live.current.here) return; dragged = true; setDrift(false); setNear(null); g.move(p[0] - last[0], p[1] - last[1], e.shiftKey || e.buttons === 2 || live.current.map);
    };
    const up = (e) => { const g = engine.current, p = xy(e); on.delete(e.pointerId); if (dragged || !g) return; const i = g.pick(p[0], p[1], e.pointerType === "touch" ? 24 : 14); if (i >= 0) travel(i); else if (live.current.here) leave(); };
    const wheel = (e) => { const g = engine.current; if (!g || live.current.here) return; e.preventDefault(); const p = xy(e); setDrift(false); setNear(null); g.zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY)) * 0.0022), p[0], p[1]); }, menu = (e) => e.preventDefault(), out = () => { on.clear(); setNear(null); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", out); el.addEventListener("pointerleave", () => { if (!on.size) setNear(null); }); el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("contextmenu", menu);
    return () => { cancelAnimationFrame(wait); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", out); el.removeEventListener("wheel", wheel); el.removeEventListener("contextmenu", menu); };
  }, [travel, leave]);
  const keys = (e) => { const g = engine.current; if (!g || /INPUT|SELECT/.test(e.target.tagName)) return; const m = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; if (m && !here) { e.preventDefault(); g.move(m[0], m[1], map); } else if ((e.key === "+" || e.key === "=") && !here) g.zoom(0.8); else if (e.key === "-" && !here) g.zoom(1.25); else if (e.key === "Escape") (here ? leave : all)(); };

  // ---------- buscar: un nombre viaja, una frase enciende
  const folded = useRef(null), hits = useMemo(() => { const t = fold(q).trim(); if (t.length < 2) return []; folded.current ??= D.name.map(fold); const out = []; for (let k = 0; k < order.length && out.length < 60; k++) { const i = order[k], s = D.ticker[i].toLowerCase(), n = folded.current[i], r = s === t ? 4 : n.startsWith(t) ? 3 : s.startsWith(t) ? 2 : n.includes(" " + t) ? 1 : 0; if (r) out.push([i, r - k / D.n]); } return out.sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]); }, [q, D, order]);
  const ignite = async (text) => {
    const v = text.trim(); if (!v) return; setBusy(true); setSay("");
    try {
      const idea = await resolveIdea(D, meta, v); if (!idea.criteria.length) { setSay("No reconocí una condición. Prueba con un dato, un sector o el nombre de una empresa."); return; }
      const themes = await getFile(fileUrl("/data/search/themes.json", meta.builtAt)).catch(() => null), run = runIdea(D, meta, idea, baseMask(D, idea), themes), ids = run.hits.map((i) => [i, relevance(D, idea, i, themes)]).sort((a, b) => b[1] - a[1] || D.cols.mcap[b[0]] - D.cols.mcap[a[0]]).map((x) => x[0]);
      if (!ids.length) { setSay("Ninguna cumple todo a la vez. Quita una condición."); return; } setLit({ ids, title: v, idea }); setQ(""); all();
    } finally { setBusy(false); }
  };
  const send = (e) => { e.preventDefault(); if (hits.length && q.trim().split(/\s+/).length < 4) { travel(hits[0]); setQ(""); } else ignite(q); };

  const tip = near != null && here == null, area = zone ? zone.kids.flatMap((k) => k.ids.slice(0, 12)).sort((a, b) => (D.cols.mcap[b] || 0) - (D.cols.mcap[a] || 0)).slice(0, 7) : null, list = lit ? lit.ids.slice(0, 40) : area;
  return (
    <main className={"main gx" + (here ? " gx-in" : "") + (open ? "" : " gx-shut")} ref={root} tabIndex={-1} onKeyDown={keys} aria-label="Galaxia de empresas">
      <canvas ref={gl} className="gx-gl" aria-hidden="true" /><canvas ref={ink} className="gx-ink" aria-hidden="true" />
      {!map && <div className="gx-names">{field.sectors.map((s, k) => <button key={s.s} ref={(el) => { names.current[k] = el; }} onClick={() => visit(s)} hidden={!meta.sectorEs[s.s] || meta.sectorEs[s.s] === "—"}>{meta.sectorEs[s.s]}<small>{num(s.count)}</small></button>)}</div>}
      {map && <div className="gx-axes" aria-hidden="true">{[-30, 0, 10, 30, 100].map((v) => <span key={"x" + v} data-at={"x:" + v}>{v > 0 ? "+" : ""}{v}%</span>)}{[-30, 0, 10, 30, 80].map((v) => <span key={"y" + v} data-at={"y:" + v}>{v}%</span>)}<em className="ax">Crecen sus ventas</em><em className="ay">Rinde su capital</em></div>}

      <section className="gx-panel" aria-label="Controles de la galaxia">
        <button className="gx-fold" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Ocultar panel" : "Buscar y cambiar la vista"}</button>
        <div className="gx-body">
          <h2>Cada estrella es una empresa</h2>
          <p>Son {num(D.n)}. Las que hacen lo mismo flotan juntas. Arrastra para girar, acércate con la rueda y pulsa una para viajar hasta ella.</p>
          <form onSubmit={send}><input type="search" value={q} maxLength={MAX_QUERY} onChange={(e) => { setQ(e.target.value); setSay(""); }} placeholder="Una empresa o una idea" aria-label="Viajar a una empresa o encender las que cumplan una idea" /><button className="btn primary" disabled={busy || !q.trim()}>{busy ? "Buscando" : "Ir"}</button></form>
          {hits.length > 0 && <ul className="gx-hits">{hits.map((i) => <li key={i}><button onClick={() => { travel(i); setQ(""); }}><b>{D.ticker[i]}</b> {D.name[i]}</button></li>)}{q.trim().length > 5 && <li><button onClick={() => ignite(q)}>Encender las que cumplan “{q.trim()}”</button></li>}</ul>}
          {say && <p className="gx-say" role="status">{say}</p>}
          {!lit && !zone && !hits.length && <div className="gx-try">{TRY.map((x) => <button key={x} onClick={() => ignite(x)}>{x}</button>)}</div>}
          {lit && <div className="gx-lit"><p role="status"><b>{num(lit.ids.length)}</b> {lit.ids.length === 1 ? "empresa encendida" : "empresas encendidas"}: {lit.idea ? lit.idea.criteria.map((c) => (c.neg ? "sin " : "") + criterionLabel(c)).join(", ") : lit.title}</p><div><button className="btn small" onClick={() => openIdea(lit.title)}>Ver como lista</button><button className="btn small" onClick={() => setLit(null)}>Encender todas</button></div></div>}
          {zone && <div className="gx-zone"><b>{meta.sectorEs[zone.s]}</b><div>{zone.kids.slice().sort((a, b) => b.ids.length - a.ids.length).slice(0, 7).map((k) => <button key={k.d} onClick={() => engine.current?.go({ x: k.cx, y: k.cy, z: k.cz, dist: Math.max(8, k.r * 2.6), pitch: 0.8 }, 900)}>{meta.industryEs[k.d]} <small>{num(k.ids.length)}</small></button>)}</div></div>}
          {list?.length > 0 && <div className="gx-list"><span>{lit ? "Las que mejor cumplen" : "Las más grandes de aquí"}</span>{list.slice(0, 8).map((i) => <button key={i} onClick={() => travel(i)}><b>{D.ticker[i]}</b>{D.name[i]}</button>)}</div>}
          <div className="gx-set"><label>El color muestra<select value={lens} onChange={(e) => setLens(e.target.value)}>{LENSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <div className="gx-flip" role="group" aria-label="Cómo se ordenan"><button aria-pressed={!map} onClick={() => map && flip(false)}>Por sector</button><button aria-pressed={map} onClick={() => !map && flip(true)}>Crecer y rendir</button></div></div>
          <div className="gx-key"><p>{map ? "A la derecha, venden más que hace un año. Arriba, ganan más por cada cien que usan. Las que no publican los dos datos no aparecen." : L.say}</p>{L.names && <ul>{lensColors(L).map((c, k) => <li key={k}><i style={{ background: rgb(c) }} />{L.names[k]}</li>)}<li><i style={{ background: rgb(GREY) }} />sin dato</li></ul>}</div>
        </div>
      </section>

      <div className="gx-tools">{!still && <button className="btn small" aria-pressed={drift} onClick={() => { const g = engine.current; if (!g) return; g.drift = !drift; setDrift(!drift); g.wake(); }}>{drift ? "Pausar giro" : "Girar"}</button>}<button className="btn small" aria-label="Acercar" onClick={() => engine.current?.zoom(0.7)}>+</button><button className="btn small" aria-label="Alejar" onClick={() => engine.current?.zoom(1.4)}>−</button><button className="btn small" onClick={all}>Ver todo</button></div>
      {flat && <p className="gx-flat">Este navegador no puede dibujar la galaxia. Puedes buscar y abrir empresas desde el panel.</p>}
      {tip && <div className="gx-tip" id="gx-tip"><b>{D.ticker[near]}</b> {D.name[near]}<span>{meta.industryEs[D.industry[near]]} · {fmtUsd(D.cols.mcap[near])}{L.id !== "kind" && <> · {L.label}: {bucket(L, L.id === "base" ? R?.base[near] : D.cols[L.id]?.[near]) < 0 ? "sin dato" : L.names[bucket(L, L.id === "base" ? R?.base[near] : D.cols[L.id]?.[near])]}</>}</span></div>}
      {here && <Arrival key={here.i} {...{ D, meta, i: here.i, landed: here.landed, lit, kid, travel, leave, setSel, cmpSet, toggleCmp, full }} />}
    </main>
  );
}
const SANS = '"Segoe UI",system-ui,sans-serif', MONO = '"Cascadia Mono",Consolas,monospace', FRONT = { x: 0, y: -6, z: 0, dist: 330, yaw: 0, pitch: 0 };

// ---------- llegada: el mundo de la empresa y lo esencial para decidir si entrar
function Arrival({ D, meta, i, landed, lit, kid, travel, leave, setSel, cmpSet, toggleCmp, full }) {
  const [co, setCo] = useState(null), card = useRef(null);
  useEffect(() => { let on = true; Promise.all([loadCompany(i), ensureMetrics(D, IDENTITY_IDS)]).then(([c]) => c).then((c) => on && setCo(c)).catch(() => on && setCo({ vals: {} })); return () => { on = false; }; }, [i]);
  useEffect(() => { if (landed) card.current?.focus({ preventScroll: true }); }, [landed]);
  const id = useMemo(() => identityOf(D, i, co?.vals), [D, i, co]), peers = kid(i)?.ids ?? [], at = peers.indexOf(i), close = useMemo(() => [at - 2, at - 1, at + 1, at + 2, at + 3].map((k) => peers[k]).filter((x) => x != null).slice(0, 4), [peers, at]);
  const pos = lit ? lit.ids.indexOf(i) : -1, next = pos >= 0 && lit.ids.length > 1 ? lit.ids[(pos + 1) % lit.ids.length] : null;
  return (
    <div className={"gx-land" + (landed ? " on" : "")} style={id.css}>
      <div className="gx-world">{<World look={id.look} fill={0.24} speed={0.1 + Math.min(0.5, Math.max(-0.05, (id.v("rev_g") || 0) / 120))} label={`Mundo de ${D.name[i]}: ${id.story.label}`} />}</div>
      <article className="gx-card" role="dialog" aria-label={D.name[i]} tabIndex={-1} ref={card}>
        <header><div><b>{D.ticker[i]}</b><span>{D.name[i]}</span></div><button className="gx-x" onClick={leave} aria-label="Volver a la galaxia">✕</button></header>
        <h3>{co ? id.catch.title : "Llegando"}</h3>
        <p>{co ? id.catch.note : " "}</p>
        <div className="gx-tags"><span>{id.story.label}</span><span>{meta.industryEs[D.industry[i]]}</span><span>{countryEs(meta.countries[D.country[i]])}</span><span>{fmtUsd(D.cols.mcap[i])}</span></div>
        <dl>{READ.map(([m, l]) => { const x = id.v(m), mid = industryMedian(D, m, D.industry[i]), good = Number.isFinite(x), top = Math.max(1, Math.abs(x || 0), Math.abs(mid || 0)) * 1.15; return <div key={m}><dt>{l}</dt><dd>{good ? fmtMetric(x, m, meta.catalog.find((c) => c.id === m)?.unit) : "sin dato"}</dd><span className="gx-bar" aria-hidden="true">{good && <i className={x < 0 ? "neg" : ""} style={{ width: Math.min(100, (100 * Math.abs(x)) / top) + "%" }} />}{Number.isFinite(mid) && <b style={{ left: Math.min(100, (100 * Math.max(0, mid)) / top) + "%" }} />}</span></div>; })}</dl>
        <small>La marca clara es la empresa típica de su industria.</small>
        <div className="gx-do"><button className="btn primary" onClick={() => setSel(i)}>Entrar en su mundo</button><button className="btn" disabled={!cmpSet.has(D.sym[i]) && full} aria-pressed={cmpSet.has(D.sym[i])} onClick={() => toggleCmp(D.sym[i])}>{cmpSet.has(D.sym[i]) ? "En comparación" : "Comparar"}</button>{next != null && <button className="btn" onClick={() => travel(next)}>Siguiente encendida</button>}</div>
        {close.length > 0 && <div className="gx-close"><span>Sus vecinas: misma industria, tamaño parecido</span>{close.map((k) => <button key={k} onClick={() => travel(k)} title={D.name[k]}>{D.ticker[k]}</button>)}</div>}
      </article>
    </div>
  );
}
