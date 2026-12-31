import { WeightGuide } from "../guide/Guide.jsx";
import React, { useEffect, useState } from "react";
import { strategies as PRESETS } from "../adaptive.js";
import { PARAM_INFO } from "../model.js";
import Vista, { Panel, Readouts } from "../vista/Vista.jsx";
import MetricLab from "../sections/MetricLab.jsx";
import "../sections/sections.css";

export default function Metrics({ D, meta, settings, update, ranked, setSel }) {
  const [q, setQ] = useState(""), [lab, setLab] = useState("roic");
  const look = (id) => { setLab(id); document.getElementById("pn-metrics.lab")?.scrollIntoView({ block: "start" }); };
  const W = settings.weights;
  const totalW = Object.values(W).reduce((s, x) => s + (x > 0 ? x : 0), 0) || 1;
  const used = Object.keys(W).filter((k) => W[k] > 0).length;

  const setW = (id, v) => update((s) => ({ preset: "custom", weights: { ...s.weights, [id]: Math.max(0, v) } }));
  const toggleModel = (id, on) => setW(id, on ? (W[id] > 0 ? W[id] : 5) : 0);
  const toggleCol = (id, on) => update((s) => ({ columns: on ? [...new Set([...s.columns, id])] : s.columns.filter((x) => x !== id) }));
  const setP = (k, v) => update((s) => ({ preset: s.preset === "custom" ? "custom" : s.preset, params: { ...s.params, [k]: v } }));

  const list = meta.catalog.filter((m) => !q || (m.label + " " + m.desc).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="page has-vista">
      <Vista id="metrics" title="Ajustar el modelo" lead={<>
        {meta.catalog.length} métricas fundamentales y de mercado para {D.n.toLocaleString("es")} acciones. Marca <b>Columna</b> para verla en la tabla de Filtrar y <b>En el modelo</b> para que cuente en el
        modelo personalizado. {settings.preset==="adaptive" ? "En modo adaptativo los pesos de cinco teorías se calculan por empresa y escenario. Los controles inferiores desplazan los supuestos respecto a su valor inicial." : <>Pesos activos en {used} métricas.</>} Cambiar cualquier peso cambia la teoría a <i>Personalizado</i>.
      </>} />
      <WeightGuide D={D} ranked={ranked} setSel={setSel} />

      <Panel id="metrics.lab" title="Laboratorio de métricas" note={`${ranked.length.toLocaleString("es")} empresas de tu ranking`}><MetricLab D={D} meta={meta} ranked={ranked} id={lab} setId={setLab} setSel={setSel} /></Panel>
      <Panel id="metrics.model" title="Supuestos de la proyección" note={"Teoría actual: " + (PRESETS[settings.preset]?.name ?? "Personalizado").replace(" (default)", "")}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "4px 18px" }}>
          {Object.entries(PARAM_INFO).map(([k, p]) => (
            <div className="field" key={k}>
              <label>{p.label} <b>{settings.params[k] ?? "—"}</b></label>
              <input type="range" min={p.min} max={p.max} step={p.step} value={settings.params[k] ?? p.min} onChange={(e) => setP(k, Number(e.target.value))} />
              <div className="hint">{p.desc}</div>
            </div>
          ))}
          <div className="field">
            <label><span><input type="checkbox" checked={settings.params.inflAdj !== false} onChange={(e) => setP("inflAdj", e.target.checked)} /> Ajuste por inflación local</span></label>
            <div className="hint">Deflacta el crecimiento nominal de países con inflación alta (Turquía, Argentina, Egipto, Nigeria…) para compararlo con empresas en USD.</div>
          </div>
        </div>
        <button className="btn small" onClick={() => update({ weights: { ...PRESETS[settings.preset === "custom" ? "adn" : settings.preset].weights }, params: { ...PRESETS[settings.preset === "custom" ? "adn" : settings.preset].params }, preset: settings.preset === "custom" ? "adn" : settings.preset })}>
          Restablecer a la teoría {settings.preset === "custom" ? "ADN" : "seleccionada"}
        </button>{" "}
        <button className="btn small" onClick={() => update({ preset: "custom", rankBy:"elog", weights: {}, params: { ...PRESETS.adn.params } })} title="Personalizado sin ninguna métrica: marca tú cuáles cuentan">
          Empezar un modelo en limpio
        </button>
        {used === 0 && <div className="hint" style={{ marginTop: 6 }}>Tu modelo personalizado no tiene métricas todavía: marca “En el modelo” en las que quieras usar. Sin métricas, todas las empresas tienen el mismo score y el ranking sale solo de la proyección fundamental.</div>}
      </Panel>

      <input placeholder="Buscar métrica…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 300, margin: "6px 0 14px" }} />
      {meta.categories.map((c) => {
        const ms = list.filter((m) => m.cat === c);
        if (!ms.length) return null;
        return (
          <Block key={c} id={"metrics.cat." + c} title={c} n={ms.length} found={!!q}>
            <table className="mtable">
              <thead><tr><th style={{ width: "26%" }}>Métrica</th><th>Qué mide</th><th className="c" style={{ width: 70 }}>Columna</th><th className="c" style={{ width: 90 }}>En el modelo</th><th className="c" style={{ width: 90 }}>Peso</th><th className="c" style={{ width: 80 }}>Dirección</th></tr></thead>
              <tbody>
                {ms.map((m) => (
                  <tr key={m.id}>
                    <td><button className="lab-go" title="Ver su distribución" onClick={() => look(m.id)}>{m.label}</button><div className="small">{m.src}</div></td>
                    <td className="d">{m.desc}</td>
                    <td className="c"><input type="checkbox" checked={settings.columns.includes(m.id)} onChange={(e) => toggleCol(m.id, e.target.checked)} /></td>
                    <td className="c"><input type="checkbox" checked={W[m.id] > 0} onChange={(e) => toggleModel(m.id, e.target.checked)} /></td>
                    <td className="c">{W[m.id] > 0 ? <><WeightInput value={W[m.id]} onCommit={(v) => setW(m.id, v)} /><div className="small">{Math.round((W[m.id] / totalW) * 100)}%</div></> : <span className="small">—</span>}</td>
                    <td className="c small">{m.better > 0 ? "↑ mejor" : m.better < 0 ? "↓ mejor" : m.id === "payout" ? "neutral (↓ al puntuar)" : "↑ (neutral)"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Block>
        );
      })}
    </div>
  );
}

// Con una búsqueda activa los grupos se muestran abiertos, sin cambiar cómo los dejaste
function Block({ id, title, n, found, children }) {
  const note = n + (n === 1 ? " métrica" : " métricas");
  return found ? <section className="pn open"><div className="pn-head"><h3 style={{ margin: "0 8px", fontSize: 15 }}>{title}</h3><span className="pn-note">{note}</span></div><div className="pn-body">{children}</div></section> : <Panel id={id} title={title} note={note}>{children}</Panel>;
}

// Campo de peso con borrador local: se puede borrar el número y escribir otro sin que la métrica salga del modelo.
// Solo se aplica un número > 0; si se deja vacío o en 0 al salir, vuelve al valor anterior (para quitarla, desmarca "En el modelo").
function WeightInput({ value, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(String(value)); }, [value, editing]);
  const commit = (txt) => { const v = Number(String(txt).replace(",", ".")); if (txt !== "" && Number.isFinite(v) && v > 0) onCommit(Math.min(100, v)); };
  return (
    <input type="number" min="0" max="100" step="0.5" value={draft}
      onFocus={() => setEditing(true)}
      onChange={(e) => { setDraft(e.target.value); commit(e.target.value); }}
      onBlur={() => { setEditing(false); setDraft(String(value)); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
  );
}
