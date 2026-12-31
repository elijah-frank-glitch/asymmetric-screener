import React from "react";
import { PRESETS } from "../model.js";
import Vista, { Panel } from "../vista/Vista.jsx";
import Route from "../sections/Route.jsx";
import "../sections/sections.css";

const CASES = [
  { n: "NVIDIA", y: "inicio 2016", pts: ["Cap. ≈ $17B, ingresos ≈ $5B creciendo ~7% y acelerando a +38% el año siguiente.", "Margen bruto ~56% y subiendo; I+D ≈ 25% de ventas; caja neta.", "La tesis: las GPU pasan de videojuegos a centros de datos e IA (deep learning).", "Resultado: más de 100x en ~8 años."], f: "Aceleración de ventas · margen bruto · I+D · caja neta" },
  { n: "Monster Beverage (Hansen Natural)", y: "inicio 2003", pts: ["Cap. < $100M con ventas ≈ $110M (P/S < 1).", "Lanzó Monster Energy en 2002; ventas se triplicaron a ≈ $350M en 2005.", "Modelo asset-light: embotellado tercerizado, alto retorno sobre capital.", "Resultado: una de las acciones de mejor desempeño de EE.UU. en dos décadas."], f: "Tamaño pequeño · P/S bajo · aceleración · ROIC" },
  { n: "Apple", y: "abril 2003", pts: ["Cap. ≈ $5–6B con ≈ $4.5B en caja: el mercado valoraba el negocio casi en cero.", "iPod + iTunes Store (2003) abrieron un nuevo ciclo de producto.", "Resultado: ~100x en ~9 años."], f: "Caja neta / capitalización · book-to-market · producto disruptivo" },
  { n: "Micron", y: "2016", pts: ["Cotizaba por debajo de su valor en libros en el fondo del ciclo de memorias.", "La industria DRAM se había consolidado en 3 jugadores (mejor disciplina de precios).", "Resultado: ~6x en dos años."], f: "Book-to-market · cerca de mínimos de 52s · ciclo" },
  { n: "Super Micro Computer", y: "mediados 2022", pts: ["Cap. ≈ $2B, P/E < 10, ventas +46% anual.", "Servidores para IA justo antes del boom de demanda de GPUs.", "Resultado: ~25–30x en menos de 2 años (al pico)."], f: "FCF/earnings yield alto · crecimiento · tamaño pequeño" },
  { n: "Celsius Holdings", y: "inicio 2020", pts: ["Cap. ≈ $200–300M; ventas creciendo de ~40% a ~75% anual.", "Bebida energética 'fitness' con distribución en expansión.", "Resultado: ~20x en ~18 meses."], f: "Tamaño pequeño · aceleración · margen bruto" },
  { n: "Amazon", y: "2001", pts: ["Cap. ≈ $2–3B tras el colapso puntocom, ventas ≈ $3B creciendo.", "El flujo de caja libre se volvió positivo en 2002.", "Resultado: cientos de veces en dos décadas."], f: "P/S bajo · inflexión del FCF · cerca de mínimos" },
  { n: "Tesla", y: "mediados 2019", pts: ["Cap. ≈ $35B en el pesimismo máximo por la producción del Model 3.", "Inflexión a rentabilidad sostenida en 2020.", "Resultado: ~30x en ~2.5 años."], f: "Inflexión de márgenes · crecimiento · cerca de mínimos" },
];

