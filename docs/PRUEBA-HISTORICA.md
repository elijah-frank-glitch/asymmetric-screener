# ¿Mejora la selección al adaptar los pesos?

**Dictamen del 17 de diciembre de 2026 · evidencia parcial.** En esta réplica para grandes empresas de EE. UU., el aprendizaje alteró las puntuaciones, pero eligió los mismos conjuntos de 20 acciones que las reglas de negocio en las 24 combinaciones de entrada y plazo. Las reglas con aprendizaje rindieron menos que los pesos fijos en los tres horizontes. No hay base para promover los modelos sectoriales ni para presentar una probabilidad fiable de duplicación.

> **Cambio posterior (26 de diciembre de 2026).** El modelo de Mayer, uno de los cinco que combina el adaptativo, premiaba por error repartir más dividendo. Ahora premia reinvertir. `backtest.json`, `calibration.json`, `adaptive-backtest.json` y la evidencia de los expertos se recalcularon. Este estudio con miembros históricos **no**, porque sus datos de origen no están en el repositorio: describe el modelo anterior al cambio. En el backtest de EE. UU. la corrección no mejoró a Mayer (top 20 a cinco años, 13,1 % anual frente a 13,7 %).

## Resultados de la prueba cronológica

Rendimiento bruto anualizado, media geométrica de múltiplos terminales a igual plazo. Cada entrada es una cartera equiponderada independiente en su fecha de formación. Los periodos de tres y cinco años se solapan. No se suman como si fueran apuestas independientes.

| Plazo | Entradas | Pesos fijos | Reglas | Adaptativo | Adaptativo + sector | ADN | Todas las elegibles | SPY |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 año | 2014–2025 | 11,17% | 10,26% | 10,26% | 9,54% | 8,65% | 12,37% | 13,73% |
| 3 años | 2016–2023 | 11,41% | 11,15% | 11,15% | 10,78% | 11,41% | 11,62% | 13,93% |
| 5 años | 2018–2021 | 9,09% | 8,49% | 8,49% | 8,05% | 11,14% | 10,95% | 13,24% |

Las diferencias se calculan antes de redondear. A cinco años el adaptativo queda **0,61 puntos porcentuales anuales** por debajo del control fijo y 4,75 puntos por debajo de SPY. En cuatro entradas ganó una vez, empató una y perdió dos contra el control. Ninguna de sus cuatro carteras se duplicó. Son 80 selecciones de 47 emisores.

| Entrada a cinco años | Adaptativo | Fijo | Salidas anticipadas del adaptativo |
|---|---:|---:|---:|
| 2018 | 1,595× | 1,543× | 4 |
| 2019 | 1,408× | 1,408× | 5 |
| 2020 | 1,741× | 1,828× | 9 |
| 2021 | 1,304× | 1,436× | 6 |

### Qué se aisló

- **Pesos fijos** mantiene los cinco modelos al 20% en las tres ramas del escenario. Conserva los mismos filtros, parámetros de proyección dependientes de la empresa y penalizaciones por riesgo.
- **Reglas** parte del 20% y adapta los pesos según perfil económico, escenario, fragilidad y cobertura. **Adaptativo** añade al paso anterior un ajuste estadístico basado en la correlación de rangos entre señales y resultados ya vencidos. Los pesos se recalculan dentro de la prueba. Las cohortes con menos de 30 empresas por perfil se excluyen del ajuste. Cuando un grupo carece de evidencia, parte del 20%.
- El efecto aprendido a cinco años fue pequeño. La mayor separación de un peso inicial respecto al 20% fue de 3,52 puntos. El cambio absoluto medio de puntuación por fecha osciló entre 0,034 y 0,062 sobre 100. Con muestras pequeñas y contracción equivalente a cinco cohortes, la señal apenas modifica las decisiones. Subir su intensidad después de ver los resultados introduciría sobreajuste.
- **ADN** ordena por crecimiento logarítmico usando la misma muestra elegible. **Sectorial** modifica la señal previa a la función logística sumando la mitad de la diferencia anualizada de logaritmos entre el múltiplo sectorial central y el central genérico. El modelo bancario se evalúa aparte porque el ranking general excluye intermediarios.
- Al concentrar la cartera a cinco años en cinco o diez títulos, el adaptativo rindió 7,75% y 7,44%, frente a 7,50% y 7,04% con pesos fijos. El resultado cambia con la concentración. Las reglas sin aprendizaje produjeron los mismos rendimientos que el adaptativo también en esas dos variantes. Estos contrastes son exploratorios. Se midió el ranking con ponderaciones iguales, sin optimización Kelly.

## Supervivencia y construcción de los datos

