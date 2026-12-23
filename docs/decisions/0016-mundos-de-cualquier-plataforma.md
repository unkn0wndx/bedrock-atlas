# 0016. Mundos de cualquier plataforma

Fecha: 2026-12-23. Estado: aceptada.

## Contexto

La app nació para una PC y una Xbox, y se notaba: "Agregar mundo de Xbox", tres plataformas (`pc`, `xbox`, `otro`) y, en el teléfono, solo esa opción. Quien juega en PlayStation entendía que la app no era para él, y quien quería ver en el teléfono el mapa de su mundo de la PC no encontraba cómo.

La plataforma no cambia nada del mapa: la misma semilla y la misma versión dan el mismo mundo en todas. Es un dato para reconocerlo en la lista.

Además, un mundo no se podía corregir (un nombre o una versión mal escritos se quedaban así) y la versión del juego se guardaba al agregar y no cambiaba nunca, por lo que el aviso "Hay una generación más nueva" no salía.

## Decisión

**Plataformas.** `pc`, `xbox`, `playstation`, `switch`, `mobile` y `otro`, en `PLATFORMS` del contrato.

- **La lista no vive en la base.** La columna `platform` tenía un `CHECK` con las tres primeras. En SQLite un `CHECK` no se cambia: hay que rehacer la tabla, y rehacer `world` borra en cascada marcas y marcadores. La migración 3 cambia solo la columna y le quita el `CHECK`; el valor lo revisa `core/db/worlds.mjs` contra el contrato. Agregar otra plataforma ya no pide migración.
- **Formato de archivo 2 solo cuando hace falta.** Los `.atlas.json` y los archivos de sincronización se escriben con formato 1 si todas sus plataformas son de las tres de antes, y con 2 si hay alguna nueva (`platformFileFormat`). Así una app 0.5.0 sigue leyendo lo que entiende y, con lo que no, pide actualizar en lugar de decir que el archivo está dañado.

**Agregar.** Un solo diálogo: primero dónde juegas, luego nombre, semilla y versión. La primera vez no hay una elegida, para no suponer; después se recuerda la última en ese equipo (`localStorage`, no es un dato del mundo). En la PC, elegir "PC" explica que los de ese equipo salen solos en la lista, sin impedir escribir uno de otra PC. Agregar de la lista y agregar a mano terminan igual: la app se queda en Mis mundos y ofrece "Abrir mapa".

**Corregir.** Se editan nombre, plataforma y versión del juego. En un mundo de esa PC la versión se lee del juego, así que ahí solo se edita el nombre. **La semilla no se edita:** las marcas se identifican por la posición que sale de ella (regla 5) y con otra semilla quedarían todas huérfanas. Si está mal, se agrega otro mundo con los datos ya llenos y se borra el anterior.

**Borrar.** Pide confirmación con lo que se pierde y avisa si la sincronización lo va a borrar en los demás dispositivos. El texto cambia según la plataforma: en el teléfono la copia de antes es interna y no hay cómo restaurarla, así que no se promete. Lo mismo en el cambio de generación.

**Versión del juego.** Detectar los mundos de la PC anota la versión en los ya agregados, si cambió. `genVersion` no se toca (regla 4): solo aparece el aviso. Antes de cambiar la generación, la app dice cuántas marcas quedarían sin estructura, con la misma revisión que usa el mapa para las huérfanas (`checkMarks`).

**"26.60" y "1.26.60".** Desde 2026 el juego se numera 26.x, pero no está confirmado si `level.dat` guarda `[26, 60, …]` o `[1, 26, 60, …]`. Leída como 1.26.60, la versión caía en la generación 1.21.60, que es otro mapa. `core/worlds/game-version.mjs` trata 1.N como N desde la 26, y lo usan el lector de `level.dat`, el motor (`versionForGame`), la base al leer y la interfaz: uno ya guardado como 1.26.60 se corrige sin migración. No hay ambigüedad: el juego no tuvo una 1.26 distinta de la 26.

## Consecuencias

- Un dispositivo con la versión 0.5.0 no lee el archivo de otro que tenga un mundo de PlayStation, Switch o teléfono hasta que se actualice. Lo suyo no se pierde.
- `engine/index.mjs` importa un archivo de `core/` (texto puro, sin dependencias), para no tener la regla de las versiones dos veces.
- Un mundo agregado con la generación equivocada antes de este cambio la conserva: aparece el aviso de generación más nueva y el usuario decide.
- La sincronización reconoce mundos por semilla, plataforma y nombre. Como la plataforma ahora se puede editar, `core/sync` no debe exigir que sea la misma cuando el id ya coincide.
