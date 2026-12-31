import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./cover.css";
import { buildField, restAt, nearest, nearestSky, ramp, clamp01, toX, toY, X as RX, Y as RY } from "../cover/field.js";
import { fmtX } from "../format.js";
import { useWatch } from "../watch.js";
import { useJournal } from "../journal.js";
import { useBang } from "./BigBang.jsx";

// Portada: un cielo sin estrellas donde cada punto es una empresa real de los datos.
// Todo el movimiento es función del desplazamiento (p de 0 a 1), así que se puede recorrer en ambos sentidos.
const files = import.meta.glob("../cover/img/*.webp", { eager: true, query: "?url", import: "default" });
const src = (name, w) => files[`../cover/img/${name}-${w}.webp`];
const Plate = React.forwardRef(function Plate({ name, cls = "", lazy }, ref) {
  return <img ref={ref} className={"cv-img " + cls} alt="" draggable="false" loading={lazy ? "lazy" : undefined} src={src(name, 2880)} srcSet={`${src(name, 1440)} 1440w, ${src(name, 2880)} 2880w`} sizes="max(108vw, 192vh)" />;
});
const num = (x) => x.toLocaleString("es", { useGrouping: "always" });
const STOPS = [0, 0.4, 0.76, 1]; // con movimiento reducido la portada salta entre estas cuatro vistas
const beatOf = (p) => (p < 0.17 ? 0 : p < 0.47 ? 1 : p < 0.62 ? -1 : p < 0.875 ? 2 : 3);
// −1: la cámara cruza la cúpula y no hay texto encima
const TONES = [[214, 122, 122], [136, 178, 232], [84, 224, 172]], STAR = [226, 236, 240];

// El buscador, plegado: un solo gesto lo despliega. El ejemplo se escribe solo para mostrar qué se le puede pedir.
function Finder({ hints, open, live }) {
  const ref = useRef(null), [text, setText] = useState("");
  useEffect(() => {
    if (!live || !hints.length || matchMedia("(prefers-reduced-motion: reduce)").matches) { setText(hints[0] ?? ""); return; }
    let k = 0, n = 0, wait = 0; const t = setInterval(() => { if (document.hidden || document.documentElement.dataset.bang === "on") return; const s = hints[k % hints.length]; if (n < s.length) setText(s.slice(0, ++n)); else if (++wait > 46) { wait = 0; n = 0; k++; } }, 42); return () => clearInterval(t);
  }, [hints, live]);
  const go = () => { const b = ref.current.getBoundingClientRect(); open({ x: b.left + b.width / 2, y: b.top + b.height / 2 }); };
  const tilt = (e) => { const b = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty("--mx", ((100 * (e.clientX - b.left)) / b.width).toFixed(1) + "%"); };
  return <button className="cv-find" ref={ref} onClick={go} onPointerMove={tilt} aria-label="Buscar empresas"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg><b>Buscar</b><span aria-hidden="true">{text}<i /></span></button>;
}

