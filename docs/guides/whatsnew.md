# Lo nuevo de tu versión

Para un mundo que se actualizó: qué biomas y estructuras llegaron entre la versión con la que se hizo y la de ahora. Cada uno abre "Lo más cercano" en el mapa.

## Dónde está cada cosa

| Archivo | Qué tiene |
|---|---|
| `core/guides/whatsnew/updates.mjs` | La lista (`NEW_THINGS`), los tramos de versiones (`ERAS`) y las cuentas: qué es nuevo, qué puede buscar el mapa y cuándo avisa Inicio |
| `ui/src/screens/guides/whatsnew/` | La pantalla y su ícono |

No entiende `params`. Lo que se elige se recuerda por mundo en este equipo (`core/guides/memory.mjs`).

## Qué decide

- **Con qué versión se hizo el mundo.** La app no lo sabe. Si la generación del mapa es de un tramo anterior al de la versión del juego, empieza con esa: el mundo ya existía entonces. Si no, lo pregunta.
- **La versión de ahora** es la anotada en el mundo, y arriba se puede ver otra, como en las demás guías.
- **Zonas sin explorar.** Lo nuevo solo sale en terreno que el juego no había generado. La app no lee la partida, así que no sabe cuál es: lo dice y manda a "Siguiente".
- **El mapa puede no dibujarlo.** El mapa se calcula con la generación fijada del mundo. Si es anterior a algo de la lista, ese renglón no tiene botón y se ofrece "Revisar el cambio", en Mis mundos. La guía nunca cambia la generación.
- **Inicio** avisa "Tu mundo se actualizó" hasta que se abre la guía con esa versión del juego.

`since` es la versión de Bedrock donde sale sin experimentos; `experiment`, la primera donde salía con uno; `gen`, la primera generación del motor que lo dibuja. No se usa `since` de `ui/src/map/biomes.mjs`: ahí están también los biomas que solo cambiaron de nombre en la 1.18.

## De dónde salen los datos

Revisado el 2026-12-24 en minecraft.wiki, siempre lo de Bedrock.

| Qué | Con experimento | Normal | Fuente |
|---|---|---|---|
| Biomas nuevos del Nether, bastión y portal en ruinas | | 1.16 | [Bedrock Edition 1.16.0](https://minecraft.wiki/w/Bedrock_Edition_1.16.0) |
| Prado, arboleda nevada, laderas y picos | | 1.18 | [Bedrock Edition 1.18.0](https://minecraft.wiki/w/Bedrock_Edition_1.18.0) |
| Cuevas frondosas y de espeleotemas | 1.16.220 a 1.17.40 | 1.18 | [Lush Caves](https://minecraft.wiki/w/Lush_Caves), [Dripstone Caves](https://minecraft.wiki/w/Dripstone_Caves) |
| Manglar | | 1.19 | [Bedrock Edition 1.19.0](https://minecraft.wiki/w/Bedrock_Edition_1.19.0) |
| Oscuridad profunda y ciudad antigua | 1.18.30 | 1.19 | [Deep Dark](https://minecraft.wiki/w/Deep_Dark), [Ancient City](https://minecraft.wiki/w/Ancient_City) |
| Arboleda de cerezos y ruinas de un camino | 1.19.80 | 1.20 | [Cherry Grove](https://minecraft.wiki/w/Cherry_Grove), [Trail Ruins](https://minecraft.wiki/w/Trail_Ruins) |
| Cámaras de desafío | sin confirmar | 1.21 | [Bedrock Edition 1.21.0](https://minecraft.wiki/w/Bedrock_Edition_1.21.0) |
| Jardín pálido | | 1.21.50 | [Bedrock Edition 1.21.50](https://minecraft.wiki/w/Bedrock_Edition_1.21.50) |
| Cuevas de azufre | 26.20 | 26.30 | [Sulfur Caves](https://minecraft.wiki/w/Sulfur_Caves), [Bedrock Edition 26.30](https://minecraft.wiki/w/Bedrock_Edition_26.30) |
| Bosque moteado y campamento abandonado | 26.40 | 26.50 | [Dappled Forest](https://minecraft.wiki/w/Dappled_Forest), [Bedrock Edition 26.40](https://minecraft.wiki/w/Bedrock_Edition_26.40), [26.50](https://minecraft.wiki/w/Bedrock_Edition_26.50) |
| Cuevas de hielo | 26.60 | 26.70 (8 de diciembre de 2026) | [Ice Caves](https://minecraft.wiki/w/Ice_Caves) |

Lo que cambia en terreno ya explorado al pasar a la 1.18 (solo por debajo de Y 0) sale de [Bedrock Edition 1.18.0](https://minecraft.wiki/w/Bedrock_Edition_1.18.0).

## Lo que falta confirmar

- **El motor se adelanta.** Dibuja las cuevas de azufre desde su 26.20, el bosque moteado y los campamentos desde su 26.40 y las cuevas de hielo desde su 26.60, cuando en el juego todavía pedían un experimento. Por eso la generación 26.60 sirve también para un mundo de la 26.70 (comparada con Chunkbase el 2026-12-24, `engine/UPSTREAM.md`).
- **Cuevas frondosas y de espeleotemas en la 1.17.** Salían con un experimento, pero el motor no las calcula hasta la 1.18: la lista no las menciona ahí.
- **Relleno de la 1.18.** No está confirmado si debajo de lo ya explorado salen los biomas de cueva nuevos.
- **Las geodas (1.17)** no están en la lista: la app no las muestra porque su posición calculada es poco confiable.
- **Antes de la 1.16** no hay lista; la pantalla lo dice.

## Agregar algo en otra versión

1. Agrégalo al final de `NEW_THINGS`, con `experiment` si ya estaba así en una versión anterior, y su fuente en la tabla de arriba.
2. Agrega su tramo a `ERAS` y ajusta el nombre del anterior ("26.50 o 26.60").
3. Corre `node --test "core/guides/whatsnew/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`: comparan la lista con el motor y con el mapa.
