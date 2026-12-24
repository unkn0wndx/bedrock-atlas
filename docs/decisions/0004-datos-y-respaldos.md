# 0004 · Base de datos y respaldos: fotos dentro de la base y un respaldo = un archivo

Fecha: 2026-12-22 · Estado: aceptada

## Contexto

La fase 1 necesita guardar mundos, marcas de estructuras, marcadores, fotos del mapa y ajustes, y la fase 3 respaldarlos a OneDrive. La arquitectura proponía guardar las fotos como PNG sueltos junto a la base y empaquetar base + fotos en un `.zip` por respaldo. Con `node:sqlite` (ADR 0003) ya tenemos la API de respaldo en línea de SQLite, que copia una base abierta de forma consistente, pero solo copia la base: los PNG sueltos habría que copiarlos aparte y mantenerlos en sincronía con ella.

## Decisión

- **Las fotos del mapa van dentro de `atlas.db`** como BLOB (tabla `snapshot`, columna `png`). Pesan poco (cientos de KB) y son pocas, una por cambio de generación o cuando el usuario quiere.
- **Un respaldo es un solo archivo `.db`**: copia de `atlas.db` con `backup()` de `node:sqlite`, pasada a modo de diario DELETE para que no deje `-wal` ni `-shm`, revisada con `PRAGMA quick_check`, escrita como `.tmp` y renombrada al terminar. No hay `.zip`.
- **El nombre del archivo es el id y lo describe**: `atlas-2026-12-22T21-05-00-auto.db` (hora local, tipo). Así la carpeta se entiende sin abrir la app y no hace falta un índice aparte que se pueda desincronizar. El resumen (mundos, marcadores, marcas, fotos) se lee del propio archivo en solo lectura.
- **Tipos y rotación**: `auto` rota (se guardan los últimos `backupKeep`, 30 por defecto); `manual`, `pre-restore`, `pre-migration` y `pre-gen-change` nunca se borran solos.
- **Ajustes solo con lo que cambió**: la tabla `setting` guarda en JSON lo que el usuario tocó y el resto sale de los valores por defecto al leer. Cambiar un valor por defecto en una versión nueva le llega a quien nunca lo tocó.
- **Lo que es de la PC no viaja con un respaldo**: al restaurar se conservan la carpeta de respaldos y el estado del último respaldo de esta PC. Así restaurar en una PC nueva desde la misma carpeta de OneDrive no deja la app apuntando a una ruta de la PC vieja.
- **Detección de cambios con un contador**: triggers suben `meta.change_seq` con cada cambio del usuario (abrir un mundo no cuenta). El respaldo "cada vez que cambie algo" compara ese número con el del último respaldo; no depende del reloj.
- **Búsqueda con FTS5 de contenido externo** sobre `marker` y `structure_mark`, con `seq INTEGER PRIMARY KEY` en ambas para que el rowid no cambie con un `VACUUM`, y tokenizer `unicode61 remove_diacritics 2` para que "herreria" encuentre "herrería".
- **Una cola en los servicios**: todas las llamadas corren una a la vez. Restaurar cierra y reemplaza la base; con la cola ninguna llamada la ve a medias ni escribe en la base que se va a reemplazar.

## Alternativas descartadas

- **PNG sueltos + `.zip`**: dos fuentes de verdad (base y carpeta) que se pueden desincronizar, y armar el zip pide una dependencia o escribir el formato a mano. Un `.db` también se puede abrir y revisar con cualquier herramienta de SQLite.
- **`VACUUM INTO`** para copiar: también da un archivo consistente (y compacto), pero `backup()` es la API pensada para esto, copia por pasos sin bloquear la base y ya está probada en Electron 45.
- **Guardar el estado de respaldos en un JSON aparte**: un archivo más que escribir con cuidado. Queda en `meta` y se conserva al restaurar.

## Consecuencias

- Una base con muchas fotos crece y cada respaldo las copia todas. Si llega a pesar demasiado, se puede mover `snapshot` a su propia base con su propio respaldo.
- Restaurar trae también los ajustes del respaldo (tema, opciones del mapa), menos la carpeta de respaldos.
- Si la carpeta de respaldos no está disponible al migrar el esquema, el respaldo `pre-migration` queda en la carpeta de datos de la app y no aparece en la lista de la pantalla de respaldos.
- Exportar un mundo (`.atlas.json`) queda pendiente para la fase 3.

**Nota (2026-12-24):** la app ya no vuelve a crear la carpeta de respaldos si falta una que ya se usó; lo dice ([ADR 0023](0023-datos-que-no-se-pierden-en-silencio.md)).
