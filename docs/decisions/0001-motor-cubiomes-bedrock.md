# 0001 · Motor de generación: cubiomes-bedrock en WebAssembly

Fecha: 2026-12-22 · Estado: aceptada

## Contexto

La app necesita calcular biomas y estructuras de mundos de Bedrock a partir de la seed. Bedrock genera distinto que Java, así que las librerías de Java (cubiomes original y su fork activo de xpple) no sirven.

Opciones revisadas:

- **cubiomes-bedrock** (FragrantResult186): fork de cubiomes adaptado a Bedrock, MIT, en C, activo (último commit 2026-11-23), soporta hasta 26.60. Biomas y la mayoría de estructuras.
- **mcbe-finder** (MIT, Node): busca estructuras, pero no da mapa de biomas.
- Escribir un motor propio: semanas de ingeniería inversa. Descartado.

## Decisión

Usar cubiomes-bedrock, copiado en `engine/vendor/` (no submódulo) y compilado a WebAssembly con Emscripten. Una capa propia en C (`bridge.c`) y una API en JS (`index.mjs`) aíslan al resto de la app del motor.

## Verificación

Con la seed `-899768065723880815` y Bedrock 1.21.120 - 1.21.132, el mapa de biomas, aldeas, monumentos, trial chambers, spawn, fortalezas y bastiones coincidió con Chunkbase al compararlos a la misma escala. Quedó como fixture en `engine/test/fixtures/`.

## Consecuencias

- WebAssembly corre igual en Electron, navegador y teléfono: no hay que compilar para cada sistema.
- Dependemos de una sola persona para versiones nuevas de Bedrock. Mitigación: el código está copiado, y el procedimiento para actualizar está en `docs/engine-update.md`.
- Las predicciones pueden fallar en algunos casos; la verificación manual de estructuras es parte central de la app.
