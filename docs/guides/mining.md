# A qué altura minar

Eliges un mineral y la guía dice la mejor altura (Y), entre qué alturas sale, con qué picos, qué biomas ayudan y cómo minar ahí. La columna muestra cuánto hay a cada altura; al mover la línea dice qué otros minerales van bien en ese punto.

Con **Todos** se ven los minerales de cada dimensión lado a lado, sobre un corte del mundo, con la misma línea y una tabla con la mejor altura de cada uno y todos los picos que lo sacan.

En los datos cada mineral lleva solo el pico más sencillo que sirve; los demás salen de la cuenta de [Qué pico usar](pickaxes.md), según la versión. Así, un pico nuevo aparece aquí sin tocar nada.

## Dónde está cada cosa

| Archivo | Qué tiene |
|---|---|
| `core/guides/mining/ores.mjs` | Las reglas de generación de cada mineral por versión, el pico y los biomas. Son los datos |
| `core/guides/mining/distribution.mjs` | Las cuentas: cuánto hay a cada altura, la mejor, los tramos y lo que sale en un punto |
| `core/guides/mining/advice.mjs` | Los textos por versión: por qué, con qué picos, qué suelta, Fortuna, biomas y pasos |
| `ui/src/screens/guides/mining/` | La pantalla, la columna, la vista de todos (`AllOres.jsx`) y los textos que dependen de las cuentas |
| `ui/src/screens/guides/blocks.mjs` | El dibujo de cada mineral: su bloque visto de frente. Los comparte con [Qué pico usar](pickaxes.md) |

`params`: `{ ore }` con `coal`, `copper`, `iron`, `gold`, `redstone`, `lapis`, `diamond`, `emerald`, `quartz` o `ancient_debris`, o `all` para verlos todos.

## Cómo se calcula

El juego intenta poner cada mineral varias veces por chunk, en una o varias tandas. Cada tanda tiene un mínimo, un máximo, un tamaño y una forma: pareja, o con más en un centro y menos hacia las orillas.

`amountAt` suma, para una altura, los intentos × los bloques que deja cada mancha × la probabilidad de caer ahí. La mejor altura es la más alta de esa función: no hay un número escrito aparte, y las pruebas revisan que lo que dicen los textos coincida.

Decisiones que no salen de la cuenta sola:

- Se anuncia la mejor altura que siempre tiene terreno (bajo el nivel del mar). Si hay otra mejor en las montañas, sale abajo como opción (hierro a Y 232).
- Un tramo parejo de más de 24 alturas se anuncia completo ("Y 10 a 117"). Uno corto, por su mitad y arriba de la lava si se puede (Y 11 antes de la 1.18).
- Si la mejor altura está dentro de la lava que llena las cuevas, se ofrece también la primera de arriba (Y -54).
- Los niveles se comparan contra la altura anunciada: "Excelente" desde 90 %, "Va bien" desde 60 %, "Hay algo" desde 25 % y "Casi nada" si hay menos.

La cuenta no toma en cuenta cuevas, agua ni dónde termina el terreno. Tampoco lo que el juego quita cuando una mancha toca el aire; eso va en los consejos.

### Todos juntos

`allColumns` da el ancho de cada silueta, de dos formas:

- **Dónde hay más:** cada mineral contra su propia mejor altura. Sirve para decidir a cuál ir; no compara un mineral con otro.
- **Cuánto hay:** todos los de esa dimensión con la misma medida. El diamante se ve como una raya junto al carbón, y así es: hay unas diez veces menos en su mejor altura.

Lo que solo vale en un bioma va rayado: la esmeralda, en las montañas, y el oro de las tierras baldías. El carbón de las montañas y el cobre de las cuevas de espeleotemas no se dibujan aparte: ahí hay más, pero a las mismas alturas.

Un mineral lleva dos números si hay más en otra altura que en la anunciada (hierro a Y 232, carbón a Y 136): la principal es la que siempre tiene terreno. En el teléfono la línea se mueve tocando y no arrastrando, para poder deslizar la página.

## De dónde salen los datos

