# Auditoría de Asymmetric · inversiones a medio y largo plazo

**Necesita revisión · parcial.** Versión local evaluada el 17 de diciembre de 2026 con fundamentales del 23 de noviembre de 2026. Sirve para priorizar investigaciones. La evidencia disponible es insuficiente para asignar una probabilidad fiable de duplicación a una empresa o una cartera. El modelo tiende a proyectar múltiplos ambiciosos y en algunos períodos depende mucho de unas pocas ganadoras.

## Dictamen y alcance

Reproduje el ranking ADN de la revisión bdf19b1 antes de cambiarlo. Los [resultados originales](audit-before.json) fijan la comparación. El CSV local [revisión por empresa](../data/audit/revision-empresas.csv) recoge una fila por símbolo, industria, estado, métricas, escenarios, alertas y la siguiente comprobación. Se regenera con `npm run audit`. Al actualizar el universo cambian los resultados.

- **49.403 símbolos** únicos de 113 países y 92 bolsas. La auditoría de todos ellos es automática. Diez fichas llevan notas documentales concretas y seis tienen contraste adicional con Alpha Spread. Una revisión profesional completa requeriría los informes y notas de cada emisor, competidores y verificación por acción.
- **30.684** fuera de los filtros iniciales. Se exige acción ordinaria, capitalización de al menos USD 100 millones, liquidez mínima de USD 100.000, ingresos y cobertura del modelo de al menos 0,5. Se excluyen fondos de inversión. La cobertura mide disponibilidad de información.
- **18.719** pasan esos filtros. El modelo adaptativo aparta 6.563 y ordena 12.156. De estas, 1.360 superan o igualan 2× en el escenario central a cinco años. Un escenario representa un supuesto. Para duplicar en ese plazo hace falta crecer un 14,87% compuesto anual.
- **14 de las 20** primeras del ranking previo quedan en revisión. Las seis restantes pierden posiciones. Los motivos no son excluyentes. Un emisor puede tener datos correctos y requerir un modelo diferente.
- Las cifras del informe corresponden a la configuración inicial adaptativa a cinco años. Con otro horizonte, filtros o teoría, los resultados cambian. El Excel se mantiene identificado como exportación de ADN.

## Fallos con mayor impacto

| Prioridad | Hallazgo y consecuencia | Corrección y comprobación pendiente |
|---|---|---|
| P0 | Una empresa en reestructuración podía liderar incluso con un escenario bajista de 4,11×. El motor extrapolaba recuperación de márgenes, permitía expansión sin P/E observado y pasaba por alto financiación con acciones. | Limitar la extrapolación, penalizar fragilidad y excluir casos que requieren conciliación. Verificar en cada reestructuración el valor residual para el accionista actual. |
| P0 | En 11.626 casos se comparaba precio y objetivo sin acreditar la conversión. En 1.947 faltaba un componente de caja neta. En 18.205 aparecía un valor convencional de 50 años de liquidez con flujo no negativo. | Se suprimen esos resultados. Se comprobó el universo completo. Para recuperar precios objetivo hacen falta moneda, fecha, tipo de cambio y unidad accionaria compatibles. |
| P0 | Cifras simuladas susceptibles de leerse como probabilidades reales. El histórico tiene supervivencia, revisiones y ventanas solapadas. | Separar histórico, predicción registrada y simulación. Faltan datos publicados a cada fecha, exclusiones de bolsa y rendimientos finales de las excluidas. |
| P1 | La matriz histórica solo cubre una pareja de la primera cartera de cinco. Usar cero para las otras nueve exageraría la diversificación. | Mostrar meses comunes y ausencias. La simulación usa supuestos separados. Completar precios ajustados globales en la misma divisa antes de estimar una matriz para optimización. |
| P1 | Los pesos aprendidos apenas alteran la selección a cinco años. Los comparables de industria no siempre compiten en el mismo mercado. | Comparar con pesos uniformes y validar en fechas y mercados reservados. Exigir evidencia de ventaja competitiva antes de considerar persistente un margen excepcional. |

