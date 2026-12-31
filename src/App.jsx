import React, { lazy, Suspense, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useReveal } from "./components/CompanyWorld.jsx";
import { loadData, ensureMetrics } from "./data.js";
import { CORE_IDS, runModel, passesFilters, DEFAULT_FILTERS, detail } from "./engine.js";
import { strategies as PRESETS } from "./adaptive.js";
import { buildWeights, portfolioDistribution } from "./model.js";
import {defaultsML,validML} from "./ml/research.js";
import Home from "./components/Home.jsx";
import { visit } from "./watch.js";
import { useBook, useVigil } from "./investor/hooks.js";
import { addPosition, addAlert } from "./investor/store.js";
import { getFile, fileUrl } from "./ml/research.js";
import { loadHistory } from "./search/history.js";
import Dock from "./terminal/Dock.jsx";
import Ideas from "./components/Ideas.jsx";
import TopSearch from "./components/TopSearch.jsx";
import Cover from "./components/Cover.jsx";
import BigBang, { BangContext, firstBang } from "./components/BigBang.jsx";
import { MAX_QUERY } from "./search/parse.js";
import { TABS } from "./tabs.js";
import Sidebar from "./components/Sidebar.jsx";
import Screener from "./components/Screener.jsx";
import { encodeState, decodeHash, applyShared, shareUrl, shareLink, MAX_COMPARE } from "./share.js";
import { saveCustomModel } from "./customModel.js";
import { useCalTables, calDist, calKelly, calOutcomes, theoryOf, RF_ANNUAL } from "./calibration.js";

// Las vistas pesadas se descargan al abrirlas
const MLResearch = lazy(() => import("./components/MLResearch.jsx"));
const Detail = lazy(() => import("./components/Detail.jsx"));
const Portfolio = lazy(() => import("./components/Portfolio.jsx"));
const Metrics = lazy(() => import("./components/Metrics.jsx"));
const Method = lazy(() => import("./components/Method.jsx"));
const Track = lazy(() => import("./components/Track.jsx"));
const Backtest = lazy(() => import("./components/Backtest.jsx"));
const GalaxyTab = lazy(() => import("./components/Galaxy.jsx"));
const Compare = lazy(() => import("./components/Compare.jsx"));


const STORE = "asymmetric-settings-v4";
const defaultSettings = () => ({
  preset: "adaptive",
  weights: {},
  params: { ...PRESETS.adaptive.params },
  horizon: 5,
  nPicks: 5,
  weighting: "kelly",
  distMode: "cal", // "cal" = distribución histórica calibrada · "model" = escenarios del modelo
  maxW: 0.4,
  rankBy: "score",
  capital: 10000,
  maxPerIndustry: 2,
  excluded: [],
  columns: ["rev_g", "gm", "fcf_yield"],
  filters: { ...DEFAULT_FILTERS },
});
const CMP_STORE = "asymmetric-compare-v1";
function loadCmp() {
  try {
    const a = JSON.parse(localStorage.getItem(CMP_STORE));
    if (Array.isArray(a)) return a.filter((x) => typeof x === "string").slice(0, MAX_COMPARE);
  } catch {}
  return [];
}
function clearHash() {
  try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch {}
}
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE));
    if (s && s.weights) return { ...defaultSettings(), ...s, filters: { ...DEFAULT_FILTERS, ...s.filters } };
  } catch {}
  return defaultSettings();
}

