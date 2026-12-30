# Qué pico usar

Eliges el pico que tienes y ves qué saca, qué rompe sin que suelte nada, cuánto aguanta y cuál sigue. O tocas un bloque en la tabla y te dice con qué picos sale. La tabla cruza cada bloque con cada pico, con los segundos que tarda.

- Datos y cuentas: [`core/guides/pickaxes/`](../../core/guides/pickaxes/) (puro, con pruebas).
- Pantalla: [`ui/src/screens/guides/pickaxes/`](../../ui/src/screens/guides/pickaxes/). Los dibujos de los bloques están en `ui/src/screens/guides/blocks.mjs` y los de los picos, en `pickaxe-art.mjs`, al lado. Los comparte con [A qué altura minar](mining.md).

Revisado el 2026-12-30, con Bedrock 26.70.

| Archivo | Qué lleva |
|---|---|
| `data.mjs` | Los picos (nivel, velocidad y cuánto aguantan), los bloques (nivel que piden y dureza) y los que ningún pico se lleva |
| `plan.mjs` | Qué saca cada pico, en cuánto tiempo, lo que hay en cada versión y lo que se recuerda |

`params` entiende `{ pick }` (`wood`, `stone`, `copper`, `gold`, `iron`, `diamond` o `netherite`) y `{ block }` (el id de un bloque de `BLOCKS`), que elige el pico más sencillo que lo saca.

## Las cuentas

**Qué sale.** Hay cuatro niveles: madera, piedra, hierro y diamante. Un pico saca lo de su nivel y lo de los de abajo. El de oro es del nivel de la madera; el de cobre, del de la piedra; el de Netherita, del de diamante. Con un nivel menor el bloque se rompe, pero no suelta nada.

**Cuánto tarda.** Dureza × 1.5 ÷ velocidad del pico, y de ahí al siguiente tic (hay 20 por segundo). Es sin encantamientos ni efectos, con los pies en el suelo y fuera del agua. Solo se da para lo que ese pico sí saca. Los minerales en pizarra profunda tienen dureza 4.5 en vez de 3: por eso "un 50 % más".

Una prueba compara la cuenta con la tabla de tiempos de Bedrock de la wiki, y otra revisa que cada mineral pida el mismo pico que en la guía de alturas.

## De dónde salen los datos

- **Qué pico pide cada bloque:** las etiquetas de Bedrock `minecraft:stone_tier_destructible`, `iron_tier_destructible` y `diamond_tier_destructible`, en [Block tag (Bedrock Edition)](https://minecraft.wiki/w/Block_tag_(Bedrock_Edition)) y [Vanilla Block Tags](https://wiki.bedrock.dev/blocks/vanilla-block-tags). Coinciden con [Tiers](https://minecraft.wiki/w/Tiers).
- **Velocidad y cuánto aguantan:** [Tiers](https://minecraft.wiki/w/Tiers). En Bedrock todos aguantan un uso más que en Java.
- **Dureza y tiempos:** [Breaking](https://minecraft.wiki/w/Breaking) y la página de cada bloque, siempre la columna de Bedrock. La obsidiana y la obsidiana llorosa tienen dureza 35; en Java, 50.
- **Pico de cobre:** las [notas oficiales de la 1.21.111](https://www.minecraft.net/en-us/article/the-copper-age---minecraft--bedrock-edition-1-21-111-changelog). En la 1.21.100 ya estaba, con su experimento.
- **Cofre de Ender, generador de monstruos, germinador de amatista y pizarra reforzada:** la página de cada uno en la wiki.
- **Nombres:** los archivos `es_MX`, `en_US`, `pt_BR` y `fr_FR` de [bedrock-samples](https://github.com/Mojang/bedrock-samples).

## Lo que falta confirmar

- **Nada se midió dentro del juego.** Los tiempos salen de la fórmula y de la wiki.
- **Versiones viejas.** Los tiempos son los de hoy; no se buscó si alguno era otro antes. Sí cambia qué picos y bloques existen.
- **Netherrack.** Su dureza (0.4) no se pudo comparar con la tabla de tiempos.
- **Desde cuándo está la pizarra profunda.** Se usa la 1.17, la misma versión del cobre y de los bloques en bruto. En un mundo normal se empieza a encontrar en la 1.18.

No están todos los bloques del juego que se sacan con pico (son más de 400): solo los que se minan o los que la gente pregunta. Los de cobre, por ejemplo, piden todos el de piedra.

## Agregar algo

1. El bloque, en `BLOCKS`, con su nivel y su dureza, y su dibujo en `blocks.mjs` con el mismo id.
2. Un pico nuevo, en `PICKS`, en `PICKAXES` de `pickaxe-art.mjs` (la misma forma con sus colores y detalles) y con sus textos.
3. Si llega en una versión nueva para la guía, agrégala a `PICKAXE_MILESTONES`.
4. Corre `node --test "core/guides/pickaxes/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`.