export default function Method({ D, R, meta, settings, ranked, rankPos, portfolio, setSel }) {
  const P = PRESETS.adn;
  const tot = Object.values(P.weights).reduce((a, b) => a + b, 0);
  const cat = Object.fromEntries(meta.catalog.map((m) => [m.id, m]));
  return (
    <div className="page has-vista">
      <Vista id="method" title="Cómo funciona" lead={<>El ranking ordena hipótesis de inversión. Cada empresa debe justificar el crecimiento de su valor por acción y resistir un escenario adverso. El múltiplo compara el capital al final del plazo con el capital de entrada.</>} />
      {R && <Panel id="method.route" title="La ruta: del universo a la cartera"><Route {...{ D, R, meta, settings, ranked, rankPos, portfolio, setSel }} /></Panel>}
      <div style={{ maxWidth: 1050 }}>

        <div className="warnbox"><b>El score no indica la probabilidad de duplicar.</b> En «¿Habría funcionado?» se contrastan las selecciones históricas con el mercado y con el mismo motor sin aprendizaje. Una simulación con los supuestos de hoy no sustituye esa prueba.</div>
        <Panel className="prose" id="method.p1" title="Universo y controles previos">
          Hay {meta.n.toLocaleString("es")} valores en {meta.exchanges.length} bolsas y {meta.countries.length} países, con corte al {new Date(meta.fetchedAt).toLocaleDateString("es")}. Las cifras fundamentales son de TradingView, con importes en USD y cotización en la moneda indicada. La señal de precio objetivo se restringe a cotizaciones USD.
          <p>Los filtros iniciales exigen capitalización desde USD 100 millones, liquidez diaria desde USD 100.000, ventas, títulos comunes e integridad de al menos 50 puntos sobre 100. El indicador de integridad es una comprobación parcial de datos.</p>
          <p>«En revisión» separa, entre otros casos, balances incompletos, beneficios extraordinarios, emisión de acciones, deuda con debilidad financiera y tasas de crecimiento extremas. Los intermediarios financieros necesitan otro modelo de capital. Una alerta no implica una quiebra. La búsqueda conserva las fichas para revisar los motivos.</p>
        </Panel>
        <Panel className="prose" id="method.p2" title="Qué aprende la combinación adaptativa">
          <ol>
            <li>Cada teoría puntúa los factores disponibles por percentiles. Los empates comparten puesto. Los datos ausentes reciben el percentil 35 y reducen la cobertura.</li>
            <li>Se agrupan las empresas por presión financiera, expansión, rentabilidad o transición. Para cada grupo se mide la correlación de rangos de Spearman entre la señal de cada teoría y el retorno que se observó después en EE. UU.</li>
            <li>Se usa el plazo histórico más próximo entre 1, 3, 5 y 10 años. Se remuestrean 96 veces las cohortes completas con pesos exponenciales y contracción hacia cero equivalente a cinco cohortes. La semilla fija permite reproducir los resultados. Las bandas miden sensibilidad de los pesos.</li>
            <li>Se reajustan los pesos con la cobertura de cada teoría, el ciclo, el crecimiento, la rentabilidad y el estrés de la empresa. Se combinan los parámetros de los cinco modelos por separado para el escenario alcista, base y bajista. Las reglas, umbrales y penalizaciones son supuestos de diseño. No se ha probado que sean óptimos.</li>
          </ol>
          Los factores de valor, rentabilidad e inversión tienen antecedentes en <a href="https://www.sciencedirect.com/science/article/pii/S0304405X14002323" target="_blank" rel="noreferrer">Fama y French</a> y en el <a href="https://www.nber.org/papers/w15940" target="_blank" rel="noreferrer">trabajo de Novy-Marx</a>. Los cinco modelos son implementaciones propias. La ventaja competitiva se plantea como hipótesis que requiere comprobar duración y retorno sobre el coste de capital.
        </Panel>
        <Panel className="prose" id="method.p3" title="Del precio inicial al score">
          La proyección combina ventas, margen, dilución, dividendos y múltiplo de salida. En empresas cíclicas se modera la extrapolación del margen y del crecimiento. El caso bajista aplica una pérdida mínima de estrés por construcción. La rama de ruina conserva 10% del capital, aunque en la realidad puede perderse todo.
          <p>La media ponderada de los cuatro múltiplos es el valor esperado bajo esos supuestos. El score toma un 70% de la media de sus logaritmos y un 30% del logaritmo de la media. Tras dividir por los años resta ln(1,03), 0,06 por la tensión financiera y 0,12 por la fracción de integridad perdida. Se transforma la diferencia d a 100 / (1 + exp(−10d)). Un 50 es el punto neutro de esa fórmula.</p>
          <p>En la ficha puedes cambiar la demanda y observar el efecto sobre los pesos y el múltiplo sin alterar el ranking global. La teoría clásica ADN emplea directamente los siguientes pesos para su score de factores.</p>
          <div className="mgrid">{Object.entries(P.weights).sort((a,b)=>b[1]-a[1]).map(([k,w])=><div key={k} className="mrow"><span>{cat[k]?.label || k}</span><b>{(100*w/tot).toFixed(1)}%</b></div>)}</div>
        </Panel>
        <Panel className="prose" id="method.p4" title="Cómo leer los riesgos">
          La cartera inicial limita cada posición al 40% y admite hasta dos empresas por industria. Kelly busca maximizar el crecimiento logarítmico bajo los supuestos elegidos. El efectivo rinde un 3% anual supuesto. Las 6.000 réplicas de Monte Carlo comparten factores de mercado, sector e industria con correlaciones latentes de 0,15, 0,30 y 0,60. La matriz histórica mide retornos mensuales en USD con al menos 24 meses comunes. Es un contraste independiente. No alimenta la simulación.
          <p>El modelo adaptativo carece de calibración de probabilidades. En los modelos clásicos compatibles la distribución histórica de EE. UU. agrupa valores por posición en el ranking. Las bajas se aproximan mediante supuestos y los datos pueden incluir revisiones posteriores. La prueba histórica aproximada usa carteras equiponderadas de 20 acciones. El registro prospectivo solo permite medir el resultado final una vez transcurrido el plazo.</p>
        </Panel>
        <h3 style={{ margin: "22px 0 8px" }}>Cómo se veían las grandes apuestas antes de explotar</h3>
        <p className="lead">Casos elegidos por su éxito a posteriori. Sirven como ejemplos históricos y no miden la probabilidad de repetirlo.</p>
        <div className="cases">
          {CASES.map((c) => (
            <div className="case" key={c.n}>
              <h4>{c.n}</h4>
              <div className="yr">{c.y}</div>
              <ul>{c.pts.map((p) => <li key={p}>{p}</li>)}</ul>
              <div className="small" style={{ marginTop: 8 }}>Rasgos que captura el modelo: <span style={{ color: "var(--accent)" }}>{c.f}</span></div>
            </div>
          ))}
        </div>

        <div className="box" style={{ marginTop: 18 }}>
          <h4>Limitaciones (importante)</h4>
          <div className="prose">
            <ul>
              <li><b>La prueba histórica y la calibración son solo de EE.UU.</b> El panel local carece de cobertura histórica internacional. Aplicar sus resultados a otros mercados es un supuesto. Los frames XBRL de la SEC toman el último valor reportado de cada periodo (pueden incluir reexpresiones posteriores).</li>
              <li><b>Calidad de datos.</b> En micro caps y mercados frontera hay errores frecuentes (unidades, ganancias extraordinarias, holdings con intereses minoritarios). El puntaje de <i>integridad de datos</i> (heurístico, no una probabilidad) y la reconciliación automática de la capitalización (precio × acciones, P/S × ventas, P/E × utilidad) mitigan esto, pero no lo eliminan. Verifica siempre los estados financieros originales.</li>
              <li><b>Lo cualitativo no está en los números:</b> la calidad de la gerencia, el foso competitivo real, la regulación y la tecnología. Las disrupciones casi nunca se ven completas en los datos antes de ocurrir; el modelo solo encuentra candidatos.</li>
              <li><b>Un mismo modelo para todas las industrias.</b> Bancos, aseguradoras, mineras y biotecnológicas necesitan modelos propios (P/B y ROE, NAV y AISC, probabilidades clínicas); aquí se aproximan con reglas generales.</li>
            </ul>
          </div>
        </div>
        <div className="warnbox" style={{ marginTop: 12 }}>
          <b>Aviso.</b> Asymmetric es un proyecto personal y educativo. No es asesoría de inversión ni una recomendación de comprar o vender ningún valor. Invertir en acciones individuales, sobre todo en empresas pequeñas, puede llevar a la pérdida total del capital.
          Haz tu propio análisis y consulta a un asesor financiero autorizado antes de invertir.
        </div>
        <p className="small" style={{ marginTop: 14 }}>
          Fuentes: escáner público de TradingView (fundamentales y mercado), Yahoo Finance (descripciones de negocio). Datos al {new Date(meta.fetchedAt).toLocaleString("es")}. Construido con React + Vite. Código abierto en GitHub.
        </p>
      </div>
    </div>
  );
}
