# Arquitectura

## Capas

```
┌───────────────────────────────────────────────────────────────┐
│ ui/        React. Pantallas y componentes (docs/design/)      │
├───────────────────────────────────────────────────────────────┤
│ core/      Dominio y casos de uso, sin dependencias de        │
│            plataforma: mundos, estados, marcadores, búsqueda, │
│            respaldos (formato), migraciones del esquema       │
├──────────────────────────────┬────────────────────────────────┤
│ engine/    WASM + index.mjs  │ platform/  Adaptadores:        │
│ (mapa de la seed)            │  - desktop: Electron, SQLite,  │
│                              │    carpeta del juego, OneDrive │
│                              │  - web/teléfono (futuro)       │
└──────────────────────────────┴────────────────────────────────┘
```

- **engine** solo calcula: biomas, estructuras, spawn. No guarda nada.
- **core** define las interfaces que cada plataforma implementa (`Storage`, `BackupTarget`, `WorldSource`) y toda la lógica que no depende de dónde corre.
- **platform/desktop** (Electron): el proceso principal abre la base SQLite, lee mundos de la carpeta del juego y escribe respaldos. El renderer (UI) le habla por IPC con una API tipada y limitada (`contextIsolation`, sin `nodeIntegration`).
- El motor corre en un **Web Worker** del renderer para generar los cuadros del mapa sin trabar la interfaz.

Esta separación es la que permite, más adelante, llevar la app al teléfono reutilizando `engine/`, `core/` y `ui/`.

## Modelo de datos (SQLite)

Una sola base, `atlas.db`, en la carpeta de datos de la app (`app.getPath('userData')`). La abre `platform/desktop/database.mjs` con el `node:sqlite` integrado, en modo WAL y con llaves foráneas activas; `core/db/` recibe la conexión ya abierta y no importa nada de Node (ADR 0003). Seeds y versiones son texto, nunca ids del motor (AGENTS.md, reglas 2 y 3). Decisiones y porqués: [ADR 0004](decisions/0004-datos-y-respaldos.md).

El esquema vive en `core/db/migrations.mjs` (versión 1). Resumido:

```sql
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- schema_version, change_seq (lo suben triggers con cada cambio del usuario) y estado de respaldos

CREATE TABLE world (
  id             TEXT PRIMARY KEY,           -- UUID
  name           TEXT NOT NULL,
  seed           TEXT NOT NULL,              -- entero de 64 bits como texto
  platform       TEXT NOT NULL,              -- 'pc' | 'xbox' | 'otro'
  game_version   TEXT,                       -- p. ej. '1.21.132' (informativo)
  gen_version    TEXT NOT NULL,              -- versión del motor fijada, p. ej. '1.21.60'
  source_folder  TEXT,                       -- carpeta del juego si vino de la PC (única, sin distinguir mayúsculas)
  is_custom_map  INTEGER NOT NULL DEFAULT 0, -- mapa descargado: el mapa de seed no aplica
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,              -- última edición (abrir el mundo no cuenta)
  last_opened_at TEXT
);

-- Lo que el usuario sabe de una estructura predicha
CREATE TABLE structure_mark (
  seq         INTEGER PRIMARY KEY,           -- rowid estable para el índice de búsqueda
  world_id    TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE,
  dim         TEXT NOT NULL,                 -- 'overworld' | 'nether' | 'end'
  type        TEXT NOT NULL,                 -- nombre del motor: 'village', 'monument'...
  pred_x      INTEGER NOT NULL,              -- posición predicha (la llave)
  pred_z      INTEGER NOT NULL,
  status      TEXT NOT NULL,                 -- 'unchecked'|'found'|'completed'|'missing'|'moved'
  real_x      INTEGER, real_y INTEGER, real_z INTEGER,  -- si está movida o para guardar la Y exacta
  note        TEXT,
  gen_version TEXT NOT NULL,                 -- versión con la que se hizo la predicción
  updated_at  TEXT NOT NULL,
  UNIQUE (world_id, dim, type, pred_x, pred_z)
);

-- Marcadores propios
CREATE TABLE marker (
  seq        INTEGER PRIMARY KEY,
  id         TEXT NOT NULL UNIQUE,
  world_id   TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE,
  dim        TEXT NOT NULL,
  category   TEXT NOT NULL,                  -- 'base'|'storage'|'portal'|'farm'|'other'
  name       TEXT NOT NULL,
  x INTEGER NOT NULL, y INTEGER, z INTEGER NOT NULL,
  color TEXT, icon TEXT, note TEXT,
  contents   TEXT,                           -- "qué guardo aquí", entra en la búsqueda
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Fotos del mapa: el PNG va dentro de la base
CREATE TABLE snapshot (
  id          TEXT PRIMARY KEY,
  world_id    TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE,
  dim         TEXT NOT NULL,
  gen_version TEXT NOT NULL,
  x0 INTEGER NOT NULL, z0 INTEGER NOT NULL, x1 INTEGER NOT NULL, z1 INTEGER NOT NULL,
  scale       REAL NOT NULL,                 -- bloques por píxel
  png         BLOB NOT NULL,
  created_at  TEXT NOT NULL
);

-- Ajustes: solo lo que el usuario cambió, en JSON. Lo demás sale de los valores por defecto
CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Búsqueda (FTS5, contenido externo, sin acentos ni mayúsculas), al día con triggers
CREATE VIRTUAL TABLE marker_fts USING fts5(name, note, contents, content='marker', content_rowid='seq');
CREATE VIRTUAL TABLE mark_fts   USING fts5(note, content='structure_mark', content_rowid='seq');
```

