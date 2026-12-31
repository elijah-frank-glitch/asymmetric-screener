# Asymmetric · investigación de acciones globales

[Abrir Asymmetric](https://asymmetric-screener.vercel.app/) · [Resultados de ML](docs/ML.md) · [Protocolo](docs/PROTOCOLO-ML.md) · [Registro prospectivo](data/predictions/ml)

La portada es un **[buscador de ideas](docs/BUSCADOR.md)** en español: convierte una frase en condiciones editables, comprueba qué pasó con acciones así en el pasado y genera tesis que se examinan con años no vistos.

**Explorar** muestra el universo como una galaxia: cada estrella es una empresa, se puede recorrer, pulsar y viajar hasta su ficha. Cada ficha abre con un mundo dibujado con sus datos y una historia anual que se arrastra. [Cómo se construye](docs/ARQUITECTURA.md).

La pestaña **Qué puede pasar** estima la probabilidad de acabar en 2×, 3× o 5× a uno, tres o cinco años. Permite investigar empresas pequeñas y medianas, pérdidas, desacuerdo entre modelos, solvencia y dilución. En la prueba principal a cinco años el ML obtuvo 5,88 % anual neto frente a 13,12 % de SPY, 8,99 % fijo y 8,38 % dinámico. Las cuatro ventanas se solapan. El resultado no acredita una ventaja de inversión.

La pestaña **Filtrar** mantiene los escenarios por acción. Empieza en el modelo adaptativo a cinco años. Su score ordena oportunidades por retorno y riesgo y debe leerse por separado de las probabilidades experimentales.

**[Auditoría del corte del 23 de noviembre de 2026](docs/AUDITORIA.md)** · 49.403 símbolos, 121 métricas, 12.156 candidatas tras los controles adaptativos. Los números cambian al actualizar el universo.

- **Terminal desplegable** en todas las pestañas (Ctrl J): empresas, filtros, distribuciones, correlaciones, comprobación histórica, riesgo y calculadoras, con exportación a CSV.
- **Mis posiciones**: valor, concentración, diversificación real, tormentas y reglas propias. Se guarda solo en el navegador.
- Vista rápida por empresa: resumen en lenguaje simple, 100 desenlaces posibles, constructor de escenarios, lista de verificación, precio frente al S&P 500 y empresas parecidas.
- Fichas de pantalla completa con negocio, riesgos, escenarios, ponderaciones por modelo y gráficos de comparación por industria, país o tamaño.
- Cartera con matriz de correlación histórica, simulación Monte Carlo y prueba de pérdidas conjuntas.
- Evaluación cronológica con control de pesos uniformes y registro prospectivo separado.
- El Excel mantiene la teoría ADN. Para el ranking adaptativo a cinco años, ejecutar **npm run audit** y consultar **data/audit/revision-empresas.csv**.

## Prueba con miembros históricos

[Resultados, metodología y limitaciones](docs/PRUEBA-HISTORICA.md). La vista principal de **¿Habría funcionado?** utiliza el S&P 500 de cada fecha y estados financieros publicados. La prueba anterior y el ranking global se mantienen diferenciados. El estudio genera un CSV local con las selecciones y probabilidades.

## Desarrollo local

Con Node 22 o posterior ejecutar **npm ci** y **npm run fetch** para el universo global. Después ejecutar **npm run data** y **npm run dev**. La aplicación incluye los modelos ya estimados, sin necesidad de Python. Los agregados y la primera cohorte están versionados. La [guía de reproducción](docs/ML.md) detalla los datos de investigación adicionales. Para comprobar la aplicación, ejecutar **npm test** y **npm run build**. **npm run adaptive:fit** y **npm run correlations** regeneran los resultados históricos si se dispone del panel y los precios locales.

## Estructura

Las capas y cómo ampliarlas están en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

```
scripts/fetch-universe.mjs   descarga todas las acciones (TradingView scanner)
scripts/fetch-profiles.mjs   descripciones de negocio (Yahoo Finance), reanudable
scripts/metrics.mjs          catálogo de métricas
scripts/industries.mjs       sectores/industrias en español + cómo gana dinero cada una
scripts/build-data.mjs       genera public/data (núcleo + métricas bajo demanda + fichas)
scripts/build-excel.mjs      genera public/Universo_Global_Multibagger.xlsx
src/model.js                 motor: proyección, escenarios, Kelly, portafolio
src/engine.js                score, confianza de datos, filtros sobre todo el universo
src/components/              UI (React)
src/sections/                instrumentos de cada pestaña
src/investor/                posiciones, reglas, avisos y meta del inversor
src/terminal/                terminal de órdenes (Ctrl J)
src/vista/, src/cover/       paisajes por capas, paneles y gráficos
```

## Actualización opcional desde la red

```bash
npm install
npm run fetch            # universo global (~1 min)
npm run fetch:profiles   # descripciones (~1-2 h la primera vez, luego incremental)
npm run data             # archivos de la app + Excel
npm run dev
```

## Despliegue

Vercel ejecuta `npm run vercel-build`, que descarga datos frescos (o usa `data/universe.json.gz` como respaldo), genera los archivos y compila la app. Un GitHub Action semanal agrega descripciones de empresas nuevas y hace commit, lo que dispara un redeploy con datos actualizados.

## Aviso

El modelo es experimental. La simulación depende de supuestos y el historial favorece a las empresas supervivientes. No hay evidencia para asegurar una duplicación del capital. Se puede perder toda la inversión.
