# ¿Dónde consigo…?

En qué cofres, bóvedas y criaturas de Bedrock sale un objeto, con qué probabilidad, y la lista de las 18 plantillas de armadura para palomear. Todo depende de la versión del mundo.

- Datos y cuentas: [`core/guides/loot/`](../../core/guides/loot/) (puro, con pruebas).
- Pantalla: [`ui/src/screens/guides/loot/`](../../ui/src/screens/guides/loot/).

Revisado el 2026-12-24, con Bedrock 26.70.

## Cómo está hecho

| Archivo | Qué lleva |
|---|---|
| `items.mjs` | Los objetos de la guía: nombre, con qué nombres salen en las tablas y otras formas de tenerlos. |
| `sources.mjs` | Cada tabla de botín del juego: en qué lugar está, qué cofre es y dónde se busca en el mapa. |
| `tables.mjs` | Tiradas y pesos por versión. Lo escribe `scripts/loot-tables.mjs`: no se cambia a mano. |
| `chance.mjs` | La cuenta: de tiradas y pesos a una probabilidad. |
| `plan.mjs` | De dónde sale un objeto en una versión, y cómo se dice. |
| `memory.mjs` | Lo que se recuerda en cada mundo y con qué se abre la guía. |

Desde otra guía, `params` entiende `{ item }` (el id de un objeto de `LOOT_ITEMS`) y `{ view }` (`find` o `trims`).

## La cuenta

Una tabla tiene varios grupos (`pools`). Cada uno se tira cierto número de veces (`rolls`) y en cada tirada sale una sola de sus entradas, según su peso. La guía da la probabilidad de que salga **al menos uno**:

- En una tirada, no sale con probabilidad `1 − peso / peso de todo`.
- Con de 2 a 4 tiradas, se promedia no salir en 2, en 3 y en 4: todas las cantidades son igual de probables.
- Si el grupo mismo se sortea (`random_chance`), se cuenta: el 25 % de las bóvedas normales abre el suyo.
- Los grupos de una tabla se sortean por separado: se multiplica no salir en ninguno.

Ejemplo: la manzana encantada del templo del desierto pesa 2 de 247, con 2 a 4 tiradas. Son 1 − ((245/247)² + (245/247)³ + (245/247)⁴) / 3 = 2.4 % por cofre.

Es por cofre, no por estructura, y la pantalla dice que no es una promesa.

## De dónde sale cada dato

**Probabilidades (archivos oficiales).** [bedrock-samples, `loot_tables`](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/loot_tables), en 35 versiones, de la 1.19.30 a la 26.70. El script falla si aparece una condición que no conoce, en lugar de inventar un número.

**Qué cofre es cada tabla.** El nombre del archivo casi siempre lo dice. Lo demás, de la wiki: [Stronghold](https://minecraft.wiki/w/Stronghold) (altar, almacén y biblioteca), [Shipwreck](https://minecraft.wiki/w/Shipwreck), [Bastion Remnant](https://minecraft.wiki/w/Bastion_Remnant), [Trial Chambers](https://minecraft.wiki/w/Trial_Chambers), [Trail Ruins](https://minecraft.wiki/w/Trail_Ruins) y [Abandoned Camp](https://minecraft.wiki/w/Abandoned_Camp).

**Lo que no tiene tabla de cofre:**

| Dato | De dónde |
|---|---|
| Tridente: lo llevan 6.25 % de los ahogados y lo sueltan el 25 % de las veces | [Drowned](https://minecraft.wiki/w/Drowned) y [Trident](https://minecraft.wiki/w/Trident), sección de Bedrock |
| Elytra: en un marco del barco del End | [Elytra](https://minecraft.wiki/w/Elytra) |
| Calavera con Botín III: 8.5 % | `entities/wither_skeleton.json`: 2.5 % y 2 % más por nivel |
| Cuarto de esponjas | [Ocean Monument](https://minecraft.wiki/w/Ocean_Monument) |
| Cuernos de una cabra | [Goat Horn](https://minecraft.wiki/w/Goat_Horn) |
| Fabricar la silla (1.21.90), la etiqueta (26.10) y el saco (1.21.40) | `behavior_pack/recipes`: la primera versión publicada que trae la receta |

**Nombres.** Los del juego en cada idioma, de [`resource_pack/texts`](https://github.com/Mojang/bedrock-samples/tree/main/resource_pack/texts).

## Qué cambió por versión

| Versión | Cambio |
|---|---|
| 1.20 | Llegan 16 plantillas de armadura, la mejora de inframundita y la arqueología. |
| 1.21 | Cámaras de desafío: bóvedas, núcleo pesado, plantillas de flujo y rayo. |
| 1.21.90 | La silla sale de ciudades antiguas, fortalezas, templos y mazmorras. Llega el disco Tears. |
| 1.21.130 | Armaduras de nautilo. La etiqueta deja de salir en el tesoro enterrado. |
| 26.10 | La etiqueta deja de salir en ciudades antiguas y mansiones. |
| 26.30 | Disco Bounce, solo en minas dentro de cuevas de azufre. |
| 26.50 | Campamentos abandonados. |
| 26.70 | Disco Flurry, en el iglú. |

## Lo que la app no puede buscar

- **Lo que tiene que haber adentro (`want`):** si el objeto solo sale en una parte de la estructura (el barco, el sótano del iglú, el herrero de armas, un tipo de bastión), el botón busca una que la tenga. Si ahí también sale en otra parte, busca cualquiera.
- **Todas las mazmorras:** el mapa marca las posibles, puede que alguna no exista y le faltan muchas ([ADR 0043](../decisions/0043-mazmorras-en-el-mapa.md)). La guía lo dice junto al botón.
- **Ruinas de océanos cálidos** (huevo de rastreador): el mapa no las separa de las demás, así que el botón busca el bioma.
- Creepers, zombis y pesca no son de un lugar.

## Sin confirmar

- Nada se comprobó abriendo cofres en el juego: es lo que dicen los archivos.
- Antes de la 1.19.30 no hay archivos oficiales. Se usan los de esa versión y la pantalla lo avisa.
- El tridente de los ahogados: el 6.25 % y el 25 % son de la wiki.
- Los intentos por estructura (cuántos cofres hay) no se dicen: cambian de una a otra.

## Lo que no está

Minerales (guía de minar), lo que solo venden los aldeanos (su guía), llaves de desafío y objetos comunes de cofre.

## Cuando salga otra versión

1. Baja solo las tablas de la etiqueta nueva a una carpeta con su número, junto a las demás:

   ```bash
   git clone --filter=blob:none --no-checkout https://github.com/Mojang/bedrock-samples muestras
   cd muestras
   git archive v1.26.70.3 behavior_pack/loot_tables | tar -x -C ../tablas/1.26.70.3
   ```

   Para volver a escribir el archivo hacen falta todas las versiones, de la 1.19.30 en adelante: con `git tag` se ven.
2. `node scripts/loot-tables.mjs ../tablas --missing` dice qué tablas traen algún objeto de la guía y no se miran. Si es un cofre de verdad, agrégalo a `sources.mjs`.
3. `node scripts/loot-tables.mjs ../tablas` escribe `tables.mjs`. El `git diff` es lo que cambió.
4. Si algo nuevo vale la pena, va en `items.mjs` con su nombre oficial y su dibujo en `icons.mjs` de la pantalla.
5. Agrega la versión a `LOOT_VERSIONS` en `plan.mjs` y a la tabla de arriba si el cambio se nota.
