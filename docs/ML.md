# Asymmetric · evaluación probabilística

**Versión ml-2026.12.1 · 21 de diciembre de 2026.** El modelo no superó los tres controles de la [prueba principal](PROTOCOLO-ML.md). Conservamos los resultados íntegros y las primeras predicciones prospectivas. Esta herramienta sirve para investigar empresas. El ranking es experimental y puede sobrestimar sustancialmente la probabilidad de éxito.

## Comparación fuera de muestra

Cada columna representa una cartera independiente de 20 acciones a cinco años. Se cobra un 0,25 % al comprar y otro 0,25 % al vender, también en SPY. Las cifras son medias geométricas anualizadas en USD de cuatro ventanas iniciadas en 2018, 2019, 2020 y 2021. Las ventanas se solapan. Solo se utilizan cohortes que vencieron en un año anterior al de selección. Las comparaciones por tamaño o país son secundarias y no se eligió un ganador a posteriori.

| Mercado de prueba | Casos | ML por 2× | ML por 3× | ML por 5× | Robusta sobre 2× | Fijo | Dinámico | SPY |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| S&P 500 histórico, principal | 712 | 5,88 % | 6,43 % | 4,99 % | 5,94 % | 8,99 % | 8,38 % | **13,12 %** |
| China, acciones A | 12.389 | 6,03 % | 7,11 % | 3,57 % | 6,14 % | 1,51 % | 1,36 % | **14,00 %** |
| India, muestra NSE | 177 | 18,27 % | 17,68 % | 17,99 % | 6,58 % | **19,26 %** | **19,26 %** | 13,76 % |
| EE. UU. ampliado, fuera del índice | 1.278 | 8,73 % | 10,85 % | 8,10 % | 10,06 % | 12,66 % | 12,51 % | **13,12 %** |

Las tasas de SPY difieren por las fechas de cierre en abril, mayo y octubre. Las pruebas internacionales tienen riesgo de divisa, diferencias de composición e índices de referencia locales distintos. La comparación con SPY se hace desde la perspectiva de patrimonio final en USD. Los resultados no son el historial de una cuenta ni una única curva de capital. El universo ampliado estadounidense y la muestra india conservan sesgo de supervivencia. El modelo no ha demostrado una ventaja mundial.

**Small y mid caps** entre USD 300 millones y menos de USD 10.000 millones al comprar. En China, ML por 2× obtuvo 4,50 % frente a 1,51 % fijo, 1,31 % dinámico y 14,00 % de SPY. En el grupo estadounidense ampliado obtuvo 10,45 % frente a 14,47 %, 13,40 % y 13,12 %. India tuvo tres cohortes con 20 o más candidatas y la muestra del S&P solo dos. Los cortes sin suficientes empresas quedan explícitamente fuera de las estadísticas.

## ¿Qué significa el porcentaje?

El objetivo es el múltiplo bruto de la riqueza final por dólar invertido incluyendo ajustes cuando están disponibles. Llegar a 2× durante unos días y cerrar en 1,8× cuenta como fallo. Los eventos 5×, 3× y 2× son anidados. Una pérdida superior al 50 % se mide al vencimiento y puede ser reversible. No se infiere cuándo se recuperará una acción.

En la muestra principal hay 712 observaciones y 253 emisores. En los 80 puestos del top 20 por 2× hubo 12 aciertos (15 %) frente al 38,14 % previsto, 26 pérdidas y 15 caídas superiores al 50 %. Ninguna ventana de la estrategia ganó a SPY. Se trató de un modelo demasiado optimista en el extremo del ranking.

| Evento | Frecuencia observada entre elegibles | Pronóstico medio | Brier ML | Brier de la frecuencia local anterior |
|---|---:|---:|---:|---:|
| 2× | 25,14 % | 30,04 % | 0,1993 | 0,1984 |
| 3× | 9,41 % | 8,55 % | 0,0880 | 0,0857 |
| 5× | 2,11 % | 1,10 % | 0,0208 | 0,0207 |