Revisado el 2026-12-23 en minecraft.wiki, siempre con las columnas de Bedrock.

- Tandas desde la 1.18: [Ore (feature)](https://minecraft.wiki/w/Ore_(feature)) y la página de cada mineral.
- Antes de la 1.18: [Ore/Pre-1.17 distribution](https://minecraft.wiki/w/Ore/Pre-1.17_distribution) y [Bedrock Edition 1.17.0](https://minecraft.wiki/w/Bedrock_Edition_1.17.0) para el cobre.
- Nether: [Nether Quartz Ore](https://minecraft.wiki/w/Nether_Quartz_Ore), [Nether Gold Ore](https://minecraft.wiki/w/Nether_Gold_Ore) y [Ancient Debris](https://minecraft.wiki/w/Ancient_Debris).
- Lava, roca madre y montañas: [Lava](https://minecraft.wiki/w/Lava), [Bedrock](https://minecraft.wiki/w/Bedrock) y [Mountains](https://minecraft.wiki/w/Mountains).
- Vetas enormes: [Ore vein](https://minecraft.wiki/w/Ore_vein).
- Picos y lo que suelta cada bloque: [Tiers](https://minecraft.wiki/w/Tiers) y [Fortune](https://minecraft.wiki/w/Fortune).
- Consejos: [Tutorial:Mining](https://minecraft.wiki/w/Tutorial:Mining), [Water](https://minecraft.wiki/w/Water) y [Piglin](https://minecraft.wiki/w/Piglin).
- Mundos que pasaron a la 1.18: [Bedrock Edition 1.18.0](https://minecraft.wiki/w/Bedrock_Edition_1.18.0).
- Nombres en español: el archivo `es_MX.lang` de [bedrock-samples](https://github.com/Mojang/bedrock-samples).

`AVERAGE_BLOCKS` (cuántos bloques deja una mancha según su tamaño) es una cuenta propia: se repitió muchas veces la forma que describe la wiki, en roca maciza. Los máximos coinciden con los de la wiki, salvo los tamaños 17 y 20, que dan un bloque menos. Solo sirve para pesar una tanda contra otra.

## Lo que falta confirmar

- **Intentos antes de la 1.18.** La wiki no los separa por edición. Las alturas sí son las de Bedrock. Como casi todos salían parejos, la mejor altura no cambia.
- **Carbón extra en las montañas.** Una página dice que llega a Y 156 y otras dos a Y 256. Se usa 256; el texto solo dice "desde Y 128".
- **Centro de las esmeraldas.** Las notas de la beta de la 1.18 decían Y 256; la página actual dice Y 232, que es lo que se usa.
- **Diamantes en la 1.18.0.** Tuvo un error de tamaño que se corrigió en la 1.18.1. No se distingue.
- **Mundos viejos.** Lo ya explorado conserva sus minerales y el juego rellena por debajo de Y 0. No está confirmado si en ese relleno salen minerales, así que la guía solo dice que las alturas nuevas son para zonas nuevas. Los mundos limitados de tipo viejo no recibieron los cambios de la 1.18.
- **Cuevas de hielo (26.70).** No hay datos de minerales para Bedrock.
- **Separación de los túneles.** Los 6 bloques entre ramas salen de un cálculo de 2012 que cita la wiki.

La amatista no está: sale en geodas, y la app no las muestra porque su posición calculada es poco confiable.

## Agregar algo en otra versión

1. En `ores.mjs`, cierra la tanda que cambia con `until` (la última versión con la regla vieja) y agrega la nueva con `since`. Nunca edites la vieja: los mundos de antes la siguen usando.
2. Si la versión es nueva para la guía, agrégala a `MINING_MILESTONES`.
3. Corre `node --test "core/guides/mining/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`. Si la mejor altura se movió, fallarán los textos que la nombran: corrígelos en `advice.mjs`.
4. Un mineral nuevo necesita además sus textos en `advice.mjs`, su dibujo en `blocks.mjs` y en `ORE_ICONS`, y su color (`data-ore`) en `mining.css`.