function Main({ onWorld, onProgress, onFail }) {
  const [ask, setAsk] = useState(0); // sube cuando alguien pide abrir el buscador desde la presentación
  const [D, setD] = useState(null);
  const [meta, setMeta] = useState(null);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState(null);
  const [settings, setSettings] = useState(loadSettings);
  const [computed, setR] = useState(null);
  const R = computed?.model?.params === settings.params && computed.model.horizon === settings.horizon && computed.model.weights === settings.weights ? computed : null;
  const [busy, setBusy] = useState(false);
  const [dataVer, setDataVer] = useState(0);
  const [tab, setTab] = useState("ideas");
  const [ideaQuery, setIdeaQuery] = useState("");
  const cover = tab === "ideas" && !ideaQuery; // sin consulta, "Buscar ideas" muestra la portada
  const [voyage, setVoyage] = useState(null); // destino al entrar en la galaxia: {i} o {ids, title}
  const openGalaxy = useCallback((to) => { setVoyage(to ?? null); setSel(null); setTab("galaxy"); }, []);
  const openIdea = useCallback((q) => { setIdeaQuery(q); setTab("ideas"); setSel(null); }, []);
  const [mlState,setMlState]=useState(defaultsML);
  const patchML=useCallback(p=>setMlState(s=>validML({...s,...p})),[]);
  const [sel, setSel] = useState(null);
  const [sort, setSort] = useState({ key: "rank", dir: -1 });
  const [sideOpen, setSideOpen] = useState(false);
  const [cmp, setCmp] = useState(loadCmp); // símbolos (p. ej. "NASDAQ:NVDA") a comparar
  const [cmpOpen, setCmpOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  // Aplica un link compartido (#v1.…): sobreescribe los ajustes guardados y abre pestaña/empresa/comparación.
  const applyHash = useCallback((D, meta) => {
    const o = decodeHash(window.location.hash);
    if (!o) return;
    const r = applyShared(o, defaultSettings(), meta, D);
    if (r.settings) setSettings(r.settings);
    if (r.tab) setTab(r.tab);
    if (r.tab==="ml")setMlState(validML(o.ml));
    if (r.tab === "ideas" && typeof o.q === "string") setIdeaQuery(o.q.slice(0, MAX_QUERY));
    if (r.cmp.length) setCmp(r.cmp);
    setCmpOpen(r.cv);
    setSel(r.sym ? D.sym.indexOf(r.sym) : null);
    clearHash();
  }, []);

  useEffect(() => {
    loadData(setProgress).then(({ D, meta }) => {
      try { applyHash(D, meta); } catch {}
      setD(D); setMeta(meta);
    }).catch((e) => setErr(String(e)));
  }, [applyHash]);
  useEffect(() => {
    if (!D || !meta) return;
    const on = () => { try { applyHash(D, meta); } catch {} };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [D, meta, applyHash]);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch {} }, [settings]);
  // cada cambio estando en "Personalizado" queda guardado para la sesión (para poder ir a otra teoría y volver)
  useEffect(() => { if (settings.preset === "custom") saveCustomModel(settings.weights, settings.params); }, [settings.preset, settings.weights, settings.params]);
  useEffect(() => { try { localStorage.setItem(CMP_STORE, JSON.stringify(cmp)); } catch {} }, [cmp]);

  const showToast = useCallback((t) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);
  const doShare = useCallback(async (extra = {}, title = "Asymmetric · screener de multibaggers") => {
    const url = shareUrl(encodeState(settings, defaultSettings(), { tab, cmp, ml:tab==='ml'?mlState:null, q:tab==='ideas'?ideaQuery:null, ...extra }));
    const r = await shareLink(url, title);
    if (r === "copied") showToast("Link copiado");
    else if (r === "failed") window.prompt("Copia este link:", url);
  }, [settings, tab, cmp, mlState, ideaQuery, showToast]);
  const toggleCmp = useCallback((sym) => {
    setCmp((c) => {
      if (c.includes(sym)) return c.filter((x) => x !== sym);
      if (c.length >= MAX_COMPARE) return c;
      return [...c, sym];
    });
  }, []);
  useEffect(() => { if (D && sel != null) visit(D.sym[sel]); }, [D, sel]);
  const cmpSet = useMemo(() => new Set(cmp), [cmp]);

  const update = useCallback((patch) => setSettings((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) })), []);

  // métricas que deben estar cargadas
  const neededMetrics = useMemo(() => {
    const ids = new Set([...Object.keys(settings.weights).filter((k) => settings.weights[k] > 0), ...settings.columns, ...settings.filters.ranges.map((r) => r.id)]);
    return [...ids];
  }, [settings.weights, settings.columns, settings.filters.ranges]);
  useEffect(() => {
    if (!D) return;
    ensureMetrics(D, neededMetrics).then((changed) => { if (changed) setDataVer((v) => v + 1); }).catch(()=>showToast("No se pudo cargar una métrica. Reintenta la selección."));
  }, [D, neededMetrics]);

  // Mantener el navegador disponible mientras cambian los pesos y el horizonte.
  const worker=useRef(null), generation=useRef(0);
  useEffect(()=>{
    if(!D || typeof Worker==="undefined") return;
    try { worker.current=new Worker(new URL("./model.worker.js",import.meta.url),{type:"module"}); }
    catch { worker.current=null; }
    return ()=>worker.current?.terminate();
  },[D]);
  const inputsReady = !!D && Object.keys(settings.weights).every(k=>!settings.weights[k] || D.cols[k]);
  useEffect(()=>{
    if(!D || !inputsReady) return;
    const version=++generation.current;
    setBusy(true);
    const model={preset:settings.preset,weights:settings.weights,params:settings.params,horizon:settings.horizon};
    const accept=result=>{ if(generation.current===version){setR({...result,model});setBusy(false);} };
    const fallback=()=>{
      worker.current?.terminate();
      worker.current=null;
      const started=performance.now();
      const result=runModel(D,model);
      result.ms=performance.now()-started;
      accept(result);
    };
    const timer=setTimeout(()=>{
      const w=worker.current;
      if(!w) return fallback();
      const extra=Object.fromEntries(Object.keys(model.weights).filter(k=>!CORE_IDS.includes(k)).map(k=>[k,D.cols[k]]));
      w.onmessage=({data})=>{ if(data.version===version) accept(data.result); };
      w.onerror=fallback;
      w.postMessage({D:w.sent?null:{...D,cols:Object.fromEntries(CORE_IDS.map(k=>[k,D.cols[k]]))},extra,settings:model,version});
      w.sent=true;
    },150);
    return ()=>clearTimeout(timer);
  },[D,inputsReady,settings.preset,settings.weights,settings.params,settings.horizon]);

  // universo filtrado y ordenado por la métrica de ranking
  const rankKey = settings.rankBy;
  const rankVal = useCallback((i) => {
    if (!R) return NaN;
    if (rankKey === "score") return R.score[i];
    if (rankKey === "elog") return R.elog[i];
    if (rankKey === "kelly") return Number.isNaN(R.cagr[i]) ? NaN : R.kellyRaw[i] * (1 + R.cagr[i]);
    return R.cagr[i];
  }, [R, rankKey]);

  // ranked = ranking completo con tus filtros (SIN el buscador): define el puesto real de cada empresa y el portafolio.
  const ranked = useMemo(() => {
    if (!D || !R) return [];
    const F = { ...settings.filters, search: "" };
    const idx = [];
    for (let i = 0; i < D.n; i++) if (passesFilters(D, i, F) && !R.flagged[i] && Number.isFinite(R.E[i])) idx.push(i);
    idx.sort((a, b) => {
      const va = rankVal(a), vb = rankVal(b);
      const na = Number.isNaN(va), nb = Number.isNaN(vb);
      if (na !== nb) return na ? 1 : -1;
      return vb - va;
    });
    return idx;
  }, [D, R, settings.filters.mcapMin, settings.filters.mcapMax, settings.filters.liqMin, settings.filters.requireRevenue, settings.filters.commonOnly,
    settings.filters.confMin, settings.filters.accessibleOnly, settings.filters.sectors, settings.filters.countries, settings.filters.exchanges,
    settings.filters.excludeIndustries, settings.filters.ranges, rankVal, dataVer]);
  const held=useMemo(()=>{
    if(!D || !R) return [];
    const F={...settings.filters,search:""};
    const rows=[];
    for(let i=0;i<D.n;i++) if(R.flagged[i] && passesFilters(D,i,F)) rows.push(i);
    return rows.sort((a,b)=>D.cols.mcap[b]-D.cols.mcap[a]);
  },[D,R,settings.filters,dataVer]);
  // lo que se ve en la tabla: el ranking filtrado por el buscador, más (al final) las coincidencias que NO pasan tus filtros
  const searchQ = (settings.filters.search || "").trim().toLowerCase();
  const shown = useMemo(() => {
    if (!D || !searchQ) return { list: ranked, outside: 0 };
    const hit = (i) => D.ticker[i].toLowerCase().includes(searchQ) || D.name[i].toLowerCase().includes(searchQ);
    const inR = ranked.filter(hit);
    const inSet = new Set(inR);
    const out = [];
    for (let i = 0; i < D.n && out.length < 200; i++) if (!inSet.has(i) && hit(i)) out.push(i);
    out.sort((x, y) => (D.cols.mcap[y] || 0) - (D.cols.mcap[x] || 0));
    return { list: [...inR, ...out], outside: out.length };
  }, [D, ranked, searchQ]);

  // ---- Calibración: percentil del ranking (por crecimiento geométrico esperado, sobre el universo con filtros por
  // defecto, igual que el backtest) → distribución histórica realizada. Se precalcula en una rejilla de percentiles.
  const CT = useCalTables();
  const cal = useMemo(() => {
    if (!CT || !R || !D) return null;
    const theory = theoryOf(settings), H = settings.horizon;
    if (!theory || !CT.tables[theory] || !CT.horizons.includes(H)) return null;
    if (Object.keys(PRESETS[theory].params).some(k=>settings.params[k]!==PRESETS[theory].params[k]) || settings.params.inflAdj===false) return null;
    const ref = [];
    for (let i = 0; i < D.n; i++) if (!Number.isNaN(R.elog[i]) && passesFilters(D, i, DEFAULT_FILTERS)) ref.push(R.elog[i]);
    ref.sort((a, b) => a - b);
    const N = ref.length;
    if (N < 50) return null;
    const pctOfVal = (v) => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (ref[m] < v) lo = m + 1; else hi = m; } return Math.min(1, Math.max(0, lo / (N - 1))); };
    const G = 401;
    const grid = Array.from({ length: G }, (_, k) => calDist(CT, theory, H, k / (G - 1)));
    const gk = grid.map((d) => calKelly(d, H));
    const n = D.n, mk = () => new Float32Array(n).fill(NaN);
    const pct = mk(), med = mk(), mean = mk(), pLoss = mk(), p2x = mk(), p5x = mk(), p10x = mk(), kelly = mk();
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(R.elog[i])) continue;
      const p = pctOfVal(R.elog[i]);
      const d = grid[Math.round(p * (G - 1))];
      pct[i] = p; med[i] = d.cagrMed; mean[i] = d.cagrMean; pLoss[i] = d.pLoss; p2x[i] = d.p2x; p5x[i] = d.p5x; p10x[i] = d.p10x; kelly[i] = gk[Math.round(p * (G - 1))];
    }
    const distAt = (p, h = H) => calDist(CT, theory, h, p);
    return { CT, theory, H, N, pct, med, mean, pLoss, p2x, p5x, p10x, kelly, distAt, distOf: (i) => (Number.isNaN(pct[i]) ? null : distAt(pct[i])), universe: grid[Math.round(0.5 * (G - 1))] };
  }, [CT, R, D, settings.preset, settings.horizon, settings.params]);

  const rankPos = useMemo(() => { const m = new Int32Array(D ? D.n : 0).fill(-1); ranked.forEach((i, k) => (m[i] = k)); return m; }, [ranked, D]);

  // portafolio
  const useCal = settings.distMode !== "model" && !!cal;
  const portfolio = useMemo(() => {
    if (!D || !R || !ranked.length) return null;
    const excl = new Set(settings.excluded);
    const perInd = {};
    const picks = [];
    for (const i of ranked) {
      if (picks.length >= settings.nPicks) break;
      if (Number.isNaN(R.cagr[i]) || excl.has(D.sym[i])) continue;
      if (settings.maxPerIndustry > 0) {
        const k = D.industry[i];
        if ((perInd[k] || 0) >= settings.maxPerIndustry) continue;
        perInd[k] = (perInd[k] || 0) + 1;
      }
      const ev = detail(D, i, settings, R);
      if (!ev) continue;
      const cd = cal ? cal.distOf(i) : null;
      picks.push({ i, ind: D.industry[i], sec: D.sector[i], ...ev, modelOutcomes: ev.outcomes, score: R.score[i], cal: cd, calKelly: cd ? calKelly(cd, settings.horizon) : NaN,
        outcomes: useCal && cd ? calOutcomes(cd) : ev.outcomes });
    }
    if (!picks.length) return null;
    const H = settings.horizon;
    const rfAt = (t) => Math.pow(1 + RF_ANNUAL, t);
    const w = buildWeights(picks, settings.weighting, settings.maxW, { cash: rfAt(H) });
    const dist = portfolioDistribution(picks, w, 6000, undefined, rfAt(H));
    const cashW = dist.cash;
    const steps = picks[0]?.paths.exp.length || 0;
    let path, pathBull, pathBase, pathBear;
    if (useCal && picks.every((p) => p.cal)) {
      // año por año con la distribución calibrada a ese horizonte (media, mediana y percentiles 10/90 del portafolio)
      const yr = Array.from({ length: steps }, (_, t) => {
        const h = Math.min(t + 1, H);
        if(h === H) return dist;
        const pk = picks.map((p) => ({ ...p, outcomes: calOutcomes(cal.distAt(cal.pct[p.i], h)) }));
        return portfolioDistribution(pk, w, 3000, undefined, rfAt(h));
      });
      path = yr.map((d) => d.mean); pathBull = yr.map((d) => d.p90); pathBase = yr.map((d) => d.median); pathBear = yr.map((d) => d.p10);
    } else {
      const cashPath = (t) => cashW * rfAt(Math.min(t + 1, H));
      path = Array.from({ length: steps }, (_, t) => cashPath(t) + picks.reduce((s, p, j) => s + w[j] * p.paths.exp[t], 0));
      pathBull = Array.from({ length: steps }, (_, t) => cashPath(t) + picks.reduce((s, p, j) => s + w[j] * p.paths.bull[t], 0));
      pathBase = Array.from({ length: steps }, (_, t) => cashPath(t) + picks.reduce((s, p, j) => s + w[j] * p.paths.base[t], 0));
      pathBear = Array.from({ length: steps }, (_, t) => cashPath(t) + picks.reduce((s, p, j) => s + w[j] * p.paths.bear[t], 0));
    }
    return { picks, w, cash: cashW, dist, path, pathBull, pathBase, pathBear, mode: useCal ? "cal" : "model" };
  }, [D, R, ranked, cal, useCal, settings.nPicks, settings.weighting, settings.maxW, settings.excluded, settings.maxPerIndustry, settings.horizon, settings.params]);
  const pickSet = useMemo(() => new Set(portfolio?.picks.map((p) => p.i) || []), [portfolio]);

  const state = useBook(D, R, meta), vigil = useVigil(D, R, meta, settings);
  const leave = useCallback(() => { setSel(null); setCmpOpen(false); }, []);
  // lo que la terminal puede leer y hacer; los archivos se piden solo cuando una orden los necesita
  const terminal = useMemo(() => D && meta && ({ D, meta, R, ranked, rankPos, settings, tabs: TABS,
    load: { metrics: (ids) => ensureMetrics(D, ids), returns: () => getFile(fileUrl("/returns-monthly.json", "2")), history: loadHistory, themes: () => getFile(fileUrl("/data/search/themes.json", meta.builtAt)).then((t) => { if (t.builtAt !== meta.builtAt) throw Error("versión"); return t; }) },
    act: { open: setSel, goTab: (k) => { setSel(null); setTab(k); }, addPosition, addAlert } }), [D, meta, R, ranked, rankPos, settings]);

  const shell = useRef(null); useReveal(shell, !!(D && meta));
  useEffect(() => { const b = shell.current?.querySelector(".tabs [aria-current]"), n = b?.parentElement; if (n) n.scrollTo({ left: b.offsetLeft - n.offsetLeft - n.clientWidth / 2 + b.offsetWidth / 2, behavior: "smooth" }); }, [tab, !!D]);
  useEffect(() => { onProgress(progress); }, [progress]);
  useEffect(() => { if (err) onFail(); }, [err]);
  const born = !!(D && meta && R && ranked?.length); // se avisa una sola vez: el Big Bang no necesita los recálculos posteriores
  useEffect(() => { if (born) onWorld({ D, meta, ranked, act: { open: setSel, tab: (k) => { setSel(null); setTab(k); if (k === "ideas") setAsk((n) => n + 1); } } }); }, [born]);

  if (err) return <div className="loading"><div>Error cargando datos: {err}</div></div>;
  if ((!D || !meta) && !window.location.hash) return (
    <div className="app on-cover">
      <header className="top"><Brand /></header>
      <Cover progress={progress} />
    </div>
  );
  if (!D || !meta) {
    return (
      <div className="loading">
        <div>
          <Logo />
          <h2 style={{ color: "var(--text)", margin: "10px 0 4px" }}>Asymmetric</h2>
          <div>Cargando {meta?.n?.toLocaleString("es") || "≈49,000"} acciones de todo el mundo…</div>
          <div className="progress" style={{ margin: "12px auto" }}><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <div className="small">{Math.round(progress * 100)}%</div>
        </div>
      </div>
    );
  }

  const fetched = new Date(meta.fetchedAt);
  return (
    <div ref={shell} className={"app with-dock" + (cover || tab === "galaxy" ? " on-cover" : "")}>
      <header className="top">
        <Brand />
        <nav className="tabs">
          {TABS.map(([k, l, why]) => (
            <button key={k} title={why} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => {if (k === "ideas" && tab === "ideas") setIdeaQuery(""); setTab(k); setSideOpen(false);}}>{l}</button>
          ))}
        </nav>
        {["screener","portfolio"].includes(tab)&&<button className="btn small mobile-toggle" onClick={() => setSideOpen((o) => !o)}>⚙ Ajustes</button>}
        <div className="spacer" />
        <TopSearch D={D} meta={meta} onOpen={setSel} onIdea={openIdea} sections={TABS} onLeave={() => { setSel(null); setCmpOpen(false); }} onSection={(k) => { setSel(null); setTab(k); setSideOpen(false); }} />
        <div className="stat">
          <div><b>{D.n.toLocaleString("es")}</b> acciones · <b>{meta.countries.length}</b> países · <b>{meta.exchanges.length}</b> bolsas</div>
          <div>Datos al {fetched.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })} · {busy ? <span className="calc">calculando…</span> : <>modelo en {Math.round(R?.ms || 0)} ms</>}</div>
        </div>
        <button className="btn small top-act" onClick={() => doShare()} title="Copiar un enlace con tus ajustes actuales" aria-label="Compartir"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8" /></svg><span>Compartir</span></button>
        <a className="btn small top-act" aria-label="Descargar Excel ADN" href="/Universo_Global_Multibagger.xlsx" title="Exportación del modelo clásico ADN a 5 años" download><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 11l4 4 4-4M4 19h16" /></svg><span>Excel ADN</span></a>
        <ThemeButton />
      </header>

      <Suspense fallback={<main className="main"><div className="loading">Cargando…</div></main>}>
      {tab === "home" && <Home D={D} meta={meta} R={R} ranked={ranked} rankPos={rankPos} setSel={setSel} openTab={setTab} cmpSet={cmpSet} toggleCmp={toggleCmp} full={cmp.length >= MAX_COMPARE} state={state} vigil={vigil} />}
      {tab === "ideas" && <Ideas D={D} meta={meta} R={R} ranked={ranked} query={ideaQuery} setQuery={setIdeaQuery} ask={ask} setSel={setSel} cmpSet={cmpSet} toggleCmp={toggleCmp} full={cmp.length >= MAX_COMPARE} openTab={setTab} openGalaxy={openGalaxy} />}
      {tab === "galaxy" && <GalaxyTab D={D} meta={meta} R={R} goal={voyage} setGoal={setVoyage} setSel={setSel} openIdea={openIdea} cmpSet={cmpSet} toggleCmp={toggleCmp} full={cmp.length >= MAX_COMPARE} />}
      {tab==="ml"&&<MLResearch D={D} meta={meta} state={mlState} patch={patchML} setSel={setSel} cmpSet={cmpSet} toggleCmp={toggleCmp} full={cmp.length>=MAX_COMPARE}/>}
      {tab === "screener" && (
        <div className="layout screener-layout">
          <aside className={`side ${sideOpen ? "open" : ""}`}>
            <Sidebar D={D} meta={meta} settings={settings} update={update} />
          </aside>
          <main className="main">
            <Screener D={D} meta={meta} R={R} ranked={shown.list} held={held} universe={ranked} total={ranked.length} outside={shown.outside} rankPos={rankPos} settings={settings} update={update} sel={sel} setSel={setSel}
              sort={sort} setSort={setSort} rankVal={rankVal} pickSet={pickSet} busy={busy} dataVer={dataVer} cal={cal}
              cmpSet={cmpSet} toggleCmp={toggleCmp} cmpFull={cmp.length >= MAX_COMPARE} openGalaxy={openGalaxy} />
          </main>
        </div>
      )}
      {tab === "portfolio" && (
        <div className="layout">
          <aside className={`side ${sideOpen ? "open" : ""}`}>
            <Sidebar D={D} meta={meta} settings={settings} update={update} />
          </aside>
          <main className="main">
            <Portfolio D={D} meta={meta} R={R} portfolio={portfolio} settings={settings} update={update} setSel={setSel} rankPos={rankPos} cal={cal} state={state} />
          </main>
        </div>
      )}
      {tab === "track" && <main className="main"><Track /></main>}
      {tab === "backtest" && <main className="main"><Backtest /></main>}
      {tab === "metrics" && <main className="main"><Metrics D={D} meta={meta} settings={settings} update={update} ranked={ranked} setSel={setSel} /></main>}
      {tab === "method" && <main className="main"><Method D={D} R={R} meta={meta} settings={settings} ranked={ranked} rankPos={rankPos} portfolio={portfolio} setSel={setSel} /></main>}
      </Suspense>
      <Dock ctx={terminal} state={state} vigil={vigil} busy={busy || !R} tab={tab} goTab={terminal.act.goTab} onLeave={leave} />
      <Suspense fallback={null}>

      {sel != null && R && (
        <>
          <div className="overlay" onClick={() => setSel(null)} />
          <Detail mlState={tab==="ml"?mlState:null} key={D.sym[sel]} onOpen={setSel} openTab={(k) => { setSel(null); setTab(k); }} D={D} meta={meta} R={R} i={sel} settings={settings} cal={cal} rank={rankPos[sel]} total={ranked.length} onClose={() => setSel(null)}
            inPortfolio={pickSet.has(sel)} update={update}
            inCompare={cmpSet.has(D.sym[sel])} cmpFull={cmp.length >= MAX_COMPARE} onCompare={() => toggleCmp(D.sym[sel])}
            onShare={() => doShare({ sym: D.sym[sel] }, `${D.name[sel]} · Asymmetric`)} />
        </>
      )}

      {cmp.length > 0 && !cmpOpen && (
        <div className="cmpbar" role="region" aria-label="Comparación">
          <div className="cmpbar-list">
            {cmp.map((s) => (
              <span key={s} className="cmpchip">{s.split(":").pop()}<button aria-label={`Quitar ${s}`} onClick={() => toggleCmp(s)}>✕</button></span>
            ))}
          </div>
          <button className="btn small ghost" onClick={() => setCmp([])}>Limpiar</button>
          <button className="btn small primary" onClick={() => { setSel(null); setCmpOpen(true); }} disabled={!R}>⚖ Comparar ({cmp.length})</button>
        </div>
      )}
      {cmpOpen && R && cmp.length > 0 && (
        <Compare D={D} meta={meta} R={R} settings={settings} cal={cal} syms={cmp} rankPos={rankPos} total={ranked.length}
          onClose={() => setCmpOpen(false)} onRemove={toggleCmp}
          onOpen={(i) => { setCmpOpen(false); setSel(i); }}
          onShare={() => doShare({ cv: true }, "Comparación · Asymmetric")} />
      )}
      </Suspense>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

