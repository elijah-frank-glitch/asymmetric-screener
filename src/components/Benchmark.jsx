import React, { useEffect, useMemo, useState } from "react";
import { ensureMetric, loadCompany } from "../data.js";
import { fmtMetric, fmtX } from "../format.js";
import {
  businessLens, compareMetric, explainMetric, metricNeeds, metricNote, metricValue,
  MIN_PEERS, percentile, referenceGroup, unitNote,
} from "../benchmark.js";
import "./benchmark.css";

const ok = Number.isFinite;
const pct = (v) => v.toFixed(1) + "%";
const rank = (v) => ok(v) ? "P" + Math.round(v) : "—";
const normalize = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const dateFormat = new Intl.DateTimeFormat("es", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
function format(m, x) {
  if (!ok(x)) return "—";
  if (m.unit === "date") return dateFormat.format(x * 1000);
  if (m.id === "runway" && x >= 50) return "≥50";
  if (m.id === "rev_breadth") return x.toFixed(2);
  if (m.unit === "pct" && x !== 0 && Math.abs(x) < 0.05) return x.toPrecision(2) + "%";
  return fmtMetric(x, m.id, m.unit);
}

// Las columnas no incluidas en el núcleo pesan varios MB en conjunto. Solo se
// solicitan al consultar su categoría, con un máximo de cuatro en paralelo.
function useColumns(D, ids) {
  const [state, setState] = useState({ failed: [], revision: 0 });
  useEffect(() => {
    let active = true;
    const missing = ids.filter((id) => !D.cols[id]);
    if (!missing.length) return;
    (async () => {
      const failed = [];
      while (active && missing.length) {
        const batch = missing.splice(0, 4);
        const loaded = await Promise.allSettled(batch.map((id) => ensureMetric(D, id)));
        loaded.forEach((result, k) => { if (result.status === "rejected") failed.push(batch[k]); });
        if (active) setState((s) => ({ failed: [...failed], revision: s.revision + 1 }));
      }
    })();
    return () => { active = false; };
  }, [D, ids]);
  return state;
}

function PercentileStrip({ stat, peer }) {
  if (stat.n < MIN_PEERS) return <span className="bm-none">{stat.n ? "Pocos pares" : "Sin datos"}</span>;
  if (stat.binary) return (
    <span className="bm-strip" role="img" aria-label={pct(stat.share) + " de pares con señal de fundador"}>
      <span className="bm-prevalence"><i style={{ width: stat.share + "%" }} /></span>
      <b>{pct(stat.share)}</b>
    </span>
  );
  const peerPct = percentile(stat.values, peer);
  if (!ok(stat.pct) && !ok(peerPct)) return <span className="bm-none">Sin posición</span>;
  const label = "Percentil de la empresa " + rank(stat.pct) + ", del par " + rank(peerPct);
  return (
    <span className="bm-strip" role="img" title={label} aria-label={label}>
      <span className="bm-axis">
        {ok(stat.pct) && <i className="bm-marker bm-dot" style={{ left: stat.pct + "%" }} />}
        {ok(peerPct) && <i className="bm-marker bm-diamond" style={{ left: peerPct + "%" }} />}
      </span>
      <b>{rank(stat.pct)}</b>
    </span>
  );
}

// El desplegable expone la escala original: evita confundir la distancia en
// percentiles con el tamaño de la diferencia en dinero o puntos porcentuales.
function ValueBars({ D, i, m, selected, peers, stat }) {
  const list = [...new Set([i, selected, ...peers])].filter((j) => j != null);
  const rows = [];
  for (const j of list) {
    const x = metricValue(D, m.id, i, j);
    if (ok(x)) rows.push({ label: D.sym[j], x, kind: j === i ? "company" : j === selected ? "peer" : "" });
    if (rows.length === 6) break;
  }
  if (!rows.length) return null;
  const date = m.unit === "date";
  const values = rows.map((r) => r.x);
  const lo = date ? Math.min(...values) : Math.min(0, ...values);
  const hi = date ? Math.max(...values) : Math.max(0, ...values);
  const scale = (v) => hi === lo ? 50 : 100 * (v - lo) / (hi - lo);
  const base = date ? 0 : scale(0);
  return (
    <div className="bm-bars">
      {rows.map(({ label, x, kind }) => (
        <div key={label} className={"bm-bar-row " + kind}>
          <span>{label}</span>
          <span aria-hidden="true" className="bm-bar-track">
            {!date && <i className="bm-zero" style={{ left: base + "%" }} />}
            {date ? <i className="bm-time" style={{ left: scale(x) + "%" }} /> :
              <i className="bm-fill" style={{ left: Math.min(base, scale(x)) + "%", width: Math.abs(scale(x) - base) + "%" }} />}
          </span>
          <b>{format(m, x)}</b>
        </div>
      ))}
      {stat.n >= MIN_PEERS &&
        <div className="bm-subtle">El 50 % central de los pares va de {format(m, stat.q1)} a {format(m, stat.q3)}.</div>}
    </div>
  );
}

const MetricRow = React.memo(function MetricRow({ D, i, m, peers, selected, stat, raw, error }) {
  const [expanded, setExpanded] = useState(false);
  const pending = !stat;
  const note = pending ? "" : metricNote(D, m.id, i);
  const value = pending ? raw?.[m.id] : stat.value;
  const peer = pending ? null : metricValue(D, m.id, i, selected);
  const showRaw = m.id === "de" && note && ok(D.cols[m.id]?.[i]);
  const text = showRaw ? format(m, D.cols[m.id][i]) + "*" : format(m, value);
  return (
    <details className="bm-metric" onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary className="bm-line">
        <span className="bm-label">{m.label}{note && <small>{note}</small>}</span>
        <span className="bm-own"><small>{D.ticker[i]}</small>{text}</span>
        <span className="bm-selected"><small>{selected == null ? "Par" : D.ticker[selected]}</small>{format(m, peer)}</span>
        <span><small>Mediana</small>{!pending && !stat.binary ? format(m, stat.median) : "—"}</span>
        {pending ? <span className="bm-none">{error ? "No disponible" : "Cargando…"}</span> :
          <PercentileStrip stat={stat} peer={peer} />}
        <span className="bm-sample"><small>Pares</small>{pending ? "—" : stat.n}</span>
        <span className="bm-chevron" aria-hidden="true">›</span>
      </summary>
      {expanded && <div className="bm-more">
        <div>
          <strong>{m.label}</strong>
          <p>{explainMetric(m)} {unitNote(D, m, i)}</p>
          {showRaw && <p>* Valor original fuera del cálculo.</p>}
          {!pending && <p>{stat.n} de {peers.length} pares con dato comparable. {stat.n < MIN_PEERS && "Muestra insuficiente para percentiles y mediana."}</p>}
          {error && <p role="alert">No se pudo cargar la columna de pares. Recarga la página para reintentar.</p>}
          <p className="bm-subtle">Fuente · {m.src === "Calculada" ? "Cálculo del screener sobre TradingView" : m.src}</p>
        </div>
        {!pending && (stat.binary ?
          <div className="bm-bars">{stat.values.filter((x) => x >= 0.5).length} de {stat.n} pares con señal de fundador.</div>
          : <ValueBars D={D} i={i} m={m} selected={selected} peers={peers} stat={stat} />)}
      </div>}
    </details>
  );
});

const short = {
  revenue: "Ventas", rev_g: "Crec. anual", rev_cagr5: "Crec. 5 años", om: "M. operativo",
  gm: "M. bruto", roic: "ROIC", roe: "ROE", roa: "ROA", fcf_m: "M. caja libre", pe: "P/E",
};

function Competition({ D, i, R, settings, lens, peers, selected, byId, stats, onOpen, size }) {
  const ids = [...new Set(["revenue", "rev_g", ...lens.ids, "pe"])];
  const shown = [i, ...peers.slice(0, 5)];
  if (selected != null && !shown.includes(selected)) shown.splice(-1, 1, selected);
  const gaps = lens.ids.map((id) => {
    const { value, median, n } = stats[id];
    return { id, n, value, median, delta: ok(value) && ok(median) ? value - median : null };
  });
  const valid = gaps.filter((g) => ok(g.delta));
  const maxGap = Math.max(0.001, ...valid.map((g) => Math.abs(g.delta)));
  const above = valid.filter((g) => g.delta > 0).length;
  return (
    <section className="box bm-panel" id="bench-competition" aria-label="Competencia y ventajas">
      <h3>Competencia y ventaja duradera</h3>
      <p className="bm-subtle">
        {peers.length ? <>Hasta cinco pares {size === "revenue" ? "por cercanía de ventas" : size ? "por cercanía de capitalización" : "por mayor capitalización"}, incluido el elegido.
          Las barras muestran la posición entre todos los pares del grupo. El múltiplo final es una proyección del modelo.
          {shown.some((j) => R?.flagged?.[j]) && " Las empresas señaladas requieren revisión."}</> :
          "Sin pares en este grupo. Las cifras de la empresa siguen visibles."}
      </p>
      <div className="bm-table-scroll" tabIndex={0} role="region" aria-label="Comparativa de empresas">
        <table className="bm-table">
          <thead><tr><th scope="col">Empresa</th>{ids.map((id) => <th key={id} scope="col" title={byId[id].label}>{short[id]}</th>)}
            <th scope="col">Modelo · {settings.horizon}a</th></tr></thead>
          <tbody>{shown.map((j) => (
            <tr key={D.sym[j]} className={j === i ? "company" : j === selected ? "peer" : ""}>
              <th scope="row">
                {j !== i && onOpen ? <button onClick={() => onOpen(j)} title={"Abrir " + D.name[j]}>{D.ticker[j]} ↗</button> : <b>{D.ticker[j]}</b>}
                <small title={D.name[j]}>{D.name[j]}</small>
              </th>
              {ids.map((id) => {
                const value = metricValue(D, id, i, j);
                const p = percentile(stats[id].values, value);
                return <td key={id}>
                  {format(byId[id], value)}
                  {ok(p) && <span className="bm-mini" role="img" title={rank(p)} aria-label={"Percentil " + Math.round(p)}>
                    <i style={{ width: p + "%" }} /></span>}
                </td>;
              })}
              <td>{fmtX(R?.E?.[j])}{R?.flagged?.[j] === 1 && <small className="bm-flag">Revisar</small>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="bm-moat">
        <div>
          <h4>Brecha frente a la mediana</h4>
          <div className="bm-subtle">Puntos porcentuales · izquierda por debajo, derecha por encima</div>
          {gaps.map(({ id, delta, n, median, value }) => (
            <div key={id} className="bm-gap">
              <span>{short[id]}<small>{ok(delta) ? pct(value) + " vs. " + pct(median) : "Sin comparación"} · {n} pares</small></span>
              <span className="bm-bar-track" aria-hidden="true">
                <i className="bm-zero" style={{ left: "50%" }} />
                {ok(delta) && <i className={"bm-fill " + (delta < 0 ? "down" : "up")} style={{
                  left: 50 + 50 * Math.min(0, delta) / maxGap + "%", width: 50 * Math.abs(delta) / maxGap + "%",
                }} />}
              </span>
              <b>{ok(delta) ? (delta > 0 ? "+" : "") + delta.toFixed(1) : "—"}</b>
            </div>
          ))}
        </div>
        <div>
          <h4>Hipótesis de ventaja competitiva · moat</h4>
          <strong>{lens.title}</strong>
          <p>{valid.length ? <>{D.ticker[i]} supera la mediana en {above} de {valid.length} indicadores comparables. </> :
            "Faltan observaciones para medir diferencias. "}
            {lens.test}</p>
          {D.cols.bm?.[i] < 0 && <p className="bm-caution">Hay patrimonio negativo.{" "}
            {D.cols.net_cash?.[i] < 0 && D.cols.mcap?.[i] > 0 && !lens.financial &&
              <>La deuda neta equivale a {fmtX(-D.cols.net_cash[i] / D.cols.mcap[i])} la capitalización. </>}
            Revisa solvencia y base de capital antes de interpretar la rentabilidad.</p>}
          <p className="bm-subtle">Una sola observación no demuestra una ventaja duradera. Falta verificar que la rentabilidad supere
            el coste del {lens.financial ? "patrimonio" : "capital"} durante varios años.{" "}
            <a href="https://www.morningstar.com/stocks/how-measure-companys-competitive-advantage" target="_blank" rel="noreferrer">Marco de Morningstar ↗</a></p>
        </div>
      </div>
    </section>
  );
}

const KEY = ["mcap", "rev_g", "rev_cagr5", "roic", "gm", "om", "fcf_m", "fcf_yield", "pe", "ev_ebitda", "ps", "bm"];
function Explorer({ D, meta, R, i, settings, onOpen }) {
  const [mode, setMode] = useState("world");
  const [chosen, setChosen] = useState(null);
  const [category, setCategory] = useState("key");
  const [search, setSearch] = useState("");
  const [raw, setRaw] = useState(null);
  const { peers, size } = useMemo(() => referenceGroup(D, i, mode), [D, i, mode]);
  const selected = peers.includes(chosen) ? chosen : peers[0];
  const options = useMemo(() => peers.map((j) =>
    <option key={j} value={j}>{D.ticker[j]} · {D.name[j]} · {D.exchanges[D.exchange[j]]}</option>), [D, peers]);
  const lens = useMemo(() => businessLens(D, i), [D, i]);
  const byId = useMemo(() => Object.fromEntries(meta.catalog.map((m) => [m.id, m])), [meta]);
  const query = normalize(search.trim());
  const visible = useMemo(() => {
    if (query) return meta.catalog.filter((m) => normalize(m.label + " " + m.id + " " + m.cat).includes(query));
    if (category === "key") return (lens.financial ? ["mcap", "rev_g", "rev_cagr5", "roe", "roa", "nm", "pe", "bm", "div_yield"] : KEY).map((id) => byId[id]);
    return meta.catalog.filter((m) => category === "all" || category === m.cat);
  }, [query, category, lens, byId, meta]);
  const ids = useMemo(() => [...new Set(["revenue", "rev_g", "pe", ...lens.ids, ...visible.map((m) => m.id)])], [visible, lens]);
  const requested = useMemo(() => [...new Set(ids.flatMap(metricNeeds))], [ids]);
  const { revision, failed } = useColumns(D, requested);
  // Cada columna es inmutable una vez cargada. Evita reordenar las 121
  // distribuciones por cada lote recibido o cada tecla del buscador.
  const distribution = useMemo(() => {
    const cache = new Map();
    return (id) => {
      if (!metricNeeds(id).every((k) => D.cols[k])) return null;
      if (!cache.has(id)) cache.set(id, compareMetric(D, id, i, peers));
      return cache.get(id);
    };
  }, [D, i, peers]);
  const stats = useMemo(() => Object.fromEntries(ids.map((id) => [id, distribution(id)])), [distribution, ids, revision]);
  useEffect(() => {
    let active = true;
    loadCompany(i).then((co) => { if (active) setRaw(co.vals); }).catch(() => {});
    return () => { active = false; };
  }, [i]);
  return (
    <>
      <section className="box bm-panel" id="bench-metrics" aria-label="Métricas comparadas">
        <div className="bm-head">
          <h3>Métricas frente a la industria</h3>
          <span>{meta.industryEs[D.industry[i]]} · {peers.length.toLocaleString("es")} pares</span>
        </div>
        <div className="bm-controls">
          <label>Grupo de referencia
            <select value={mode} onChange={(e) => { setMode(e.target.value); setChosen(null); }}>
              <option value="world">Industria mundial</option>
              <option value="country">Industria en {D.countries[D.country[i]]}</option>
              {size && <option value="size">{size === "revenue" ? "Ventas" : "Capitalización"} de ¼ a 4 veces</option>}
            </select>
          </label>
          <label>Comparar con
            <select disabled={!peers.length} value={selected ?? ""} onChange={(e) => setChosen(Number(e.target.value))}>
              {!peers.length && <option value="">Sin pares</option>}
              {options}
            </select>
          </label>
          <label>Categoría
            <select value={query ? "search" : category} onChange={(e) => { setSearch(""); setCategory(e.target.value); }}>
              {query && <option value="search" disabled>Resultados de búsqueda</option>}
              <option value="key">Indicadores clave</option>
              <option value="all">Todas las métricas ({meta.catalog.length})</option>
              {meta.categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Buscar entre {meta.catalog.length} métricas
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Margen, deuda, ROIC…" />
          </label>
        </div>
        <div className="bm-instructions">
          <span className="bm-key"><i className="bm-dot" />{D.ticker[i]}</span>
          {selected != null && <span className="bm-key"><i className="bm-diamond" />{D.ticker[selected]}</span>}
          <span>De menor a mayor valor · P50 es el centro. Abre una fila para ver las cifras y la fuente.</span>
          <details>
            <summary>Cómo se compara</summary>
            <p>La referencia incluye otras acciones ordinarias de la misma industria con capitalización positiva.
              Se excluyen duplicados de nombre o ISIN. El grupo se calcula al margen de los filtros del ranking.
              Son empresas comparables por clasificación y pueden operar en mercados distintos.</p>
            <p>El percentil cuenta el porcentaje de pares por debajo del dato más la mitad de los empates.
              La franja central va de P25 a P75. Un valor alto puede ser desfavorable, por ejemplo, para deuda.
              Para el fundador se indica la proporción de respuestas afirmativas.</p>
            <p>Se requieren al menos {MIN_PEERS} datos válidos para mediana y percentiles.
              El símbolo — indica que falta el dato o no hay comparación válida. Cada empresa puede cerrar el ejercicio en fechas distintas.</p>
            <p>Universo al {dateFormat.format(new Date(meta.fetchedAt))}. Las fuentes de gobierno y dilución se actualizan por separado.</p>
          </details>
        </div>
        <div className="bm-line bm-heading" aria-hidden="true">
          <span>Indicador · {visible.length}</span><span>{D.ticker[i]}</span><span>{selected != null ? D.ticker[selected] : "Par"}</span>
          <span>Mediana</span><span>Posición relativa</span><span>Pares</span><span />
        </div>
        {!visible.length && <p role="status">No se encontraron métricas. <button className="btn small" onClick={() => setSearch("")}>Limpiar búsqueda</button></p>}
        {visible.map((m, k) => (
          <React.Fragment key={m.id}>
            {(query || category === "all") && visible[k - 1]?.cat !== m.cat && <h4 className="bm-cat">{m.cat}</h4>}
            <MetricRow D={D} i={i} m={m} peers={peers} selected={selected} stat={stats[m.id]} raw={raw}
              error={metricNeeds(m.id).some((id) => failed.includes(id))} />
          </React.Fragment>
        ))}
      </section>
      <Competition {...{ D, i, R, settings, lens, peers, selected, byId, stats, onOpen, size }} />
    </>
  );
}

export default function Benchmark(props) {
  return <Explorer key={props.i} {...props} />;
}