Se reconstruyeron 15 cortes de abril entre 2012 y 2026 a partir de [componentes, intervalos y precios del S&P 500](https://github.com/Johnbrick123/sp500-data/releases/tag/snapshot-2026-12). Es una compilación pública independiente. Se usaron los [estados financieros de la SEC](https://www.sec.gov/dera/data/financial-statement-data-sets.html) en su [copia estructurada por trimestre](https://huggingface.co/datasets/syncster-data/economic-data/blob/main/sec/README.md). El informe anual debe haberse publicado antes del 1 de abril. Se extraen las cifras de su propio ejercicio, excluyendo segmentos, hechos de otras entidades y reexpresiones de años posteriores. Las etiquetas XBRL y la cobertura varían entre emisores.

De 7.549 observaciones de pertenencia al índice, 7.543 tienen CIK enlazado y 7.477 un informe anual utilizable. Quedan 7.206 registros con capitalización estimable después de deduplicar clases y aplicar controles. En 1.960 se aproximan las acciones con beneficio y beneficio por acción. Pasan los filtros 2.548 observaciones, contando años repetidos y fechas de aprendizaje. Las seis sin CIK corresponden a FRC y SBNY. Los precios y salidas se conservan en el universo, pero esos registros quedan fuera de las candidatas. Se controló la reapertura posterior a las suspensiones de SBNY y SIVB según las [notas de recuperación de la serie](https://github.com/Johnbrick123/sp500-data#readme).

La sesión de decisión es la penúltima de abril. La compra se simula al cierre de la última sesión, con dividendos reinvertidos. Los ajustes por splits intentan poner el precio de decisión y las acciones en la misma base. La primera prueba preliminar que usaba la misma sesión para calcular y ejecutar arrojó 9,72% a cinco años. Al separar las sesiones se obtuvo 8,49%. Esta sensibilidad a un solo día refuerza la cautela.

Al dejar el índice, se vende al último cierre disponible y se conserva el efectivo sin rendimiento. Se admiten hasta diez días de desfase para una salida y se registran en el CSV. En la cartera a cinco años hubo 24 salidas anticipadas, una con un día de desfase, CTXS. No se presume que toda exclusión sea una quiebra. Este protocolo puede perder el retorno posterior de adquiridas o empresas que siguieron cotizando fuera del índice. No reconstruye todos los pagos corporativos de una estrategia de mantener hasta vencimiento.

| Prueba de sensibilidad a cinco años | Anualizado |
|---|---:|
| Solo emisores que también pertenecían al índice en abril de 2026, usando información futura deliberadamente | 14,85% |
| Universo reconstruido en cada fecha | 8,49% |
| Al retirar la mejor acción de cada cartera | 6,40% |
| Si toda salida anticipada perdiera el 100% | 4,46% |

El primer contraste mantiene el aprendizaje histórico y restringe la selección final por el CIK futuro. La diferencia de 6,37 puntos describe esa selección retrospectiva concreta. La pertenencia al índice hoy no equivale a seguir cotizando. Las empresas elegibles originales del screener y la composición histórica del S&P 500 son universos distintos. No se puede atribuir la diferencia con la auditoría anterior exclusivamente al sesgo de supervivencia.

## Validación de probabilidades

Se evaluaron 4.102 observaciones empresa–fecha–plazo con ventanas de prueba posteriores al entrenamiento. Las probabilidades brutas suman las masas de los cuatro escenarios que cumplen el evento. Para cada entrada se usan únicamente cohortes cuyo año final es estrictamente anterior. La tasa base se estima con un éxito y un fallo previos. Dentro de cada tramo de 20 puntos porcentuales, se contrae la frecuencia hacia esa tasa con peso equivalente a 50 observaciones. Se usa el mismo calibrador de todas las elegibles para examinar el top 20. Los eventos se estiman de forma separada y no constituyen una distribución conjunta.

| Evento a 5 años en el top 20 | Media bruta | Recalibrada | Realizada | Brier bruto | Brier recalibrado | Brier de la tasa previa |
|---|---:|---:|---:|---:|---:|---:|
| Multiplicar por 2 o más | 37,88% | 36,40% | 25,00% | 0,3228 | 0,2015 | 0,1951 |
| Terminar en pérdida | 30,77% | 17,20% | 30,00% | 0,2117 | 0,2258 | 0,2215 |

En 30 selecciones con pronóstico bruto de duplicación del 60–80%, solo 4 lo consiguieron. El modelo se mostró especialmente optimista en sus mayores convicciones. Para duplicación, la recalibración redujo el error del top 20 aunque quedó detrás de una tasa histórica simple. En las 712 observaciones elegibles a cinco años, el Brier recalibrado de duplicación fue 0,1960 frente a 0,1984 de la tasa previa. **Una mejora pequeña en toda la muestra no se trasladó a las acciones seleccionadas.** A un año los escenarios brutos del top 20 asignaron cero a duplicar, aunque sucedió en 12 de 240 compras. La distribución discreta necesita colas más realistas.

El [error de Brier](https://scikit-learn.org/stable/modules/calibration.html) mide el error cuadrático de la probabilidad, donde menor es mejor. Se complementa con las frecuencias observadas por intervalo. El contraste anualizado adaptativo menos fijo a un año dio −0,90 puntos y un intervalo exploratorio del 95% de −2,03 a +0,05 puntos con 4.000 remuestreos conjuntos en bloques circulares de dos años. No se presenta intervalo cuando hay menos de tres bloques de longitud máxima entre dos y el plazo. Faltan bloques a tres y cinco años y entrenamiento separado a diez. Las fechas se repiten entre pruebas. No hay certeza del 95% sobre la próxima inversión.

## Valoraciones sectoriales

Las fichas muestran estos escenarios como contrastes independientes. Las reglas y los coeficientes son hipótesis experimentales. No se activan en la cartera automática porque el resultado conjunto empeoró en los tres plazos.

| Sector | Método | Casos a cinco años | Error de referencia | Error sectorial |
|---|---|---:|---:|---:|
| Bancos | Patrimonio por acción, ROE retenido, dividendos y P/B justificado | 89 | 0,531 | 0,648 |
| Software | Flujo libre por acción con crecimiento decreciente y dilución | 39 | 0,504 | 0,806 |
| Aerolíneas | Margen de flujo libre y descuento por deuda | 4 | 0,621 | 1,205 |
| Cíclicas | Margen normalizado entre empresa y referencia sectorial | 52 | 0,908 | 1,562 |

El error es la media de la distancia absoluta entre logaritmos de múltiplos, con piso de 0,02×. En bancos se compara con 1× y en otros sectores con el caso central adaptativo. Se cuentan observaciones repetidas y el tamaño para aerolíneas es especialmente pequeño. El instrumento de biotecnología calcula cuánto deben valer los proyectos para justificar una duplicación. Faltan probabilidades clínicas y flujos por fase para calcular un valor esperado de cartera de proyectos.

Como referencia conceptual se usaron los criterios de [valoración financiera](https://pages.stern.nyu.edu/adamodar/New_Home_Page/littlebook/bankvaluedriver.htm) y [normalización cíclica](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/valquestions/normearn.htm) de Aswath Damodaran. La aproximación cíclica usa una mediana contemporánea de márgenes positivos, con 7% si hay menos de cinco comparables. Falta un ciclo histórico completo. Los estados extraídos no permiten confirmar capital regulatorio ni homogeneizar todos los arrendamientos.

## Alcance y reproducibilidad

La selección ya incluye empresas desaparecidas del índice. Subsisten sesgos de cobertura, identidad histórica, ausencia de emisores sin estados comparables y calidad de datos. Los enlaces CIK se basan en los archivos de presentación y [excepciones por fecha](../scripts/backtest/pit-aliases.json). Los informes pueden tener capital, moneda o perímetro distintos. El criterio de venta es una aproximación. Los rendimientos se presentan antes de comisiones, deslizamiento e impuestos. La muestra de EE. UU. no sustituye una validación global ni un registro prospectivo.

La pantalla Backtest abre este estudio por defecto. El ranking global conserva el ajuste previo, identificado como experimental y con sesgo de supervivencia. No se han transferido coeficientes extraídos del S&P 500 a 49.403 empresas. Los pasos con más valor son completar las salidas corporativas, incorporar supuestos verificables por industria, congelar una versión antes de evaluarla en mercados y fechas reservados y exigir que la calibración supere la tasa base en selecciones reales.

- [Resultados agregados y huellas de versión](../public/pit-study.json) y [registro por acción](../data/audit/pit-replay.csv). Las columnas de estrategia indican posición del 1 al 20 y 0 si no se seleccionó la acción.
- El [constructor de datos](../scripts/backtest/pit-data.py) usa Python 3.12 con DuckDB 1.4.3 y curl. Desde la raíz, ejecutar `python scripts/backtest/pit-data.py --fetch --rebuild` para recuperar archivos ausentes y reconstruir el panel. Los datos brutos y el CSV quedan locales.
- `npm run pit:study` ejecuta la [evaluación](../scripts/backtest/pit-test.mjs). `npm run pit:check` comprueba la reproducción contra el agregado guardado. `npm test` valida cálculos, plazos, salidas, composición, escenarios y vistas. `npm run build` compila la aplicación.
