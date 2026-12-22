# 0006. Exportar e importar un mundo como archivo `.atlas.json`

Fecha: 2026-12-22. Estado: aceptada.

## Contexto

Un respaldo (`.db`) guarda toda la base y restaurarlo la reemplaza completa. Eso sirve para recuperarse de un problema, pero no para:

- pasar un solo mundo a otra PC o a un amigo sin llevarse los demás;
- juntar lo que se anotó en dos lugares (por ejemplo la PC de la casa y la laptop) sin perder nada de ninguno;
- más adelante, sincronizar con el teléfono (fase 5) sin cuentas ni servidor.

Lo que se mueve es justo lo que no se puede recalcular: el mundo (seed y versión fijada), lo que el usuario revisó de cada estructura, sus marcadores y las fotos del mapa.

## Decisión

- **Un archivo JSON por mundo**, `<nombre> - AAAA-MM-DD.atlas.json`, con `format: 1`. JSON porque se puede leer y revisar a mano, cualquier plataforma lo lee sin librerías y las fotos (PNG pequeños) caben en base64. El formato y su validación son código puro en `core/worlds/atlas-file.mjs`, el mismo que usará el teléfono.
- **Revisar todo antes de cambiar algo.** Un archivo dañado, de otra app o de una versión más nueva se rechaza con un mensaje claro y la base no se toca. Las generaciones que trae deben existir en el motor de esta versión de la app.
- **Respaldo `pre-import` siempre**, antes de la transacción, y nunca se borra solo. El usuario puede volver atrás desde Respaldos.
- **Una sola transacción.** O entra todo el archivo o nada.
- **Dos modos.** "Agregar como mundo nuevo" o "Unir con" un mundo que tenga la misma seed. Unir mundos con distinta seed se rechaza: sus estructuras no son las mismas.
- **Reglas de unión** (detalle en [architecture.md](../architecture.md#archivo-de-un-mundo-atlasjson)):
  - Las marcas se reconocen por (dimensión, tipo, X y Z predichas), como en la regla 5. Los marcadores, por su id. Las fotos, por (dimensión, generación, rectángulo, fecha).
  - Si algo está en los dos lados gana el `updatedAt` más nuevo; con empate se queda lo de la base.
  - Lo que falta se agrega. **Nada se borra**: unir nunca puede hacer perder una corrección del usuario.
  - El mundo destino no cambia de nombre ni de `genVersion` (regla 4); cada marca guarda la generación con la que se anotó.
  - Importar el mismo archivo otra vez no agrega ni cambia nada.
- **Ids de marcadores estables.** El encargo inicial decía "ids nuevos" al importar como mundo nuevo. Se cambió: el marcador conserva su id si en esta base está libre. Así, exportar de la PC, importar como nuevo en la laptop y luego unir de vuelta reconoce los mismos marcadores en vez de duplicarlos. Si el id ya es de otro mundo de la base (por ejemplo al importar como nuevo un mundo que ya está), se usa uno derivado del id original y del mundo destino: siempre el mismo, para que repetir la importación tampoco duplique.
- **Nunca se escribe en la carpeta del juego.** Exportar se niega a guardar dentro de las carpetas de mundos de Bedrock (`%APPDATA%\Minecraft Bedrock\Users` y la de la versión UWP).

## Consecuencias

- Los borrados no viajan: si en un dispositivo se borra un marcador y en el otro sigue, al unir vuelve a aparecer. Para la fase 5 hará falta guardar borrados (una tabla de "lápidas" con id y fecha) y agregarlos al archivo; eso sube a `format: 2` solo si la versión vieja no puede ignorarlos sin perder datos.
- "Gana el más reciente" depende del reloj de cada dispositivo. Un reloj muy atrasado puede hacer que un cambio pierda. Es aceptable para un solo usuario con sus dispositivos.
- Una marca se compara completa: si en un lado se cambió la nota y en el otro el estado, se queda la versión más reciente entera, no una mezcla.
- Un mundo con muchas fotos genera archivos grandes (base64 crece ~33 %). El límite de lectura es 256 MB.
- Cualquier campo nuevo de marcas o marcadores tiene que agregarse en `buildWorldFile`, `parseWorldFile` y `core/db/transfer.mjs`, o no viajará en el archivo.

## Alternativas descartadas

- **Exportar el `.db` de un mundo** (una base SQLite con un solo mundo): binario, no se revisa a mano y unir dos bases es igual de complejo; el teléfono necesitaría SQLite solo para leerlo.
- **ZIP con JSON y PNG aparte:** archivo más chico, pero hace falta una librería de ZIP en cada plataforma. Se puede agregar después como otro formato si los archivos crecen mucho.
- **Reemplazar en vez de unir:** más simple, pero borra lo que el usuario anotó en el destino. Va contra la regla 5.
- **Unir campo por campo** (nota de un lado, estado del otro): necesita fecha por campo en la base. Por ahora no vale la pena.