// El Big Bang vive fuera de la página para no reiniciarse cuando llegan los datos
export default function App() {
  const [bang, setBang] = useState(firstBang), [world, setWorld] = useState(null), [progress, setProgress] = useState(0);
  return <BangContext.Provider value={setBang}><Main onWorld={setWorld} onProgress={setProgress} onFail={() => setBang(null)} />{bang && <BigBang mode={bang} world={world} progress={progress} act={world?.act} onEnd={() => setBang(null)} />}</BangContext.Provider>;
}

function Brand() {
  return (
    <div className="brand">
      <Logo />
      <div>
        <h1>Asymmetric</h1>
        <small>Empresas del mundo, a fondo</small>
      </div>
    </div>
  );
}

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  const flip = () => {
    const next = !dark; setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try { localStorage.setItem("asymmetric.theme.v1", next ? "dark" : "light"); } catch {}
  };
  return <button className="icon-btn" onClick={flip} aria-label={dark ? "Usar tema claro" : "Usar tema oscuro"} title={dark ? "Tema claro" : "Tema oscuro"}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></> : <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />}</svg></button>;
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#0f1b33" stroke="#1e2a44" />
      <path d="M6 24 L13 15 L18 19 L26 7" stroke="#34d399" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="26" cy="7" r="2.6" fill="#22d3ee" />
    </svg>
  );
}
