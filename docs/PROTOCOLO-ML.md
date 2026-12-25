# Protocolo de evaluación de Asymmetric ML · diciembre de 2026

Especificación de la primera prueba, escrita antes de calcular el rendimiento del nuevo modelo. Se conocen los resultados de las estrategias antiguas sobre el S&P 500. La prueba es retrospectiva. Se congelará también una cohorte nueva con las predicciones de la versión publicada.

## Pregunta principal

¿Seleccionar las 20 acciones con mayor probabilidad de terminar en al menos 2× en cinco años mejora el retorno compuesto anual frente a SPY, la mezcla fija de cinco expertos al 20% y la mezcla adaptativa? La comparación principal usa la composición histórica del S&P 500, los mismos filtros de elegibilidad para todo modelo, 5% por acción y los gastos definidos abajo. SPY es una referencia externa. Se conservan todos los años admisibles y también los resultados desfavorables.

Como pruebas secundarias se usan los rankings por 3× y 5×, un criterio que penaliza pérdidas y la cartera con restricciones. Se prueban además uno y tres años. El índice de precios se usa con dividendos reinvertidos cuando están disponibles. La medida es riqueza terminal en USD, sin importar si el precio cruzó el objetivo antes del vencimiento. Las bandas de tamaño en USD son de 100 a menos de 300 millones, de 300 millones a menos de 2.000 millones, de 2.000 a menos de 10.000 millones y de 10.000 millones en adelante. Son definiciones de trabajo.

## Entrenamiento y controles

Entrenamiento progresivo con paneles fechados del S&P 500 y acciones A de China. India y las acciones de la muestra ampliada estadounidense quedan fuera del entrenamiento. Se mide cada mercado por separado. Para una compra en el año Y solo se ajustan modelos, estadísticas y pesos con cohortes que vencieron antes de Y. Se excluyen observaciones sin precio de entrada, jamás se filtra la selección en función de la cotización futura. Se informan las faltas de cobertura y una sensibilidad adversa para salidas. Las carteras con menos de 20 candidatas se omiten en lugar de reducir el número de títulos a posteriori. Se distinguen los cortes con supervivencia residual.

Se usan bandas terminales mutuamente excluyentes con fronteras en 0,5×, 1×, 2×, 3× y 5×. Modelo principal de clasificación multiclase con mezcla a partes iguales de regresión logística regularizada y árboles extremadamente aleatorios poco profundos. La suma de colas preserva el orden de probabilidades. Se suavizan categorías raras hacia su frecuencia histórica, se limitan valores extremos y se evita imputar variables con información de años posteriores. El conjunto de características excluye identificadores, ticker, retornos futuros y composición futura. La comparación de modelos se hace sobre las mismas empresas y fechas. No se elige un horizonte o mercado como principal tras ver los resultados.

Se evalúan Brier, error por banda, cobertura, frecuencia de acierto en la selección y frecuencia de pérdida. Se compara contra la frecuencia histórica disponible antes de la entrada. Los pronósticos extremos con pocos casos no se consideran calibrados. La incertidumbre de las diferencias anuales se estima con remuestreo pareado por bloques temporales cuando hay al menos tres bloques. Ventanas superpuestas y emisores repetidos impiden interpretar el número de acciones como observaciones independientes. Una ventaja en la media sin intervalo fiable se etiqueta exploratoria.

## Ejecución y riesgo

Se descuenta un supuesto de 25 puntos básicos por compra y otros 25 por venta, también para SPY para aislar el efecto del ranking. Se muestra la comparación bruta. No se modelan impuestos ni impacto de mercado específico. La cartera robusta usa diversificación, topes por emisor e industria, pérdida conjunta bajo estrés y una reserva líquida. Se prueban comparaciones con ponderación uniforme, sin modificar las entradas según el resultado obtenido.

El riesgo de evento concursal se aproxima mediante 8-K apartado 1.03 y la dilución mediante expansión de acciones en circulación. Son desenlaces distintos del deterioro de precio. Las etiquetas se limitan a los datos disponibles. Un valor ausente no se interpreta como inexistencia del riesgo. La aplicación muestra diferencias entre mercados de entrenamiento, mercados de prueba y extrapolación global.
