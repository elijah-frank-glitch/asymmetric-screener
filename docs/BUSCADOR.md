# Buscador de ideas, generador de tesis y vista rápida

Todo se ejecuta en el navegador. No hay modelo de lenguaje, claves ni envío de consultas a terceros.

## Intérprete (`src/search/parse.js`)
Gramática determinista en español: métricas con número, frases cualitativas con umbral visible ("poca deuda" → deuda/patrimonio ≤ 0,5), tamaño, países y regiones, industrias, 99 temas de negocio (`themes.js`), bolsas, exclusiones, meta (2×/3×/5×), plazo y "parecidas a X". Lo que no entiende se busca en un índice BM25 de las descripciones y, si tampoco aparece, se le dice al usuario. `scripts/build-search.mjs` genera el índice en cada despliegue.

## Ideas abstractas (`src/search/concepts.js`)
«Resistente a la IA», «poder de precios» o «aburrido» no son datos. Cada concepto se traduce en varias pruebas visibles y en cuántas hay que cumplir. El usuario ve qué empresa pasa cada una y puede cambiar el mínimo. Es un supuesto transparente, no un hecho: cada concepto declara por qué se eligió y qué no puede ver.

## Años seguidos, rivales y orden
- «Más de 20 % cada año» exige el mínimo en **cada** ejercicio (`rev_min3`, `rev_min5`, `rev_min10`), no el promedio. Quien no tiene los años suficientes queda fuera y se cuenta aparte.
- «Más barata que su industria» compara con la mediana de su industria.
- «Las 10 más baratas de salud» ordena y limita.
- Las empresas a una sola condición se muestran con lo que les faltó.

## Comprobación histórica (`history.js`, `public/search-history.json`)
25.053 observaciones de 3.042 empresas de EE. UU. (abril de 2011 a 2025) con los mismos mínimos de tamaño y liquidez. Se compara con la tasa base del **mismo año de compra**. Límites: solo empresas que aún cotizan (infla ambas cifras), ventanas solapadas, sin costos, y no permite probar temas, países ni industrias.

## Generador (`generate.js`)
Algoritmo evolutivo sobre 32 condiciones de 13 familias. Corte purgado: a cinco años aprende con compras de 2011–2013 (vencidas en 2018) y examina 2018–2021. La aptitud resta el exceso de pérdidas, se contrae hacia cero y penaliza depender de un año. `node scripts/study-generator.mjs` mide el propio generador en los años de examen:

| Plazo y meta | Ventaja al aprender | En examen | Condiciones al azar | Pérdidas en examen (azar) |
|---|---:|---:|---:|---:|
| 1 año, 2× | −0,3 pp | −2,4 pp | −0,1 pp | −4,2 (−1,7) pp |
| 3 años, 2× | +12,6 pp | +4,0 pp | +1,3 pp | −5,0 (−2,9) pp |
| 3 años, 3× | +7,9 pp | +1,5 pp | +0,1 pp | −2,7 (−2,2) pp |
| 5 años, 2× | +15,6 pp | +3,1 pp | +3,3 pp | −7,7 (−1,6) pp |
| 5 años, 3× | +13,0 pp | +3,3 pp | +1,7 pp | −4,1 (−1,0) pp |

Medianas de 12 a 20 tesis distintas por fila, que comparten empresas y años: son descriptivas, sin significancia estadística. Conclusión: ayuda a evitar pérdidas más que a encontrar multiplicadores, y casi toda la ventaja aparente desaparece fuera de muestra. La interfaz muestra esta tabla junto a cada tesis.

## Probabilidades ajustadas (`src/ml/calibrate.js`)
Regresión isotónica sobre los tramos de fiabilidad fuera de muestra de `ml-study.json`. Conserva el orden y corrige el nivel. A cinco años la probabilidad de 2× en EE. UU. queda en ~27 % para casi todas: el modelo no distingue quién duplica. La de pérdida sí varía (21 % a 40 %). El mapa se estima con la misma prueba que lo motiva, por lo que necesita el registro prospectivo para confirmarse.

## Constructor de escenarios (`src/scenario.js`)
Múltiplo = ventas × margen × P/E ÷ acciones. Muestra con qué frecuencia empresas de EE. UU. del mismo tamaño lograron el crecimiento elegido (con sesgo de supervivencia).

## Seguridad
`npm run test:security` cubre inyección, CSP, links compartidos hostiles, consultas patológicas, secretos y permisos de los workflows. `npm run preview:headers` sirve la compilación local con las cabeceras de producción.

## Negaciones y avisos

- «Que no paguen dividendo» se convierte en la condición contraria. Cada frase cualitativa declara la suya en `QUAL` (`src/search/parse.js`).
- Si hay una negación con palabras que no se entienden («que no dependan de China»), la condición no se aplica y se avisa. Nunca se filtra al revés en silencio.
- Los plazos y metas sin historial (10 años, 10×) se avisan, además de usar el más cercano.
- P/E, PEG, P/FCF, P/S, P/B, deuda/patrimonio, EV/EBITDA y payout negativos no cumplen un «menor que» ni puntúan como favorables (`src/ratios.js`).
- `scripts/test-search.mjs` contiene las frases de prueba. Una frase nueva que falle se añade ahí antes de corregirla.
