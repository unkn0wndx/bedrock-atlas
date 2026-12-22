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

2026-12-22: `master` sigue en `b790b76` y `MC_NEWEST` sigue en 26.60 (Bedrock 26.70 aún no está). Hay dos pull requests abiertos de otra persona, sin fusionar: #2 (posiciones de mansiones) y #3 (templos del desierto y de la selva, y monumentos). No se aplican: solo se copia lo que está en `master`.

## Por qué está copiado y no como submódulo

Lo mantiene una sola persona. Si el repositorio desaparece o cambia de forma incompatible, la app tiene que seguir compilando. Copiarlo también fija exactamente qué código se usa.

## Parches locales

Ninguno en el código. En `build.mjs` se agrega `-include limits.h` porque `biomenoise.c` usa `INT_MIN` sin incluir `limits.h` (con gcc llega por otro encabezado; con Emscripten no).

Se excluye `tests.c` (tiene su propio `main`).
