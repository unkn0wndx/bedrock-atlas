# Origen del motor

| | |
|---|---|
| Repositorio | <https://github.com/FragrantResult186/cubiomes-bedrock> (fork para Bedrock de [Cubitect/cubiomes](https://github.com/Cubitect/cubiomes)) |
| Commit | `b790b76f54fdd3afd1cb99674eb3fea1923a1bd7` |
| Fecha del commit | 2026-11-23 |
| Copiado el | 2026-12-22 |
| Licencia | MIT (ver `vendor/cubiomes-bedrock/LICENSE`) |
| Versión más nueva soportada | 26.60 (`MC_NEWEST`) |

## Última revisión de upstream

2026-12-22: `master` sigue en `b790b76` y `MC_NEWEST` sigue en 26.60 (Bedrock 26.70 aún no está por su nombre; ver abajo). Hay dos pull requests abiertos de otra persona, sin fusionar: #2 (posiciones de mansiones) y #3 (templos del desierto y de la selva, y monumentos). No se aplican: solo se copia lo que está en `master`.

## Bedrock 26.70 con la generación 26.60

Comparado el 2026-12-24 con Chunkbase ("Bedrock 26.70 - 26.71", Overworld), sin cambiar el motor:

| Qué | Semilla | Coinciden |
|---|---|---|
| Cuevas de hielo, de X -1800 a 1780 y Z -1410 a 1400 | 4242 | 99.1 % de lo que pinta Chunkbase (10 980 de 11 077 puntos) |
| Cuevas de hielo, la misma zona | -899768065723880815 | 99.1 % (2 974 de 3 002) |
| Las demás cuevas (espeleotemas, frondosas y de azufre), la misma zona | las dos | más de 98 % en cada una |
| Aldeas, las 99 más cercanas | las dos | 198 de 198, en el mismo bloque |
| Iglús, los 99 más cercanos | las dos | 198 de 198 |
| Cámaras de desafío, 99 | -899768065723880815 | 99 de 99 |
| Ciudades antiguas, 99 | -899768065723880815 | 96 de 99 |
| Campamentos abandonados, 99 | 4242 | 95 de 99 |

En la parte ya cubierta por esas listas, el motor marca además 29 que Chunkbase no da (12 ciudades antiguas, 7 aldeas, 4 cámaras, 4 campamentos y 2 iglús). No se averiguó por qué difieren. Los biomas de la superficie no se compararon punto por punto, y el Nether y el End no se compararon.

## Mazmorras

`getStructurePos()` da siempre cero para `Dungeon`: las calcula `getDungeons()` (`cave.h`), que el puente expone como `eng_dungeons`. Comparadas el 2026-12-29 con un mundo guardado de la 1.20 y con Chunkbase; los números están en el [ADR 0043](../docs/decisions/0043-mazmorras-en-el-mapa.md). Al actualizar el motor, revisa si ya calcula los túneles tallados: entonces deberían faltar menos.

## Por qué está copiado y no como submódulo

Lo mantiene una sola persona. Si el repositorio desaparece o cambia de forma incompatible, la app tiene que seguir compilando. Copiarlo también fija exactamente qué código se usa.

## Parches locales

Ninguno en el código. En `build.mjs` se agrega `-include limits.h` porque `biomenoise.c` usa `INT_MIN` sin incluir `limits.h` (con gcc llega por otro encabezado; con Emscripten no).

Se excluye `tests.c` (tiene su propio `main`).