## Azul · por qué apareció y por qué queda en revisión

El ranking antiguo situaba a **BMFBOVESPA:AZUL3** en el primer puesto. Estimaba 4,11× en el escenario bajista, 5,40× en el central y 6,82× en el alcista. La media con ruina era 4,84× y la fracción Kelly individual alcanzaba el 97,6%. Ese porcentaje era un resultado matemático de los escenarios y no correspondía al peso efectivo de la cartera.

Con unos USD 712,5 millones de capitalización y USD 4.170,2 millones de ingresos, un margen neto del 11,32% implicaba un P/E cercano a 1,51 sin P/E publicado en el corte. La deuda neta equivalía a 5,43 veces su capitalización y el patrimonio era negativo. Las ventas crecieron 0,15% en doce meses frente a un 30,38% anualizado a cinco años. El rendimiento de recompras de −74,49% exige conciliar la financiación. No mide directamente el porcentaje de dilución.

El [informe del 3T de Azul](https://www.sec.gov/Archives/edgar/data/1432364/000143236426000046/a3q26earningsrelease-sec.htm) muestra una caída interanual del 1,8% en ingresos y del 39,4% en EBITDA. Son cifras trimestrales. Antes de proyectar beneficio distribuible hay que reconstruir el puente desde caja operativa hasta caja para el accionista tras combustible, arrendamientos, deuda y nuevas acciones.

**Resultado del diagnóstico** · bajista 0,077×, central 1,095×, alcista 1,594× y media ponderada con ruina 0,708×. Se muestra para examinar supuestos. Queda fuera del ranking y de la cartera automática adaptativos por cuatro reglas generales, sin lista negra por símbolo. Para reconsiderarla exigiría acciones diluidas conciliadas, vencimientos financiables y generación de caja recurrente tras arrendamientos incluso bajo estrés.

### Segunda valoración y sensibilidad

La [ficha de Alpha Spread](https://www.alphaspread.com/security/bovespa/azul3/summary) consultada con precio de BRL 11,25 al 16 de diciembre mostraba BRL 117,84 de valor base por acción. El [detalle del DCF](https://www.alphaspread.com/security/bovespa/azul3/dcf-valuation) del 28 de noviembre incluye un tramo de 2025 y una aportación positiva de inversión neta de BRL 33.016 millones descontados frente a BRL 43.431 millones de patrimonio estimado. Implica 368,6 millones de acciones frente a 400,8 millones en el corte local.

Si se deja esa aportación a cero manteniendo el resto constante, el resultado cae a **BRL 28,26**. La ficha permite mover el supuesto. Esta prueba identifica una partida decisiva sin demostrar que su signo sea incorrecto. El resultado carece de validez como precio objetivo hasta reconciliar períodos, arrendamientos y capital. Las referencias externas usan otras fechas y miden valor actual. Se mantienen fuera del entrenamiento y de la puntuación.

## Revisión de las 20 primeras de ADN

Cada fila indica qué podría romper la tesis a partir del corte. El puesto nuevo solo existe si el valor es elegible para el modelo adaptativo.

| Antes | Símbolo | Ahora | Qué hay que resolver |
|---:|---|---:|---|
| 1 | AZUL3 | Revisión | Reestructuración, valor por acción y servicio de deuda. |
| 2 | TWSE 6177 | Revisión | Con ventas +87,69% faltan caja neta y margen de flujo libre. Verificar cobros. |
| 3 | DBI | Revisión | Margen de caja del 4,15% frente al 0,59% neto y deuda de 3,81× la capitalización. Normalizar inventario. |
| 4 | [TBLA](https://www.sec.gov/Archives/edgar/data/1840502/000184050226000018/tbla-20260930.htm) | Revisión | El flujo trimestral bajó aunque creció a nueve meses. Conciliar la base de ventas a cinco años y el circulante. |
| 5 | KRX 034310 | Revisión | Margen neto del 0,60% frente al 9,71% de flujo libre. Verificar si la caja se repite. |
| 6 | KRX 008060 | Revisión | Crecimiento histórico extremo, pero margen de flujo libre del 0,65%. Separar adquisiciones y crecimiento orgánico. |
| 7 | ELIOR | 3.872 | Sin margen de flujo libre positivo y con deuda de 2,89×. Examinar refinanciación. |
| 8 | FLO | Revisión | Ventas +0,62% y margen neto del 0,58%. Identificar si la diferencia con caja es transitoria. |
| 9 | SIMH3 | Revisión | Deuda de 17,09× y margen de flujo libre de −7,89%. Reconstruir vencimientos y emisiones. |
| 10 | AGNT | 95 | La caja neta ayuda, pero el margen neto sigue negativo. Comprobar el margen normal de ciclo. |
| 11 | NRDS | Revisión | Caja libre del 14,83% frente al 6,06% neto. Conciliar remuneración en acciones y capital circulante. |
| 12 | GTLY | 89 | Crecimiento del 8,23% y margen de caja del 1,49%. Verificar capacidad de subir precios sin perder clientes. |
| 13 | APM | 1.128 | Ventas +86,65%. Probar la utilidad con precios y costes normalizados. |
| 14 | HDB | Revisión | Intermediario financiero. Requiere solvencia, mora, provisiones y rentabilidad sobre patrimonio. |
| 15 | KRX 001040 | Revisión | Deuda de 4,30× y margen neto de apenas 0,02%. Separar deuda de filiales y matriz. |
| 16 | TRENJ | Revisión | Ventas +81,32%. Separar crecimiento real, inflación y devaluación. |
| 17 | KCHOL | Revisión | Inflación elevada y cobertura incompleta de flujo libre. Valorar por partes y moneda. |
| 18 | TPEX 5206 | Revisión | Margen neto del 25,49% sin confirmar caja neta y conversión en efectivo. |
| 19 | PAGP | 1.280 | Pérdida neta, deuda de 1,82× y caso bajista de 0,35×. Conciliar distribuciones y mantenimiento. |
| 20 | GAU | 1.459 | Margen neto del 23,18% y caja del 6,67%. Ajustar precios del mineral e inversión de sostenimiento. |

## Las cinco primeras actuales y su riesgo principal

El promedio incluye el escenario de ruina. La puntuación incorpora el daño de las pérdidas, por eso puede quedar por delante una acción de menor múltiplo medio. Los múltiplos altos también muestran dónde concentrar la revisión de optimismo.

| Empresa y fuente | Puntos | Bajista / central / alcista | Media | Hipótesis que conviene intentar refutar |
|---|---:|---|---:|---|
| [Ruoyuchen · 3T26](https://static.cninfo.com.cn/finalpage/2026-10-28/1225631108.PDF) | 90,0 | 0,82 / 3,91 / 9,13× | 4,53× | El crecimiento trimestral de ventas del 50,56% debe sostenerse con caja. Verificar dependencia de marcas, retención y costes de adquirir clientes. |
| [Kulicke & Soffa · ejercicio 2026](https://www.sec.gov/Archives/edgar/data/56978/000005697826000038/ex991liveq42026.htm) | 89,2 | 0,65 / 3,65 / 8,78× | 4,41× | El rebote de equipos para semiconductores puede ser cíclico. Examinar cartera de pedidos, cuota y caja en un valle. |
| [Reddit · 3T26](https://www.sec.gov/Archives/edgar/data/1713445/000171344526000114/earningspressreleaseq326.htm) | 88,8 | 0,58 / 3,84 / 8,05× | 4,29× | Ventas +53% y usuarios activos diarios únicos +12%. Los efectos de red deben traducirse en monetización sin deteriorar participación ni diluir al accionista. |
| [Newborn Town · 9M26](https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1022/2026102200352_c.pdf) | 88,3 | 0,70 / 3,44 / 7,77× | 4,07× | El avance preliminar de ingresos del 33,8–36,8% necesita confirmación. Vigilar retención, gasto comercial y conversión en caja por acción. |
| [HBM Holdings · noviembre](https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1119/2026111900029.pdf) | 88,0 | 0,49 / 3,73 / 8,11× | 4,22× | Margen neto del 47,18% frente al 3,66% de flujo libre. Desagregar hitos y licencias. Para valorar fármacos se necesitan probabilidades por fase y caja hasta la siguiente lectura clínica. |

La clasificación de industria de KLIC y el riesgo clínico de HBM muestran límites del filtro. Que hayan pasado las reglas cuantitativas no resuelve esos riesgos. También se dejaron notas específicas en [Edding Genor](https://www.hkexnews.hk/listedco/listconews/sehk/2026/0828/2026082802648.pdf), [Sampoerna](https://www.sampoerna.com/en/media-center/sampoerna-maintains-market-leadership-amid-tobacco-industry-dynamics) y [Regal Partners](https://announcements.asx.com.au/asxpdf/20260824/pdf/07333jy7thtjcn.pdf).

## Del dato a la puntuación

1. La ficha a pantalla completa empieza por negocio, condiciones para duplicar y motivos que invalidarían la tesis. Después permite inspeccionar escenarios, pesos, riesgo, datos y competencia. La [watchlist de Alpha Spread](https://www.alphaspread.com/dashboard/watchlists) sirve de referencia visual. El contenido privado de una cuenta queda fuera del alcance.
2. El catálogo tiene **121 métricas en 12 grupos**. Cada fila permite comparar magnitud y distribución con la industria global, el país o un tamaño similar. Se excluye la propia empresa y se filtran duplicados identificables, se respetan divisas y se exigen cinco pares válidos. El percentil indica posición, no conveniencia. El gráfico es transversal. No hay una serie temporal completa para cada métrica.
3. De 5.977.763 cruces entre símbolos y métricas hay 4.056.917 valores disponibles y 4.014.783 comparables. Mediana de 88 comparaciones por empresa, mitad central de 75 a 97, máximo de 118. Hay 93 símbolos sin comparación y Beneish no tiene cobertura. Azul dispone de 86 métricas comparables frente a un universo de 118 pares. Su margen operativo del 11,86% supera la mediana del 4,79% entre 107 pares, lo que por sí solo dice poco sobre el valor residual de su capital.
4. La competencia final incluye indicios sobre márgenes, rentabilidad y caja. Siguiendo el criterio económico de la [metodología de Morningstar](https://advhypo.morningstar.com/Enterprise/VTC/EquityResearchReportv2.pdf#page=6), hay que demostrar retornos superiores al coste de capital a lo largo del tiempo y explicar su causa. Para confirmar una ventaja se necesitan cuotas, retención, fijación de precios o costes unitarios sostenibles frente a rivales directos.
5. El motor combina valor, calidad, Mayer, disrupción y ADN. Las ideas de rentabilidad e inversión tienen antecedentes en [Fama y French](https://www.sciencedirect.com/science/article/pii/S0304405X14002323) y [Novy-Marx](https://www.nber.org/papers/w15940). Los coeficientes, umbrales, transformaciones y reglas de este producto son hipótesis propias. No se atribuye a los autores el rendimiento de esta implementación.
6. Se estiman correlaciones de rangos entre cada modelo y retornos posteriores, agrupadas por perfil financiero y año. Se utiliza el plazo más próximo entre 1, 3, 5 y 10 años. Hay 96 remuestreos con ponderaciones exponenciales de cohortes y contracción hacia correlación cero equivalente a cinco cohortes. El peso cambia con cobertura, ciclo, caja, apalancamiento, crecimiento y escenario. El ranking usa una semilla estable para que abrir una ficha no reordene el universo. El panel permite variar el entorno y volver a muestrear la incertidumbre de pesos. Los percentiles de pesos no capturan toda la incertidumbre de retornos.
7. Sea M el múltiplo del accionista y H el horizonte en años. La señal anual usa 70% de E[ln M]/H y 30% de ln(E[M])/H. Se resta ln(1,03), 0,06 por fragilidad máxima y hasta 0,12 por cobertura incompleta. La puntuación es 100 dividido por (1 + exp(−10 × señal neta)). Se calcula después de valorar. Un 90 sobre 100 no significa un 90% de probabilidad de ganar. Ver [motor](../src/adaptive.js) y [aprendizaje](../src/learning.js).

## Cartera y dependencia

El ejemplo inicial elige cinco valores, como máximo dos por industria y 40% por posición, con posibilidad de efectivo. La matriz usa correlación de Pearson de rendimientos mensuales coincidentes a 36 o 60 meses, mínimo 24. Hay 4.888 series, 4.176 con al menos 24 meses y datos hasta octubre de 2026. De los diez pares entre las cinco primeras solo **KLIC y RDDT** tienen observaciones suficientes, con r ≈ 0,24 en 31 meses. Las celdas vacías no equivalen a correlación cero.

Monte Carlo usa 6.000 escenarios conjuntos con dependencias supuestas de 0,15, 0,30 y 0,60 según mercado, sector e industria. En el ejemplo de cartera Kelly a cinco años, el 92,65% de las simulaciones alcanzó 2× y el 0,97% acabó en pérdida. Al hacer coincidir los peores resultados manteniendo las distribuciones individuales, esas frecuencias pasan al **74,53% y 24,95%**. Es una prueba de tensión extrema. Muestra que el porcentaje depende de cómo se modelan las crisis conjuntas.

## Prueba cronológica y nivel de confianza

Cada 30 de abril se reconstruye el ranking estadounidense utilizando para aprender exclusivamente cohortes vencidas antes de la fecha. La cartera de prueba invierte un 5% en cada uno de los veinte primeros valores. Incluye dividendos reinvertidos, sin costes ni impuestos. La columna anual es una media geométrica anualizada entre compras solapadas. La prueba no reproduce la cartera global Kelly de cinco acciones.

| Plazo | Entradas | Carteras ≥2× | Selecciones ≥2× | Selecciones con pérdida | Anual del modelo | Anual SPY |
|---|---:|---:|---:|---:|---:|---:|
| 1 año | 13 | 1/13 | 24/260 | 105/260 | 14,84% | 14,21% |
| 3 años | 9 | 1/9 | 42/180 | 69/180 | 12,12% | 13,53% |
| 5 años | 5 | 3/5 | 35/100 | 31/100 | 16,33% | 13,29% |
| 10 años | 0 | — | — | — | — | — |

A cinco años hay 82 emisores distintos en 100 selecciones de 2017 a 2021. Cuatro de las cinco carteras superaron a SPY. Al quitar la mejor acción de cada cartera, el promedio anualizado cae al **11,53%**. En la entrada de 2021 el modelo proyectaba 2,95× y se observó 1,03×. Las cinco selecciones de veinte valores coinciden con el control que parte de pesos uniformes y mantiene los mismos ajustes por negocio y escenario. La parte aprendida aún no demuestra una ventaja incremental. Se pueden descargar los [resultados completos](../public/adaptive-backtest.json).

**Un intervalo de confianza del 95% describe la incertidumbre de una estimación bajo supuestos estadísticos.** No significa que una cartera tenga una probabilidad del 95% de duplicarse. Los años de entrada a cinco años se solapan y no forman cinco experimentos independientes. El panel calcula [intervalos binomiales exactos](https://www.itl.nist.gov/div898/software/dataplot/refman1/auxillar/propconf.htm) por calendarios sin solapamiento cuando es posible. Con este historial a cinco años no hay repeticiones suficientes. Véase la [interpretación del nivel de confianza según NIST](https://www.itl.nist.gov/div898/handbook/eda/section3/eda352.htm).

El historial reconstruido de la [SEC](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) puede incorporar correcciones posteriores. Faltan industrias fiables, margen operativo, consenso histórico y cobertura completa de empresas que desaparecieron. El registro prospectivo conserva una captura de las estrategias anteriores del 23 de noviembre de 2026, que vence el 23 de noviembre de 2031. Las capturas futuras admiten el modelo adaptativo. No se le atribuyen predicciones retroactivas.

## Prioridades para una siguiente validación

1. **Antes de asignar dinero** · congelar el universo invertible y el código en cada fecha, recopilar el dato conocido entonces con su fecha de publicación y conservar empresas excluidas, dividendos, ampliaciones, conversiones, divisas y costes de ejecución. Resolver la conciliación por acción de las candidatas.
2. **Antes de confiar en el ranking** · implementar valoración bancaria por patrimonio y ROE, arrendamientos para aerolíneas, valoración probabilística por proyecto en biotecnología y márgenes normalizados en cíclicas. Medir la rentabilidad incremental sobre capital y su persistencia en ciclos completos.
3. **Antes de publicar probabilidades** · reservar mercados y fechas sin tocar, bloquear los parámetros antes de probar, comparar con pesos uniformes y un índice invertible equivalente. Evaluar la frecuencia observada por rango de pronóstico, error de Brier para 2× y pérdida, drawdown y retorno neto de costes. Usar bloques temporales y agrupación por emisor para modelar dependencia. Evitar recalibrar sobre la muestra final.
4. **Antes de optimizar la cartera con correlaciones reales** · ampliar cobertura de precios, estimar una covarianza regularizada y verificar estabilidad y pérdidas en crisis. Comparar con igual ponderación y medio Kelly a igualdad de costes.

## Control de calidad de la revisión

Los denominadores cuentan componentes o preguntas en el alcance indicado, incluidas las comprobaciones incompletas. Cero defectos observados no garantiza que todos se hayan verificado. Los grupos se solapan.

### Calidad del panel

| Categoría | Defectos observados | Evaluación |
|---|---:|---|
| Utilidad y cobertura | 2 / 4 | Las fichas y el análisis por empresa están disponibles. Faltan cobertura de pares en la cartera y prueba prospectiva adaptativa. |
| Claridad | 0 / 4 | Se separan estimación, simulación y retorno observado. La comprensión por inversores principiantes sigue sin evaluarse. |
| Interacción y presentación | 0 / 4 | Se probaron fichas, pestañas, remuestreo y matriz. Queda pendiente la navegación exhaustiva con lector de pantalla. |

### Corrección analítica y robustez

| Categoría | Defectos observados | Evaluación |
|---|---:|---|
| Fuentes y confianza | 1 / 3 | El panel histórico admite revisiones posteriores. El contraste documental se limita a diez emisores. |
| Exactitud de valores | 0 / 4 | Se conciliaron escenarios y puntuaciones en 51 fichas, la aritmética del DCF de Azul y 540 selecciones históricas. No se reauditaron las cuentas de cada emisor. |
| Coherencia de gráficos | 0 / 4 | Contraste de muestras de valor, intervalos y frecuencias. Queda pendiente la revisión visual exhaustiva por métrica. |
| Trazabilidad | 1 / 3 | Se identifican corte, referencias externas y fechas del panel. Falta fecha de publicación original por dato fundamental. |
| Coherencia entre vistas | 0 / 3 | Se compararon ranking, detalle y archivo de auditoría. El Excel conserva la estrategia ADN, con etiqueta propia. |
| Controles de datos | 2 / 5 | Tres correcciones de ausencias y unidades verificadas. Beneish carece de observaciones y el histórico de exclusiones está incompleto. |
| Sustento de conclusiones | 0 / 4 | Hay evidencia para retener Azul y cuestionar la estabilidad de los resultados. La ventaja predictiva y la tasa futura de éxito siguen abiertas. |

### Reproducción

Con el universo del corte y las dependencias disponibles, ejecutar `npm run data` para reconstruir los archivos locales. `npm run adaptive:fit` requiere el panel histórico y recalcula tanto los pesos como la prueba cronológica. `npm run correlations` requiere las series de precios. `npm test` verifica comparables, riesgo, evidencia y el universo, y regenera el CSV. `node scripts/test-benchmark.mjs --coverage` calcula la cobertura de las métricas. `npm run build` genera la aplicación local. El informe permanece fechado aunque se regeneren los archivos.