export default function Cover({ D, meta, R, ranked, progress, search, hints = [], setSel, openTab, openGalaxy }) {
  const root = useRef(null), canvas = useRef(null), stage = useRef(null), L = useRef({}), view = useRef({ p: 0, at: 0, mx: 0, my: 0, tx: 0, ty: 0 });
  const [beat, setBeat] = useState(0), [tip, setTip] = useState(null), [sector, setSector] = useState(-1);
  const bang = useBang(), watch = useWatch(), journal = useJournal(), ready = !!(D && R && ranked?.length);
  const field = useMemo(() => (ready ? buildField({ n: D.n, ranked, base: R.base, bear: R.bear, mcap: D.cols.mcap, sector: D.sector }) : null), [D, R, ranked, ready]);
  const order = useMemo(() => (field ? Int32Array.from(field.id, (_, k) => k).sort((a, b) => field.size[a] - field.size[b]) : null), [field]);
  const layer = (k) => (el) => { L.current[k] = el; };
  const paint = useRef(() => {});

  // ---------- pintar un fotograma
  useLayoutEffect(() => {
    const box = root.current, cv = canvas.current, ctx = cv.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)"), fine = matchMedia("(pointer: fine)");
    let W = 0, H = 0, dpr = 1, rest = null, raf = 0, last = 0, dead = false;
    const chart = () => { const phone = W < 760; return phone ? { x: 18, y: H * 0.4, w: W - 36, h: H * 0.47 } : { x: W * 0.4, y: H * 0.17, w: W * 0.55, h: H * 0.68 }; };
    const measure = () => {
      W = stage.current.clientWidth; H = stage.current.clientHeight; stage.current.style.setProperty("--head", (document.querySelector("header.top")?.offsetHeight || 60) + 14 + "px"); dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); rest = null;
      const c = chart(); stage.current.style.setProperty("--cx", c.x + "px"); stage.current.style.setProperty("--cy", c.y + "px"); stage.current.style.setProperty("--cw", c.w + "px"); stage.current.style.setProperty("--ch", c.h + "px");
    };
    // las que no pasan los filtros no se mueven: se dibujan una sola vez
    const backdrop = () => {
      rest = document.createElement("canvas"); rest.width = cv.width; rest.height = cv.height;
      const c = rest.getContext("2d"); c.fillStyle = `rgb(${STAR})`;
      for (let k = 0; k < field.rest.length; k++) { const [x, y, z] = restAt(field.rest[k]); c.globalAlpha = 0.07 + 0.36 * z * z * z; const s = (0.7 + 0.5 * z) * dpr; c.fillRect(x * cv.width, y * cv.height, s, s); }
    };
    const stars = (p) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      if (!field) return;
      const out = 1 - ramp(p, 0.84, 0.89); if (out <= 0) return;
      const drift = -0.05 * ramp(p, 0, 0.45) * cv.height;
      const dim = 1 - 0.94 * ramp(p, 0.31, 0.44);
      const back = dim * out * (1 - ramp(p, 0.54, 0.64)) * (0.55 + 0.45 * ramp(p, 0.04, 0.26));
      if (back > 0.01) { if (!rest) backdrop(); ctx.globalAlpha = back; ctx.drawImage(rest, 0, drift); ctx.drawImage(rest, 0, drift + cv.height); }
      const m = ramp(p, 0.56, 0.71), c = chart(), glow = 0.62 + 0.38 * ramp(p, 0.3, 0.44);
      for (let t = 0; t < 3; t++) {
        const k0 = t === 2 ? ramp(p, 0.3, 0.38) : m, rgb = STAR.map((v, j) => Math.round(v + (TONES[t][j] - v) * k0));
        ctx.fillStyle = `rgb(${rgb})`;
        for (let far = 0; far < 2; far++) { // dos pasadas: primero las atenuadas por el sector elegido
          const picked = sector >= 0; if (!picked && far === 0) continue;
          const full = out * glow * (picked && far === 0 ? 0.05 : 1 - 0.25 * m * (t === 2 ? 0 : 1)); let shade = -1;
          for (const k of order) { // de menor a mayor: las grandes brillan más y quedan encima
            if (field.tone[k] !== t || (picked && (field.sector[k] === sector) !== (far === 1))) continue;
            const q = Math.floor(field.size[k] * 6); if (q !== shade) { shade = q; ctx.globalAlpha = full * Math.min(1, 0.42 + 0.14 * q + (picked && far ? 0.6 : 0.35) * m); }
            const s = (0.9 + 2.1 * field.size[k] + (picked && far ? 1.5 : 0.7) * m) * dpr * (W < 760 ? 1 - 0.3 * m : 1), lag = clamp01(m * 1.35 - 0.35 * field.sx[k]);
            const x = field.sx[k] * W * (1 - lag) + (c.x + field.mx[k] * c.w) * lag, y = (field.sy[k] * H * 1.05 + drift / dpr) * (1 - lag) + (c.y + field.my[k] * c.h) * lag;
            ctx.fillRect(x * dpr - s / 2, y * dpr - s / 2, s, s);
          }
        }
      }
      ctx.globalAlpha = 1;
    };
    const put = (k, y, x = 0, s = 1, o = 1) => {
      const el = L.current[k]; if (!el) return;
      const hide = o <= 0.001; el.style.visibility = hide ? "hidden" : "visible"; if (hide) return;
      el.style.transform = `translate3d(${x.toFixed(2)}%,${y.toFixed(2)}%,0) scale(${s.toFixed(4)})`; el.style.opacity = o;
    };
    const draw = () => {
      const v = view.current, p = v.p, mx = v.mx, my = v.my, down = ramp(p, 0.05, 0.32), rise = ramp(p, 0.42, 0.52), fly = ramp(p, 0.54, 0.68), dawn = ramp(p, 0.84, 0.97);
      put("sky", 0, 0, 1, down < 1 ? 1 : 0); put("deep", 4 * down - 4, 0, 1.06, ramp(p, 0.1, 0.3) * (dawn < 1 ? 1 : 0));
      put("title", 26 * down, mx * 0.25, 1, 1 - ramp(p, 0.05, 0.17));
      put("peak", 72 * down, mx * -0.25, 1, down < 1 ? 1 : 0); put("mid", 1 + 98 * down, mx * -0.6, 1.02, down < 1 ? 1 : 0); put("near", 7 + 120 * down + my * -0.5, mx * -1.5, 1.08, down < 1 ? 1 : 0);
      // la cúpula llega desde abajo y la cámara sale por la abertura
      put("dome", 104 * (1 - rise), mx * -0.8, 1.02 + 2.1 * fly, p > 0.42 && fly < 1 ? 1 : 0);
      put("dawn", 0, mx * 0.2, 1.02, dawn > 0 ? 1 : 0); if (L.current.dawn) L.current.dawn.style.setProperty("--d", (dawn * 140 - 40).toFixed(1) + "%");
      put("crest", 46 * (1 - ramp(p, 0.86, 0.98)), mx * -0.9, 1.05, dawn > 0 ? 1 : 0);
      stage.current.style.setProperty("--map", ramp(p, 0.68, 0.74) * (1 - ramp(p, 0.84, 0.88)));
      stars(p);
      const b = beatOf(p); if (b !== v.beat) { v.beat = b; setBeat(b); setTip(null); }
    };
    const target = () => { const max = box.scrollHeight - box.clientHeight, p = max > 0 ? clamp01(box.scrollTop / max) : 0; return still.matches ? STOPS.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a)) : p; };
    // el suavizado depende del tiempo y no de los fotogramas: se siente igual en un equipo lento
    const step = (now) => {
      raf = 0; if (dead) return;
      const dt = Math.min(100, Math.max(1, now - (last || now - 16))); last = now;
      const v = view.current, soft = still.matches ? 1 : 1 - Math.exp(-dt / 75), ease = 1 - Math.exp(-dt / 170); v.at = target();
      v.p += (v.at - v.p) * soft; if (Math.abs(v.at - v.p) < 0.0004) v.p = v.at;
      v.mx += (v.tx - v.mx) * ease; v.my += (v.ty - v.my) * ease;
      draw();
      if (v.p !== v.at || Math.abs(v.tx - v.mx) > 0.01 || Math.abs(v.ty - v.my) > 0.01) wake(); else last = 0;
    };
    const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(step); };
    const move = (e) => { if (still.matches || !fine.matches) return; const r = box.getBoundingClientRect(); view.current.tx = (2 * (e.clientX - r.left)) / r.width - 1; view.current.ty = (2 * (e.clientY - r.top)) / r.height - 1; wake(); };
    const size = new ResizeObserver(() => { measure(); draw(); });
    size.observe(stage.current); box.addEventListener("scroll", wake, { passive: true }); box.addEventListener("pointermove", move, { passive: true }); still.addEventListener("change", wake);
    measure(); view.current.beat = undefined; view.current.p = target(); draw();
    paint.current = { chart, wake };
    return () => { dead = true; cancelAnimationFrame(raf); size.disconnect(); box.removeEventListener("scroll", wake); box.removeEventListener("pointermove", move); still.removeEventListener("change", wake); };
  }, [field, sector]);

  const goTo = (p) => { const el = root.current; el.focus({ preventScroll: true }); el.scrollTo({ top: p * (el.scrollHeight - el.clientHeight), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  const point = (e) => {
    if (!field) return -1; const r = stage.current.getBoundingClientRect();
    if (beat === 1) return nearestSky(field, e.clientX - r.left, e.clientY - r.top, r.width, r.height, -0.05 * ramp(view.current.p, 0, 0.45), e.pointerType === "touch" ? 30 : 20);
    if (beat !== 2 || view.current.p < 0.7) return -1; return nearest(field, e.clientX - r.left, e.clientY - r.top, paint.current.chart(), e.pointerType === "touch" ? 26 : 13, sector);
  };
  const hover = (e) => { if (e.pointerType === "touch") return; const k = point(e); setTip((t) => (k < 0 ? null : t?.k === k ? t : { k })); };
  const tap = (e) => { const k = point(e); if (k < 0) return setTip(null); if (e.pointerType === "touch" && tip?.k !== k) return setTip({ k, touch: true }); if (beat === 1) openGalaxy({ i: field.id[k] }); else setSel(field.id[k]); };
  useEffect(() => { setTip(null); }, [field, sector]);

  const c = tip && field && paint.current.chart(), i = tip && field ? field.id[tip.k] : -1;
  const recent = useMemo(() => (D ? watch.recent.map((s) => D.sym.indexOf(s)).filter((k) => k >= 0).slice(0, 5) : []), [D, watch.recent]);
  const following = new Set(watch.lists.flatMap((l) => l.syms)).size, off = (b) => (beat === b ? {} : { inert: "" });
  const best = field ? ranked.slice(0, 5) : [];
  const ticks = (range, list, f) => list.filter((v) => v > range[0] && v < range[1]).map((v) => [v, 100 * f(v)]);

  return (
    <main className={"main cv" + (D ? "" : " idle")} ref={root} tabIndex={-1} aria-label="Portada">
      <div className="cv-track"><div className={"cv-stage b" + beat} ref={stage} onPointerMove={hover} onPointerLeave={(e) => { if (e.pointerType !== "touch") setTip(null); }}>
        <div className="cv-plate" aria-hidden="true"><div ref={layer("sky")} className="cv-layer"><Plate name="noche-cielo" /></div><div ref={layer("deep")} className="cv-layer"><Plate name="cielo-profundo" /></div></div>
        <canvas ref={canvas} className={"cv-stars" + (tip ? " hit" : "")} onPointerUp={tap} aria-hidden="true" />
        <div className="cv-plate" aria-hidden="true">
          <div ref={layer("title")} className="cv-layer cv-title"><span>Asymmetric</span></div>
          <div ref={layer("peak")} className="cv-layer"><Plate name="noche-volcan" /></div>
          <div ref={layer("mid")} className="cv-layer"><Plate name="noche-observatorio" /></div>
          <div ref={layer("near")} className="cv-layer"><Plate name="noche-paramo" /></div>
          {D && <><div ref={layer("dome")} className="cv-layer cv-dome"><Plate name="cupula" /></div>
            <div ref={layer("dawn")} className="cv-layer cv-dawn"><Plate name="amanecer" /></div>
            <div ref={layer("crest")} className="cv-layer"><Plate name="amanecer-cresta" /></div></>}
        </div>

        <section className="cv-beat cv-start" {...off(0)}>
          {D ? <Finder hints={hints} open={search} live={beat === 0} /> : <div className="cv-load" role="status"><p>Cargando las acciones de todo el mundo…</p><div className="progress"><i style={{ width: Math.round((progress || 0) * 100) + "%" }} /></div></div>}
          {field && <div className="cv-links"><button onClick={() => openGalaxy()}>Entrar en la galaxia</button><button onClick={() => goTo(0.76)}>Ver el mapa de asimetría</button><button onClick={() => bang("full")}>Qué puedo hacer aquí</button></div>}
        </section>

        {D && <>
          <section className="cv-beat cv-sky" {...off(1)}>
            <h2>Cada estrella es una empresa en bolsa</h2>
            <p>Son {num(D.n)} acciones de {meta.countries.length} países. Se apagan las que no pasan tus filtros{field ? <> y quedan <b>{num(field.m)}</b>. Las verdes, <b>{num(field.doubles)}</b>, al menos se duplican en el caso base del modelo.</> : "."}</p>
            <div className="cv-links"><button onClick={() => openGalaxy()}>Viajar entre ellas</button></div>
            {best.length > 0 && <p className="cv-hint">Pasa el cursor por el cielo: cada punto tiene nombre. Púlsalo y vuelas hasta esa empresa.</p>}
          </section>

          <section className="cv-beat cv-map" {...off(2)}>
            <h2>Lo que puedes ganar frente a lo que puedes perder</h2>
            <p>Más arriba, mejor caso base. Más a la derecha, menos daño si sale mal. Pulsa un punto para abrir su ficha.</p>
            <label className="cv-pick"><span>Resaltar sector</span><select value={sector} onChange={(e) => setSector(+e.target.value)}><option value={-1}>Todos</option>{meta.sectors.map((_, k) => ({ k, l: meta.sectorEs[k] })).filter((x) => x.l).sort((a, b) => a.l.localeCompare(b.l)).map((x) => <option key={x.k} value={x.k}>{x.l}</option>)}</select></label>
            <div className="cv-best"><span>Primeras del ranking</span>{best.map((k) => <button key={k} title={D.name[k]} onClick={() => setSel(k)}>{D.ticker[k]}<small>{D.name[k]}</small></button>)}</div>
            <small>Proyección del modelo a {R?.model?.horizon ?? 5} años, sin calibrar: en el pasado esperó más de lo que ocurrió. Los extremos se dibujan en el borde.</small>
          </section>
          <div className="cv-axes" aria-hidden="true">
            {ticks(RY, [0.5, 1, 2, 5], toY).map(([v, t]) => <div key={v} className={"cv-y" + (v === 1 ? " one" : "")} style={{ top: t + "%" }}><span>{num(v)}×</span></div>)}
            {ticks(RX, [0.1, 0.25, 0.5, 1], toX).map(([v, t]) => <div key={v} className={"cv-x" + (v === 1 ? " one" : "")} style={{ left: t + "%" }}><span>{num(v)}×</span></div>)}
            <em className="cv-ly">Caso base</em><em className="cv-lx">Caso bajista</em>
          </div>
          {tip && beat === 1 && i >= 0 && <div className="cv-tip" style={{ left: field.sx[tip.k] * stage.current.clientWidth, top: (field.sy[tip.k] * 1.05 - 0.05 * ramp(view.current.p, 0, 0.45)) * stage.current.clientHeight }} data-side={field.sx[tip.k] > 0.7 ? "l" : "r"}><i /><div><b>{D.ticker[i]}</b> {D.name[i]}<span>{meta.industryEs[D.industry[i]]}</span><span>{tip.touch ? "Toca otra vez para viajar" : "Pulsa para viajar"}</span></div></div>}
          {tip && beat === 2 && c && i >= 0 && <div className="cv-tip" style={{ left: c.x + field.mx[tip.k] * c.w, top: c.y + field.my[tip.k] * c.h }} data-side={field.mx[tip.k] > 0.6 ? "l" : "r"}><i /><div><b>{D.ticker[i]}</b> {D.name[i]}<span>Base {fmtX(R.base[i])} · Bajista {fmtX(R.bear[i])}</span>{tip.touch && <span>Toca otra vez para abrir</span>}</div></div>}

          <section className="cv-beat cv-end" {...off(3)}>
            <h2>Sigue donde lo dejaste</h2>
            <div className="cv-card">
              {recent.length > 0 && <div className="cv-recent"><span>Vistas hace poco</span>{recent.map((k) => <button key={k} title={D.name[k]} onClick={() => setSel(k)}>{D.ticker[k]}<small>{D.name[k]}</small></button>)}</div>}
              <p>{following ? `Sigues ${num(following)} ${following === 1 ? "empresa" : "empresas"}` : "Aún no sigues ninguna empresa"}{journal.size ? ` y tienes ${num(journal.size)} ${journal.size === 1 ? "anotación" : "anotaciones"}.` : ". En cada ficha puedes guardar una nota y tu precio de compra."}</p>
              <div className="cv-go"><button className="btn primary" onClick={() => openTab("home")}>Abrir Mi panel</button><button className="btn" onClick={() => openTab("screener")}>Filtrar la lista completa</button><button className="btn" onClick={() => goTo(0)}>Buscar otra idea</button></div>
            </div>
          </section>
        </>}
      </div></div>
    </main>
  );
}