El Brier es el promedio del error cuadrático entre la probabilidad y 0 o 1. Menor es mejor. Incluso una previsión poco informativa tiene Brier bajo para un evento muy raro. Se contrasta contra la frecuencia anterior de ese mercado con suavizado de Laplace. [Guía de calibración de scikit-learn](https://scikit-learn.org/stable/modules/calibration.html). Las diferencias anualizadas llevan un intervalo exploratorio de 95 % por 4.000 remuestreos temporales pareados de bloques de longitud máxima entre dos y el plazo en años, solo con al menos tres bloques. Para cinco años no hay 15 ventanas. Ningún intervalo mediría la certeza de que una empresa se multiplique.

## Algoritmo y límites

1. **Señales disponibles al entrar.** Diecisiete variables de valoración, rentabilidad, deuda, tamaño, rotación, crecimiento y distancia al mínimo. Se acotan extremos y se imputan medianas del entrenamiento con indicadores de ausencia. Las etiquetas de empresa y los retornos posteriores quedan fuera. Se da igual masa a cada mercado y año de ajuste. La empresa puede aparecer en más de una cohorte.
2. **Distribución.** Seis intervalos con fronteras 0,5×, 1×, 2×, 3× y 5×. Mezcla a partes iguales de regresión logística multiclase regularizada y 64 [árboles extremadamente aleatorios](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.ExtraTreesClassifier.html) con profundidad máxima cinco. Contracción hacia la frecuencia previa conjunta. Se suma la cola correspondiente. El desacuerdo mide la distancia entre ambos clasificadores después de la contracción. La sensibilidad sustituye una variable por su mediana, conserva las demás y vuelve a ejecutar el modelo.
3. **Cortes temporales.** Ajuste en S&P 500 y China exclusivamente. Para una entrada en Y el año de formación más el horizonte de cada fila de entrenamiento debe ser inferior a Y. India y el grupo fuera del índice quedan fuera del ajuste del ML. Esto no excluye que un emisor haya pertenecido al S&P 500 en otro año. El comparador dinámico utiliza su propia información local ya vencida. El control fijo asigna 20 % a cada uno de cinco expertos. En ambos se ordena por el score de retorno y riesgo y se iguala el peso de las 20 posiciones. En el S&P se comprueban automáticamente los múltiplos brutos contra la [réplica previa](PRUEBA-HISTORICA.md).
4. **Versión publicada.** El ajuste posterior a las últimas observaciones de 2026 incorpora 43.974 casos a un año, 34.634 a tres y 25.827 a cinco. En estos últimos hay 374 éxitos de 5×. El ajuste se usa para predicciones posteriores al último vencimiento. El servidor ejecuta coeficientes y árboles congelados en JavaScript. Se comprobó una desviación máxima inferior a 0,000001 puntos porcentuales en 120 ejemplos reservados para paridad. Actualizar datos no vuelve a entrenar el modelo.
5. **Aplicación global.** TradingView aporta fundamentales y precios del listado primario en cada compilación. En ML, si falta el flujo móvil y el cierre fiscal tiene como máximo 15 meses, se admite el flujo anual con margen reconciliado sobre ingresos del mismo ejercicio. La ficha indica FY y la fecha. Hay diferencias entre cifras móviles y las anuales del estudio. El universo en vivo usa información que algunas series históricas no cubren. Una extrapolación geográfica o de tamaño puede fallar aun con buena calidad contable.

### Riesgo de eventos

El modelo anual de riesgo discreto para declarantes estadounidenses no financieros usa estados 10-K, con una exposición por CIK y año hasta el primer [8-K, apartado 1.03](https://www.sec.gov/about/form8-k.pdf), que indica un procedimiento concursal o intervención. Modela el reporte, no todas las formas de quiebra o de pérdida permanente. Una segunda regresión estima incrementos de al menos 20 % en las acciones medias diluidas o básicas comparando dos ejercicios en el siguiente informe. La cifra puede incluir fusiones y remuneración en acciones. Faltando un informe comparable la etiqueta queda censurada. La base incluye 35.555 exposiciones desde 2012. El corte individual publicado es de abril de 2026 a marzo de 2027, con seguimiento del registro de eventos hasta el 26 de octubre de 2026. No se extrapola a otros emisores.

En 2014–2025 hubo 279 primeros eventos de 28.851 exposiciones de prueba. El Brier bajó de 0,00958 a 0,00937. Se observaron 1.697 expansiones entre 17.608 casos comparables, con Brier 0,06277 frente a 0,08800. Se censuraron 11.243 casos. El resultado de dilución es condicional a la disponibilidad de otro informe. Hay sesgo si las empresas sin informe son las más frágiles.

### Cartera robusta y registro

Se optimizan los pesos sobre las primeras 20 por probabilidad de 2× en la prueba. La web permite variar el objetivo y los filtros. El criterio combina las probabilidades de 2×, 3× y 5× con coeficientes de 1, 0,5 y 0,25 y resta la probabilidad de pérdida y la mitad de la de pérdida superior al 50 %. Penaliza desacuerdo, concentración y el riesgo cuadrático de un choque compartido. Usa una matriz con correlación supuesta de 0,40 entre industrias y 0,65 dentro de una industria y un choque conjunto de 50 % más 35 % de la probabilidad de pérdida y 15 % de la de pérdida superior al 50 %. Son hipótesis de estrés. Se limita cada emisor al 7,5 %, cada industria al 22,5 % y el capital invertido al 90 %. En India, una única categoría de industria reduce mucho la exposición, lo que limita la comparación. Una opción de la web penaliza correlaciones positivas superiores a 0,25 con al menos 24 de 60 meses disponibles. Queda desactivada en las pruebas y en las predicciones congeladas para impedir que el pasado utilice la correlación actual.

El [registro prospectivo](../data/predictions/ml) guarda hipótesis globales y small/mid caps por separado, precios indicativos, divisas y controles con huella SHA-256. La escritura exclusiva evita un segundo registro en la misma fecha. Los cambios al archivo quedan en el historial de Git. Para validar un vencimiento se requiere conciliación documentada de todos los múltiplos totales en USD, incluidos deslistados, dividendos y canjes. Un resultado parcial no se puntúa. El registro de ML es independiente de los escenarios del track record anterior.

## Fuentes, cobertura y reproducción

- [Composición histórica y precios del S&P 500 y SPY](https://github.com/Johnbrick123/sp500-data/releases/tag/snapshot-2026-12), [estados financieros SEC](https://www.sec.gov/data-research/sec-markets-data/financial-statement-data-sets) y [copia utilizada de los registros SEC](https://huggingface.co/datasets/syncster-data/economic-data). Se conserva la última marca de una salida anticipada y se comprueba su sensibilidad a una recuperación de cero. Cobertura imperfecta de informes y de pagos de liquidación.
- [joshuaxql, qlib_data](https://huggingface.co/datasets/joshuaxql/qlib_data). Acciones A con fechas de publicación, clasificación histórica y precios ajustados. Se sustituye flujo de caja por FCFF donde procede. El universo depende de los instrumentos presentes en el proveedor, su cobertura de bajas y los filtros de negociación. Se excluye el tratamiento especial conocido al entrar. Sin cierre en las últimas once sesiones se usa cero y se contrasta con recuperar 1×.
- [PhdSatyam, Phddata](https://github.com/PhdSatyam/Phddata), datos bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se filtran, convierten a dólares y transforman sus cuentas anuales en ratios. [Precios NSE de tejhq](https://huggingface.co/datasets/tejhq/indian-markets) solo para investigación local. Se supone un retraso de siete meses y se coteja el identificador. Hay cobertura parcial y posibles revisiones retrospectivas. No se publican las series de origen.
- [Tipos del BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). Se utiliza la última referencia de día anterior. El archivo local histórico de Yahoo Finance se usa para la muestra estadounidense ampliada y las correlaciones. Su selección por símbolos actuales introduce supervivencia.

Los [agregados](../public/ml-study.json) y los modelos portátiles permiten auditar el resultado y publicar la app sin las bases originales. La réplica completa requiere los paneles de origen, el mapa de CIK y las series mensuales del mismo corte. Para obtener un mapa actualizado de la SEC configurar SEC_USER_AGENT con identificación y contacto. Se puede descargar la muestra adicional con npm run backtest:prices tras obtener el universo local. Los archivos que cambian con el tiempo pueden producir resultados diferentes. Los archivos originales permanecen en data/backtest/raw y data/backtest/prices, excluidos del repositorio. Utilizar Python 3.12 con los paquetes de scripts/ml/requirements.txt y Node 22 o posterior.

```bash
python scripts/backtest/pit-data.py --fetch
python scripts/ml/sources.py --fetch
python scripts/ml/panels.py
python scripts/ml/us.py
npm run pit:study
npm run ml:prepare
python scripts/ml/train.py
python scripts/ml/events.py
npm run ml:study
npm run ml:check
npm run data
npm test
```

Los archivos locales data/audit/ml-replay.csv y data/audit/events.csv conservan el detalle de las decisiones y sus resultados. Las pruebas se diseñaron tras conocer el estudio anterior. No existe un ensayo prospectivo vencido ni una garantía de rentabilidad. Para uso profesional se necesita revisar las licencias de datos, ejecutar una validación verdaderamente prospectiva y estimar impuestos, liquidez, diferenciales e impacto de mercado por plaza.