- Las estructuras predichas **no** se guardan: se recalculan con el motor (son deterministas para seed + versión). Solo se guardan las marcas del usuario.
- Una marca nunca se borra porque cambie la predicción (regla 5). `marks.list` devuelve todas; la interfaz, que tiene el motor, decide cuáles quedaron huérfanas.
- `marks.set` conserva lo opcional que no viene (nota, coordenadas reales) y borra lo que viene en `null`. `marks.clear` borra la marca: la estructura vuelve a "sin revisar".
- Ajustes por defecto: tema oscuro, respaldo diario al cerrar, 30 copias, cuadrícula de chunks encendida, chunks de slimes y estructuras poco confiables apagados, buscar actualizaciones encendido. La carpeta de respaldos por defecto la pone la plataforma.
- Migraciones: `migrate()` aplica en orden las que faltan, cada una en su transacción con el cambio de `schema_version`. Una migración publicada no se edita: se agrega otra. Una base con un esquema más nuevo que la app no se abre.

### Servicios

`platform/desktop/services.mjs` (`createServices({ dataDir, env, now })`) implementa `core/api/contract.mjs` método por método sobre los repositorios de `core/db/`. Todas las llamadas pasan por una cola, una a la vez, para que ninguna vea la base a medio restaurar. `worlds.add` sin `genVersion` la calcula con `engine.versionForGame()` (o la más nueva si no hay versión del juego); las versiones de generación que llegan se revisan contra las que conoce el motor. `dialog.pickFolder` lo maneja el proceso principal.

## Respaldos

Lo que se respalda es lo que no se puede recalcular: `atlas.db`, que ya incluye las fotos del mapa. No se respaldan los mundos del juego.

