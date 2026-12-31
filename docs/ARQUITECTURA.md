# Arquitectura de la aplicación

Todo se ejecuta en el navegador. No hay servidor propio ni cuentas: los datos se generan al publicar y lo personal se guarda en `localStorage`.

## Capas

| Capa | Carpeta | Regla |
| --- | --- | --- |
| Datos | `scripts/`, `src/data.js`, `src/corebin.js` | Núcleo binario al abrir; cada métrica y cada ficha se descarga cuando hace falta. |
| Modelo | `src/engine.js`, `src/model.js`, `src/adaptive.js`, `src/ml/` | Funciones puras. La interfaz no cambia sus resultados. |
| Inversor | `src/investor/` | `store.js` valida y guarda, `risk.js` calcula, `hooks.js` lo conecta con React. |
| Terminal | `src/terminal/` | `commands.js` interpreta y calcula sin tocar la pantalla. `Dock.jsx` y `Console.jsx` solo dibujan. |
| Secciones | `src/sections/` | Un instrumento por pestaña. El cálculo vive en archivos `.js` que se prueban aparte. |
| Mundos | `src/world/`, `src/annual.js` | `constellation.js` coloca cada empresa, `galaxy.js` y `planet.js` la dibujan en WebGL, `identity.js` deduce aspecto, titular y composición de sus datos. |
| Guías | `src/guide/`, `src/tabs.js` | Cada pestaña tiene nombre, propósito y una explicación por pasos con sus propios datos. |
| Paisajes | `src/vista/`, `src/cover/` | Imágenes por capas, paneles plegables y gráficos compartidos. |

## Mundos: qué significa cada rasgo

- El suelo sale del sector; el tamaño, de las ventas del año elegido frente a su mejor año; el aire, del margen bruto; los anillos, de la caja neta; las grietas, de la deuda; las luces, del ROIC; las nubes, de la beta.
- **Un rasgo sin dato no se dibuja.** El azar, con semilla en el símbolo, solo decide matices.
- Un banco no se agrieta por su deuda, y su titular no usa medidas de operación como el flujo libre o el ROIC.
- `catchOf` elige como titular el dato más poco común y evita repetir lo que ya se buscó.
- Los futuros se dibujan en contorno y con la palabra supuesto. El pasado, en sólido.
- `planet.js` compila un programa por suelo. Un único programa con los nueve tardaba 19,7 s en Direct3D.

## Historia anual

`scripts/fetch-annual.mjs` obtiene hasta doce ejercicios por empresa. `scripts/build-data.mjs` los reparte en `public/data/years/` y calcula las métricas de constancia. Un año que falta corta la racha: nunca se salta. Si la descarga falla, se usa `data/annual.json.gz`.

## La ficha a fondo

- `src/statements.js` reúne los cuatro estados a partir de tres fuentes, en este orden: SEC (`data/statements-us.json.gz`), historia anual corta y estados ampliados (`data/statements.json.gz`, opcional). Lo que no está se queda vacío. También contiene los supuestos (`KNOBS`, `presets`) y la proyección (`project`), con sus reglas escritas junto al código.
- `src/verdict.js` deduce ventajas, desventajas, puntos de mejora, moat y preguntas. Cada veredicto lleva el dato que lo sostiene; sin dato no hay veredicto. El moat fundamental separa lo que dice la descripción de lo que muestran las cifras.
- `src/components/Dossier.jsx` dibuja las seis piezas y la capa que se abre al tocarlas. `scripts/build-data.mjs` publica `public/data/st/` en bloques de cien empresas y la ficha pide solo el suyo.

## Big Bang y buscador

- `src/cover/bang.js` es el motor de partículas y `src/components/BigBang.jsx` el guion. Al terminar, cada partícula viaja al lugar que su empresa ocupa en el cielo de la portada (`Field.restAt`). La primera visita ve la guía completa; las siguientes, una versión corta. No aparece con movimiento reducido ni al abrir un enlace directo.
- `src/components/SearchLayer.jsx` es el buscador a pantalla completa. Sus piezas viven en `src/search/parts.js` y una prueba comprueba que el intérprete entiende cada una.

## Tacto

- `src/touch.js` ilumina e inclina las tarjetas con el ratón o el dedo, con un solo oyente. Las gráficas usan `probe()` para leerse igual de ambas formas. `useReveal` anima lo que entra en pantalla y marca solo lo que observa: si algo falla, el contenido sigue visible.

## Añadir una orden a la terminal

1. Declararla en `COMMANDS`, dentro de `src/terminal/commands.js`, con un ejemplo que funcione.
2. Escribir su función. Devuelve un bloque: `table`, `card`, `hist`, `ok` o `error`.
3. `scripts/test-terminal.mjs` ejecuta el ejemplo de cada orden, así que una orden rota no pasa las pruebas.

## Añadir una pestaña o un instrumento

1. Usar `Vista` para la cabecera, `Panel` para cada bloque plegable y `Readouts` para las cifras.
2. Poner el cálculo en un archivo `.js` sin React y añadirlo a `scripts/test-investor.mjs`.
3. Usar `HBars`, `Lines` y `Relief` de `src/vista/Charts.jsx`. Miden su ancho real, así que el texto no se encoge en el teléfono.

## Datos personales

| Clave | Contenido |
| --- | --- |
| `asymmetric.investor.v1` | Posiciones, avisos, reglas, meta y la foto del corte anterior. |
| `asymmetric.journal.v1` | Notas y precio de compra por empresa. |
| `asymmetric.watch.v1`, `asymmetric.lists.v1` | Seguimiento y listas. |

Se limpian al leer: un archivo manipulado o de otra versión no rompe la aplicación. La copia de seguridad de Mi panel los reúne en un archivo. Los avisos se revisan al abrir la página; no llegan al correo ni al teléfono.

## Límites que la interfaz debe respetar

- El tipo de cambio de las posiciones se deduce de los precios y capitalizaciones del corte. No es una cotización.
- Las tormentas son supuestos escritos, no pronósticos.
- «Cómo se habría movido» usa acciones elegidas hoy, por lo que se ve mejor de lo que habría sido.
- Las calculadoras son aritmética sobre los números del usuario. No recomiendan comprar ni vender.