- **Formato:** un respaldo es un solo archivo `.db`, copia de `atlas.db` hecha con la API de respaldo en línea de SQLite (`backup()` de `node:sqlite`, consistente aunque la base esté abierta). Se escribe como `<nombre>.tmp`, se pasa a modo de diario DELETE (sin `-wal` ni `-shm`), se revisa con `PRAGMA quick_check` y se renombra. Se abre con cualquier herramienta de SQLite.
- **Nombre:** `atlas-AAAA-MM-DDTHH-mm-ss-<tipo>.db`, con la hora local (p. ej. `atlas-2026-12-22T21-05-00-auto.db`). El nombre es el id del respaldo; si ya existe uno en ese segundo se agrega `-2`, `-3`...
- **Tipos:** `auto`, `manual`, `pre-restore` (antes de restaurar), `pre-migration` (antes de migrar el esquema), `pre-gen-change` (antes de cambiar la generación de un mundo), `pre-import` (antes de importar un archivo `.atlas.json`).
- **Destino:** carpeta elegida por el usuario. Por defecto, `%OneDrive%\Bedrock Atlas\Respaldos` si existe la variable de OneDrive, si no `Documentos\Bedrock Atlas\Respaldos`; así llega a la nube sin hacer nada más.
- **Automático:** `services.onQuit()` se llama al cerrar la app. Según el ajuste: diario (si el último automático de la carpeta tiene más de ~20 horas o no hay), semanal (más de ~7 días), "cada vez que cambie algo" (si `meta.change_seq` cambió desde el último respaldo de cualquier tipo) o nunca. Si la base no tiene nada del usuario no se respalda. Cerrar la app nunca falla por un respaldo: el error queda en `backups.status()`.
- **Rotación:** solo los automáticos se borran solos; se guardan los últimos `backupKeep` (30 por defecto). Manuales, `pre-restore`, `pre-migration`, `pre-gen-change` y `pre-import` se quedan.
- **Lista:** `backups.list()` lee el resumen de cada archivo (mundos, marcadores, marcas, fotos) abriéndolo en solo lectura, con caché por tamaño y fecha. Los archivos que no son respaldos de la app o no se pueden leer no aparecen.
- **Restaurar:** se revisa el respaldo (integridad y versión del esquema), se hace un respaldo `pre-restore` del estado actual, se cierra la base, se reemplaza `atlas.db` (borrando `-wal` y `-shm`), se vuelve a abrir y se migra. Si algo falla, se vuelve a poner la copia `pre-restore`. Se conserva lo que es de esta PC y no de los datos: la carpeta de respaldos y el estado del último respaldo. Para deshacer, se restaura el `pre-restore`.
- **Antes de migrar:** al abrir una base con datos y un esquema viejo se hace un respaldo `pre-migration`. Si la carpeta elegida no está (p. ej. un disco desconectado), ese respaldo queda en `<datos de la app>\Respaldos`.
- **Antes de cambiar la generación:** `worlds.update` con otra `genVersion` hace primero un respaldo `pre-gen-change`. La foto del mapa de cómo se veía la toma la interfaz con `snapshots.save`.
- **Exportar e importar un mundo:** archivo `.atlas.json` con un solo mundo, para moverlo a otra PC, compartirlo o unir lo de dos dispositivos. Ver [Archivo de un mundo](#archivo-de-un-mundo-atlasjson). Importar hace antes un respaldo `pre-import`.
- **Fotos del mapa:** el usuario puede guardar una imagen del área visible con su versión de generación. Sirve para ver cómo era el mapa aunque el juego o la app cambien.

## Archivo de un mundo (`.atlas.json`)

Un mundo con todo lo que el usuario anotó, en un archivo que se puede copiar, mandar o guardar en una memoria USB. Decisión y alternativas: [ADR 0006](decisions/0006-exportar-e-importar-mundos.md). El formato vive en `core/worlds/atlas-file.mjs` (sin Node ni DOM, para que el teléfono use lo mismo); la escritura en `core/db/transfer.mjs` y `platform/desktop/services.mjs`.

### Formato 1

JSON en UTF-8, con sangría de dos espacios:

```json
{
  "format": 1,
  "app": { "version": "0.1.0" },
  "exportedAt": "2026-12-22T21:05:00.000Z",
  "world": { "name": "Mundo de prueba", "seed": "-899768065723880815", "platform": "pc", "gameVersion": "1.21.132", "genVersion": "1.21.60", "isCustomMap": false },
  "marks": [{ "dim": "overworld", "type": "village", "predX": 96, "predZ": -208, "status": "moved", "realX": 120, "realY": 70, "realZ": -190, "note": "…", "genVersion": "1.21.60", "updatedAt": "…" }],
  "markers": [{ "id": "…", "dim": "overworld", "category": "storage", "name": "Bodega", "x": 10, "y": null, "z": 20, "color": null, "icon": null, "note": null, "contents": "…", "createdAt": "…", "updatedAt": "…" }],
  "snapshots": [{ "dim": "overworld", "genVersion": "1.21.60", "x0": -256, "z0": -256, "x1": 256, "z1": 256, "scale": 2, "createdAt": "…", "png": "<base64>" }]
}
```

- La seed va como texto (entero de 64 bits con signo, escrito en su forma normal: sin `+`, ceros a la izquierda ni `-0`). Nada de ids del motor: tipos y versiones van por nombre.
- No lleva ids de mundos, de marcas ni de fotos, ni la carpeta del juego (`sourceFolder`): son de cada base. Los marcadores sí llevan su id, que es lo que permite unir dos veces sin duplicar.
- Las fechas son ISO 8601 en UTC.
- `format` sube solo si un archivo nuevo no se puede leer bien con la versión vieja. Campos nuevos opcionales no suben el formato: al leer, lo que no se conoce se ignora.

### Al leer

Se revisa todo antes de tocar la base, con errores en español: que sea JSON de la app ("Este archivo no es de Bedrock Atlas"), que `format` no sea más nuevo ("Lo hizo una versión más nueva de la app"), la seed, las dimensiones, estados y categorías contra las listas del contrato, coordenadas enteras, fechas, base64 y firma PNG de las fotos (hasta 32 MB cada una, 256 MB el archivo), y que no haya marcas ni marcadores repetidos. Las generaciones del mundo, de cada marca y de cada foto deben existir en el motor de esta versión de la app. `worlds.previewImport` hace solo esto y dice qué mundos de la base tienen la misma seed; nunca escribe.

### Al exportar

`worlds.export(id, ruta)` agrega `.atlas.json` si la ruta no termina en `.json` (y si ya hay un archivo con ese nombre, usa `nombre (2).atlas.json`), escribe `<ruta>.tmp` y lo renombra. Se niega a escribir dentro de las carpetas de mundos del juego. Exportar no cambia la base ni hace respaldos.

### Al importar

`worlds.import(ruta, { mode, targetWorldId })`:

1. Lee y revisa el archivo completo (lo de arriba). Con `merge`, el mundo destino debe existir y tener la misma seed. Si algo falla aquí, no se hace nada.
2. Hace un respaldo `pre-import` de toda la base. Su id vuelve como `safetyBackupId`. Si no se puede respaldar, no importa.
3. Aplica todo en una sola transacción: si algo falla, la base queda como estaba (el respaldo sí queda).

**`new`:** crea un mundo con los datos del archivo. Si ya hay uno con el mismo nombre (sin distinguir mayúsculas), se llama "… (importado)", "… (importado 2)"... Luego se aplica lo mismo que al unir, sobre un mundo vacío.

**`merge`** (y el relleno del mundo nuevo):

| | Cómo se reconoce | Si está en los dos | Si solo está en el archivo | Si solo está en la base |
|---|---|---|---|---|
| Marca de estructura | (dimensión, tipo, X y Z predichas) | se queda la de `updatedAt` más nuevo; con fechas iguales, la de la base | se agrega | se queda |
| Marcador | `id` | igual: gana el `updatedAt` más nuevo, empate para la base; se conserva el `createdAt` de la base | se agrega con su `id`, `createdAt` y `updatedAt` | se queda |
| Foto del mapa | (dimensión, generación, rectángulo, `createdAt`) | no se toca | se agrega | se queda |

- **Nunca se borra nada.** Lo que un dispositivo borró vuelve a aparecer si el otro todavía lo tiene (no hay registro de borrados todavía; ver ADR 0006).
- **El mundo destino no cambia:** ni nombre, ni plataforma, ni versión del juego, ni `genVersion` (regla 4). Cada marca conserva la generación con la que se anotó.
- **Ids de marcadores:** si el `id` del archivo ya es de otro mundo de esta base (p. ej. importar como nuevo un mundo que ya está), se usa un id derivado del original y del mundo destino (`deriveMarkerId`). Es siempre el mismo, así que volver a importar no duplica.
- Repetir la misma importación no agrega ni cambia nada: es la base de la sincronización con el teléfono.
- Lo que se agrega o actualiza cuenta como cambio (`meta.change_seq`), igual que si el usuario lo hubiera escrito.

## Sincronización con el teléfono (fase 5)

Sin cuentas. Idea inicial: usar la misma carpeta de OneDrive como punto de encuentro.

- Cada dispositivo guarda sus cambios como un registro de operaciones (`ops/<dispositivo>/<fecha>.jsonl`) en esa carpeta, con marcas de tiempo e id de dispositivo.
- Al abrir, cada dispositivo lee los registros de los demás y los aplica (gana el cambio más reciente por registro).
- Evita que dos dispositivos escriban el mismo archivo `.db` a la vez, que es lo que corrompe bases en carpetas sincronizadas.

Si esto se queda corto, la alternativa es un servicio con base de datos en la nube (p. ej. Supabase). Esa decisión se tomará con su propio ADR.

## Actualizaciones de la app

electron-builder genera el instalador NSIS y electron-updater revisa GitHub Releases. Sin firma de código, Windows SmartScreen mostrará un aviso al instalar la primera vez. Cada versión nueva corre las migraciones pendientes del esquema antes de abrir la base, y hace un respaldo antes de migrar.
