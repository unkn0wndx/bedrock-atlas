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
│                              │  - mobile: Android, sqlite-    │
│                              │    wasm en OPFS (ADR 0010)     │
└──────────────────────────────┴────────────────────────────────┘
```

- **engine** solo calcula: biomas, estructuras y qué hay adentro de ellas (`structureDetails()`, [ADR 0024](decisions/0024-que-hay-adentro.md)), spawn. No guarda nada.
- **core** define el contrato que cada plataforma implementa (`core/api/contract.mjs`) y toda la lógica que no depende de dónde corre. `core/layers.test.mjs` revisa que ni él ni el motor importen algo de fuera.
- **platform/desktop** (Electron): el proceso principal abre la base SQLite, lee mundos de la carpeta del juego y escribe respaldos. El renderer (UI) le habla por IPC con una API tipada y limitada (`contextIsolation`, sin `nodeIntegration`).
- **Ventana compañera** (solo escritorio): la misma página con `?ventana=companera`, en otra ventana siempre encima. Comparte «Tú» y el destino por `localStorage` y no carga el mapa ni el motor. Detalles: [ADR 0039](decisions/0039-ventana-companera.md).
- **platform/mobile** (Android con Capacitor): la base es sqlite-wasm en OPFS, dentro de un Web Worker. La ventana le habla por `postMessage` con el mismo contrato. Lo que el teléfono no tiene (mundos de la PC, respaldos en carpeta, archivos) lo dice `app.info().capabilities` y la interfaz lo esconde. La sincronización usa un plugin propio para la carpeta compartida. Detalles: [ADR 0010](decisions/0010-app-de-android.md), [ADR 0011](decisions/0011-sincronizacion-en-el-telefono.md) y [`android.md`](android.md).
- **platform/web** (página instalable): los servicios del teléfono sin plugins, con archivos `.atlas.json` y un service worker. Detalles: [ADR 0028](decisions/0028-version-web-instalable.md) y [`web.md`](web.md).
- El motor corre en **Web Workers** del renderer para no trabar la interfaz (`ui/src/map/shared-engines.js`): un grupo para el mapa, con sus cachés, y uno solo para imágenes fijas y cuentas sueltas (miniaturas, Inicio y la foto antes de cambiar la generación). Se comparten entre pantallas y se cierran tras un minuto sin usarse o al irse la app al fondo: volver al mapa no lo calcula otra vez.

Esta separación es la que permite usar `engine/`, `core/` y `ui/` sin cambios en el teléfono.

## Idiomas

El texto en español va en el código y es la llave de los diccionarios de `core/i18n/` (`t`, `tn`, `perLanguage`; en la interfaz también `tRich`). Cada proceso pone su idioma antes de mostrar algo:

- **Ventana**: `ui/src/components/language.js`. Arranca con el último que usó (`localStorage`) y se corrige al leer los ajustes.
- **Proceso principal**: `followLanguage()` en `app/electron/main.mjs`, antes de abrir la base (por si hay que preguntar algo) y cada vez que cambia el ajuste.
- **Worker del teléfono y de la web**: `followLanguage()` en `platform/mobile/data-worker.mjs`.

Decisiones y porqués: [ADR 0021](decisions/0021-idiomas.md).

## Cómo se dibuja el mapa

`ui/src/map/MapView.jsx` tiene la vista (centro y acercamiento) y los gestos. De abajo hacia arriba, sobre el mapa van (ADR [0017](decisions/0017-dibujo-de-los-iconos-del-mapa.md) y [0030](decisions/0030-iconos-del-juego-y-que-se-ve-de-lejos.md)):

1. **Biomas, chunks de slimes y cuadrícula**, en un lienzo (`map-canvas`). Los cuadros los calculan los workers del motor (`engine-client.mjs`, hasta 6 en la PC y 4 en el teléfono) y se guardan en una caché. Si un cuadro no se pudo calcular, el mapa lo avisa y deja reintentar (`tile-failures.mjs`). Los chunks de slimes se recuerdan por regiones con un límite (`slime-chunks.mjs`). Con "Relieve" prendido, el worker calcula también la altura de cada celda y devuelve el cuadro con sombras y costas corregidas (`terrain.mjs`, ADR [0022](decisions/0022-relieve-del-terreno.md)).
2. **Líneas de las estructuras movidas y spawn.**
3. **Estructuras** (`PinLayer.jsx`): botones cuando hay pocas a la vista; cuando hay muchas, un segundo lienzo (`PinCanvas.jsx`) y solo son botones la que está bajo el cursor, la elegida y la que tiene el foco.
4. **Mis marcadores**: siempre botones y siempre encima de las estructuras.
5. **Lo que dibujan las herramientas, "Medir" y el menú del punto**, como hijos de `PinLayer`: se mueven con el mapa sin volver a dibujarse.

Dónde va cada ícono, qué se junta en un grupo, qué hay bajo el cursor y a dónde llevan las flechas lo calcula `pin-layout.mjs`: funciones puras, con pruebas, en pixeles del mundo (`(bloque + 0.5) / bpp`), que no cambian al arrastrar. Las coordenadas del cursor se escriben directo en su texto, sin pasar por el estado de React.

Qué tipos se piden al motor según el acercamiento lo decide `structure-density.mjs`, y el tamaño de los cuadros en que se piden, `structureTileSize()` en `view.mjs`: más grandes de lejos, para no pedir miles.

## Modelo de datos (SQLite)

Una sola base, `atlas.db`, en la carpeta de datos de la app (`app.getPath('userData')`). La abre `platform/desktop/database.mjs` con el `node:sqlite` integrado, en modo WAL y con llaves foráneas activas; `core/db/` recibe la conexión ya abierta y no importa nada de Node (ADR 0003). Seeds y versiones son texto, nunca ids del motor (AGENTS.md, reglas 2 y 3). Decisiones y porqués: [ADR 0004](decisions/0004-datos-y-respaldos.md).

El esquema vive en `core/db/migrations.mjs` (versión 8). Una migración que ya salió no se edita: `core/db/published-migrations.test.mjs` guarda la huella de cada una. Resumido:

```sql
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- schema_version, change_seq (lo suben triggers con cada cambio del usuario) y estado de respaldos

CREATE TABLE world (
  id             TEXT PRIMARY KEY,           -- UUID
  name           TEXT NOT NULL,
  seed           TEXT NOT NULL,              -- entero de 64 bits como texto
  platform       TEXT NOT NULL,              -- 'pc' | 'xbox' | 'playstation' | 'switch' | 'mobile' | 'otro' (la lista vive en PLATFORMS del contrato)
  game_version   TEXT,                       -- p. ej. '1.21.132' (informativo; al leer, '1.26.60' es '26.60')
  gen_version    TEXT NOT NULL,              -- versión del motor fijada, p. ej. '1.21.60'
  source_folder  TEXT,                       -- carpeta del juego si vino de la PC (única, sin distinguir mayúsculas)
  is_custom_map  INTEGER NOT NULL DEFAULT 0, -- hecho a mano o descargado: el mapa de seed no aplica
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
  status      TEXT NOT NULL,                 -- 'unchecked'|'found'|'completed'|'missing'|'hidden' (STRUCTURE_STATUS del contrato)
  real_x      INTEGER, real_y INTEGER, real_z INTEGER,  -- dónde está de verdad, si no es donde se predijo, o la Y exacta. No depende del estado (ADR 0041)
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

-- Versión 2: sincronización (ADR 0009). Sin triggers de change_seq: no son cambios del usuario.
-- Otros ids del mismo mundo en otros dispositivos (se unió por seed, plataforma y nombre)
CREATE TABLE world_alias (alias TEXT PRIMARY KEY, world_id TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE);
-- Lápidas: lo que se borró y cuándo, para que el borrado también llegue a los otros dispositivos
CREATE TABLE deleted_world  (id TEXT PRIMARY KEY, deleted_at TEXT NOT NULL);   -- también sus alias
CREATE TABLE deleted_marker (id TEXT PRIMARY KEY, deleted_at TEXT NOT NULL);
CREATE TABLE deleted_mark   (world_id TEXT, dim TEXT, type TEXT, pred_x INTEGER, pred_z INTEGER, deleted_at TEXT NOT NULL,
                             PRIMARY KEY (world_id, dim, type, pred_x, pred_z));

-- Versión 4: lo que le faltaba a la sincronización (ADR 0014). Vacías en lo de antes.
ALTER TABLE deleted_marker ADD COLUMN world_id TEXT;   -- de qué mundo era; NULL en las lápidas de antes
ALTER TABLE world ADD COLUMN platform_at TEXT;         -- cuándo se cambió la plataforma; NULL si nunca

-- Versión 5: el mapa real (ADR 0031). Solo la referencia; los datos van en archivos aparte
ALTER TABLE world ADD COLUMN real_map TEXT;            -- JSON: { id, name, readAt, parts, sizeBytes }; NULL si se usa la semilla
ALTER TABLE world ADD COLUMN real_map_at TEXT;         -- cuándo se ligó o se quitó; NULL si nunca

-- Versión 6: fotos de los marcadores (ADR 0036). Solo la lista; las imágenes van en archivos aparte
ALTER TABLE marker ADD COLUMN photos TEXT;             -- JSON: [{ id, width, height, sizeBytes }]; NULL si nunca tuvo
ALTER TABLE marker ADD COLUMN photos_at TEXT;          -- cuándo cambió la lista; NULL si nunca

-- Versión 7: estructuras que agrega el usuario y lo que oculta (ADR 0037)
ALTER TABLE structure_mark ADD COLUMN added INTEGER NOT NULL DEFAULT 0;  -- 1: el motor no la predice, la puso el usuario
ALTER TABLE marker ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;         -- 1: no se ve en el mapa

-- Versión 8: zonas, que son marcadores con área (ADR 0038)
ALTER TABLE marker ADD COLUMN area TEXT;               -- JSON: { shape: 'circle', r } o { shape: 'polygon', points }; 'null' si no tiene; NULL si no se sabe

-- Versión 9: "movida" deja de ser un estado (ADR 0041) y las estructuras llevan fotos (ADR 0042)
UPDATE structure_mark SET status = 'found' WHERE status = 'moved';
ALTER TABLE structure_mark ADD COLUMN photos TEXT;     -- como en marker
ALTER TABLE structure_mark ADD COLUMN photos_at TEXT;
```

- Las estructuras predichas **no** se guardan: se recalculan con el motor (son deterministas para seed + versión). Solo se guardan las marcas del usuario.
- Una estructura que agrega el usuario es una marca con `added`: su llave es donde la puso y su posición va siempre en `real_x`, `real_z`. Nunca es huérfana (ADR 0037).
- Una zona (una granja, un territorio, un radio) es un marcador con `area` ([ADR 0038](decisions/0038-zonas.md)). Las esquinas se cuentan desde el marcador: al moverlo se mueve la zona. Lo que se calcula de ella está en `core/zones/area.mjs`.
- Una marca nunca se borra porque cambie la predicción (regla 5). `marks.list` devuelve todas; la interfaz, que tiene el motor, decide cuáles quedaron huérfanas.
- `marks.set` conserva lo opcional que no viene (nota, coordenadas reales, fotos) y borra lo que viene en `null`. `marks.clear` borra la marca: la estructura vuelve a "sin revisar". `marks.setMany` y `marks.clearMany` hacen lo mismo con varias, todas o ninguna; para deshacer, `setMany` con las marcas de antes y `clearMany` con las que no tenían.
- Borrar un mundo o un marcador, o quitar una marca, deja una lápida con la fecha; volver a marcar la misma estructura la quita. Las usa la sincronización, y la importación para saber qué se está recuperando.
- La fecha de un cambio es la de ahora o, si un reloj iba adelantado, un milisegundo después de lo que reemplaza (`stamp` en `core/db/repositories.mjs`): lo que el usuario hace viendo un dato siempre le gana a ese dato.
- Ajustes por defecto: tema oscuro, respaldo diario al cerrar, 30 copias, idioma del dispositivo, cuadrícula de chunks encendida, mapa real encendido (solo cuenta en los mundos que tienen uno), chunks de slimes, relieve y estructuras poco confiables apagados, buscar actualizaciones encendido, sincronización apagada (`syncFolder: null`). La carpeta de respaldos y el nombre del dispositivo (`deviceName`, el de la PC) por defecto los pone la plataforma.
- Migraciones: `migrate()` aplica en orden las que faltan, cada una en su transacción con el cambio de `schema_version`. Una migración publicada no se edita: se agrega otra. Una base con un esquema más nuevo que la app no se abre.

### Servicios

`platform/desktop/services.mjs` (`createServices({ dataDir, env, now })`) implementa `core/api/contract.mjs` método por método sobre los repositorios de `core/db/`. Todas las llamadas pasan por una cola, una a la vez, para que ninguna vea la base a medio restaurar (`sync.status()` es la excepción: no espera, para poder mostrar "Sincronizando…"). La sincronización en segundo plano arranca con `startBackgroundSync()`, que llama el proceso principal fuera de la prueba de humo; `close()` la detiene. `worlds.add` sin `genVersion` la calcula con `engine.versionForGame()` (o la más nueva si no hay versión del juego); las versiones de generación que llegan se revisan contra las que conoce el motor. `dialog.pickFolder` lo maneja el proceso principal.

`worlds.detectLocal` lee los mundos de la PC y, en los que ya están agregados, anota la versión del juego si cambió (`gameVersion`; nunca `genVersion`, regla 4). Con eso puede salir el aviso "Hay una generación más nueva". La interfaz la llama al abrir la app, con `{ sizes: false }` para no medir las carpetas, y al entrar a Mis mundos. Solo escribe si la versión es otra: en la sincronización gana el mundo editado al último, así que si todavía no se ha leído lo de los otros dispositivos, primero sincroniza y después anota. Anotarla no es una edición: conserva `updatedAt`, así que no le gana a un cambio hecho en otro dispositivo ni revive un mundo borrado ([ADR 0023](decisions/0023-datos-que-no-se-pierden-en-silencio.md)). Los mundos descargados pueden traer cualquier cosa: un `level.dat` de más de 8 MB o con más de 200,000 datos no se lee, un `levelname.txt` de más de 4 KB se ignora y el nombre se recorta a 100 letras. Al agregar un mundo con carpeta, si ya hay uno con la misma semilla, plataforma y nombre que no tiene carpeta, o cuya carpeta ya no existe en esta PC (vino en un respaldo de otra), se le pone la nueva en vez de duplicarlo.

### Mapa real

Un mundo hecho a mano no se parece a lo que sale de su semilla. Para esos, la app lee una copia que hay en la PC y guarda cómo se ve desde arriba ([ADR 0031](decisions/0031-mapa-real-de-una-copia.md)).

- **Formato y lector:** `core/real-map/`, sin Node ni DOM. `leveldb.mjs` lee la base del mundo, `chunks.mjs` saca de cada chunk el bloque más alto, `surfaces.mjs` dice qué superficie es cada bloque y de qué color, `build.mjs` arma los cuadros, `paint.mjs` los pinta, `detect.mjs` compara una muestra con el motor y `format.mjs` revisa todo lo que llega de afuera.
- **Leer una copia:** `platform/desktop/real-map/`, solo en la PC y solo lectura. `read.mjs` reparte el trabajo entre hilos (`worker.mjs`), una columna de cuadros a la vez; un `.mcworld` se abre antes en una carpeta temporal (`zip.mjs`), que se borra al terminar.
- **Dónde queda:** en una carpeta por mapa, con `index.json` y `1.bin`, `2.bin`… (`<datos de la app>\mapas-reales\<id>` en la PC, la carpeta `mapas-reales` de OPFS en el teléfono). El índice se escribe al final: si falta, el mapa no está completo y no se usa. En `atlas.db` solo va la referencia. Los respaldos no llevan los datos.
- **Ligar, dibujar y borrar:** `core/db/real-maps.mjs`, igual en todas las plataformas. Un mapa que ningún mundo usa se borra a los 30 días de que se dejó de usar (`real_maps.unused` en `meta`), por si se restaura un respaldo que lo necesita.
- **Volver a leer** la copia crea un mapa con otro id: los datos de uno nunca cambian, y por eso se pueden guardar en caché y sincronizar sin comparar.

### Fotos de los marcadores y las estructuras

Hasta tres por marcador ([ADR 0036](decisions/0036-fotos-en-los-marcadores.md)) o por estructura ([ADR 0042](decisions/0042-fotos-en-las-estructuras.md)). La interfaz las achica a 2560 px, las comprime y les quita los datos (`ui/src/map/photo-file.mjs`), y las guarda con `photos.save` antes de guardar el marcador o la marca.

- **El id es la mitad del SHA-256 de los bytes:** una foto nunca cambia, y la misma imagen se guarda una vez.
- **Dónde quedan:** `<datos de la app>\fotos\<id>.webp` o `.jpg` en la PC (`platform/desktop/photo-store.mjs`); la carpeta `fotos` de OPFS en el teléfono y la web (`platform/mobile/photo-store.mjs`). En la base va solo la lista.
- **Borrar:** una foto que ningún marcador ni estructura usa se borra a los 30 días (`photos.unused` en `meta`, en `core/db/photos.mjs`). Se revisa al abrir.

## Respaldos

Lo que se respalda es lo que no se puede recalcular: `atlas.db`, que ya incluye las fotos del mapa, y las fotos de los marcadores y las estructuras. No se respaldan los mundos del juego.

- **Formato:** un respaldo es un solo archivo `.db`, copia de `atlas.db` hecha con la API de respaldo en línea de SQLite (`backup()` de `node:sqlite`, consistente aunque la base esté abierta). Se escribe como `<nombre>.tmp`, se pasa a modo de diario DELETE (sin `-wal` ni `-shm`), se revisa con `PRAGMA quick_check` y se renombra. Se abre con cualquier herramienta de SQLite.
- **Nombre:** `atlas-AAAA-MM-DDTHH-mm-ss-<tipo>_<dispositivo>_<8 caracteres de su id>.db`, con la hora local (p. ej. `atlas-2026-12-22T21-05-00-auto_PC de la sala_0b7f6c1e.db`). El nombre del archivo es el id del respaldo; si ya existe uno en ese segundo se agrega `-2`, `-3`... después del tipo. Hasta la 0.5.0 no decía de qué dispositivo era (`atlas-2026-12-22T21-05-00-auto.db`): esos se siguen leyendo, con `device: null`. Porqués: [ADR 0015](decisions/0015-respaldos-por-dispositivo.md).
- **Tipos:** `auto`, `manual`, `pre-restore` (antes de restaurar), `pre-migration` (antes de migrar el esquema), `pre-gen-change` (antes de cambiar la generación de un mundo), `pre-import` (antes de importar un archivo `.atlas.json`), `pre-sync` (antes de que una sincronización borre un mundo), `pre-delete` (antes de borrar un mundo en la app).
- **Destino:** carpeta elegida por el usuario. Por defecto, `%OneDrive%\Bedrock Atlas\Respaldos` si existe la variable de OneDrive, si no `Documentos\Bedrock Atlas\Respaldos`; así llega a la nube sin hacer nada más. Nunca dentro de la carpeta del juego: exportar, respaldar y sincronizar usan la misma revisión (`assertOutsideGameFolder`, en `platform/desktop/folders.mjs`). Varias PC pueden usar la misma carpeta.
- **Automático:** `services.onQuit()` se llama al cerrar la app. Según el ajuste: diario (si el último automático de esta PC en la carpeta tiene más de ~20 horas o no hay), semanal (más de ~7 días), "cada vez que cambie algo" (si `meta.change_seq` cambió desde el último respaldo de cualquier tipo) o nunca. Si la base no tiene nada del usuario no se respalda. Cerrar la app nunca falla por un respaldo: el error queda en `backups.status()`.
- **Con la app abierta:** al apagar Windows `onQuit()` no corre, así que `services.startBackgroundBackups()` revisa lo mismo a los 20 segundos de abrir y cada 30 minutos, y solo respalda si algo cambió desde el último ("cada vez que cambie algo" espera al menos 4 horas entre dos). Los que se hacen así no cuentan al cerrar: lo que se anotó en el día también queda respaldado. En la primera revisión se borran los `.tmp` de más de un día que dejó un respaldo cortado.
- **Rotación:** cada PC borra solo sus propios automáticos; se guardan los últimos `backupKeep` (30 por defecto) de cada una. Los de otros tipos, los de otras PC y los de nombre viejo se quedan. El recién hecho nunca se borra: si el reloj estaba mal, los de fecha posterior a él ni ocupan lugar ni se borran.
- **Lista:** `backups.list()` lee el resumen de cada archivo (mundos, marcadores, marcas, fotos) abriéndolo en solo lectura, con caché por tamaño y fecha, y dice de qué PC es (`device: { name, own }`). Los archivos que no son respaldos de la app no aparecen; los que no se pueden leer, sí (abajo).
- **Carpeta que falta:** la carpeta de respaldos se crea la primera vez o al elegirla. `meta` recuerda la que ya se usó (`backup.used_folder`); si después no está, no se crea otra vacía: el respaldo falla y `backups.status()` lo dice desde que se abre la app (`folderMissing: true` y qué hacer en `lastError`). La pantalla de Respaldos lo avisa arriba, apaga «Respaldar ahora» y ofrece «Elegir la carpeta» y «Volver a revisar».
- **Respaldos que no se leen:** `backups.list()` los incluye con `summary: null` y `problem`, que distingue "está dañado" de "ahora no se puede leer". La pantalla muestra el motivo y no los deja restaurar; si es el último de esta PC, «Último respaldo» no dice «Correcto».
- **Restaurar:** se revisa el respaldo (integridad y versión del esquema), se hace un respaldo `pre-restore` del estado actual, se cierra la base, se reemplaza `atlas.db` (borrando `-wal` y `-shm`), se vuelve a abrir y se migra. Si algo falla, se vuelve a poner la copia `pre-restore`; si lo que falló fue reemplazar el archivo (otro programa lo tiene abierto), se reabre la base que sigue en el disco. Se conserva lo que es de esta PC y no de los datos: la carpeta de respaldos, la carpeta de sincronización, el nombre del dispositivo y el estado del último respaldo. Con la sincronización encendida, lo que trae el respaldo y ya estaba borrado vuelve en todos los dispositivos (ver [Sincronización](#sincronización-por-una-carpeta-compartida)). Para deshacer, se restaura el `pre-restore`. Si el respaldo usa una generación que este motor no conoce, se rechaza antes de tocar nada y se pide actualizar la app.
- **Antes de migrar:** al abrir una base con datos y un esquema viejo se hace un respaldo `pre-migration`. Si la carpeta elegida no está (p. ej. un disco desconectado), ese respaldo queda en `<datos de la app>\Respaldos`.
- **Antes de cambiar la generación:** `worlds.update` con otra `genVersion` hace primero un respaldo `pre-gen-change`. La foto del mapa de cómo se veía la toma la interfaz con `snapshots.save`.
- **Antes de borrar un mundo:** `worlds.remove` hace un respaldo `pre-delete` (en el teléfono, una copia interna). Si no se puede, no borra y lo explica.
- **Base dañada:** `createServices()` falla con `DamagedDatabaseError` (código `ATLAS_DB_DAMAGED`) y `app/electron/recover-database.mjs` pregunta qué hacer: restaurar el último respaldo sano, empezar sin datos o cerrar. `platform/desktop/recovery.mjs` busca el respaldo y, solo si el usuario lo pide, mueve `atlas.db`, `-wal` y `-shm` a `<datos de la app>\Datos dañados <fecha>\` y pone la base nueva. La carpeta de respaldos sale de `device-settings.json`, una copia de los ajustes de esta PC que se guarda junto a la base. Si el daño está en una parte y la app abre, un respaldo o una llamada que topa con él pone `db.damaged` en `meta`; la próxima vez se revisa con `quick_check` y también se puede "Abrir así por ahora". Si `atlas.db` no está pero sí `device-settings.json`, pregunta lo mismo en vez de abrir una base vacía. Al actualizar la app con una parte dañada no se puede hacer el respaldo `pre-migration`: se prueba en una copia (`atlas.db.trial`) si la base migra sin perder mundos y, si se puede, también se ofrece abrir así; antes de migrar se guarda una copia tal cual en `Datos dañados <fecha>`. Si hay un respaldo más nuevo que ahora no se puede abrir (la nube no lo ha bajado, otro programa lo tiene abierto), el diálogo lo dice y el botón por defecto es cerrar.
- **Exportar e importar un mundo:** archivo `.atlas.json` con un solo mundo, para moverlo a otra PC, compartirlo o unir lo de dos dispositivos. Ver [Archivo de un mundo](#archivo-de-un-mundo-atlasjson). Importar hace antes un respaldo `pre-import`.
- **Fotos de los marcadores y las estructuras:** van una sola vez cada una en la carpeta `Fotos`, junto a los respaldos (`platform/desktop/backup-photos.mjs`). Al restaurar se traen las que falten. Una se quita de ahí si tiene más de 30 días y ningún respaldo de la carpeta la usa. Si no se pudieron copiar, el respaldo se hizo igual y `backups.status()` lo dice.
- **Fotos del mapa:** el usuario puede guardar una imagen del área visible con su versión de generación. Sirve para ver cómo era el mapa aunque el juego o la app cambien.

## Archivo de un mundo (`.atlas.json`)

Un mundo con todo lo que el usuario anotó, en un archivo que se puede copiar, mandar o guardar en una memoria USB. Decisión y alternativas: [ADR 0006](decisions/0006-exportar-e-importar-mundos.md). El formato vive en `core/worlds/atlas-file.mjs` (sin Node ni DOM, para que el teléfono use lo mismo); la escritura en `core/db/transfer.mjs` y `platform/desktop/services.mjs`.

### Formatos 1 y 2

Son iguales. Se escribe `2` si el mundo es de una plataforma que las apps 0.5.0 y anteriores no conocen (PlayStation, Switch o teléfono) y `1` si no, para que esas apps lean lo que entienden y con lo demás pidan actualizar (`platformFileFormat`, [ADR 0016](decisions/0016-mundos-de-cualquier-plataforma.md)). JSON en UTF-8, con sangría de dos espacios:

```json
{
  "format": 1,
  "app": { "version": "0.1.0" },
  "exportedAt": "2026-12-22T21:05:00.000Z",
  "world": { "name": "Mundo de prueba", "seed": "-899768065723880815", "platform": "pc", "gameVersion": "1.21.132", "genVersion": "1.21.60", "isCustomMap": false },
  "marks": [{ "dim": "overworld", "type": "village", "predX": 96, "predZ": -208, "status": "completed", "realX": 120, "realY": 70, "realZ": -190, "note": "…", "photos": [{ "id": "<32 hex>", "width": 2560, "height": 1440, "sizeBytes": 540000 }], "photosAt": "…", "genVersion": "1.21.60", "updatedAt": "…" }],
  "markers": [{ "id": "…", "dim": "overworld", "category": "storage", "name": "Bodega", "x": 10, "y": null, "z": 20, "color": null, "icon": null, "note": null, "contents": "…", "hidden": false, "photos": [{ "id": "<32 hex>", "width": 2560, "height": 1440, "sizeBytes": 612000 }], "photosAt": "…", "area": { "shape": "circle", "r": 64 }, "createdAt": "…", "updatedAt": "…" }],
  "photos": [{ "id": "<32 hex>", "data": "<base64>" }],
  "snapshots": [{ "dim": "overworld", "genVersion": "1.21.60", "x0": -256, "z0": -256, "x1": 256, "z1": 256, "scale": 2, "createdAt": "…", "png": "<base64>" }]
}
```

- Una marca lleva `"added": true` si la estructura la agregó el usuario, y una oculta va como `"status": "unchecked", "hidden": true`, para que una versión que no conoce ese estado la pueda leer (ADR 0037). El archivo de la sincronización hace lo mismo.
- `area` es lo que abarca un marcador, o `null` si no abarca nada. Si falta, no se sabe: el marcador es de antes o pasó por una versión que no la conoce, y al unir se queda la que ya había. Lo mismo si trae una forma que esta versión no entiende: no tira el archivo (ADR 0038). El archivo de la sincronización hace lo mismo.
- La seed va como texto (entero de 64 bits con signo, escrito en su forma normal: sin `+`, ceros a la izquierda ni `-0`). Nada de ids del motor: tipos y versiones van por nombre.
- No lleva ids de mundos, de marcas ni de fotos, ni la carpeta del juego (`sourceFolder`): son de cada base. Los marcadores sí llevan su id, que es lo que permite unir dos veces sin duplicar.
- `photos` lleva las imágenes de los marcadores y las estructuras, una vez cada una. Se pueden dejar fuera al exportar (`{ photos: false }`): van entonces sin su lista. Las versiones hasta la 0.14.0 las ignoran, y hasta la 0.17.1, las de las estructuras.
- Una marca lleva `photos` y `photosAt` solo si alguna vez tuvo una foto. Sin ellos, no se sabe: al unir se quedan las que hay.
- El estado `"moved"` de los archivos hechos hasta la 0.17.1 se lee como `"found"`, con sus coordenadas reales (`currentStatus` en el contrato, ADR 0041). El archivo de la sincronización hace lo mismo.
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
| Marca de estructura | (dimensión, tipo, X y Z predichas) | se queda la de `updatedAt` más nuevo; con fechas iguales, la de la base; su lista de fotos, la de `photosAt` más nuevo | se agrega | se queda |
| Marcador | `id` | igual: gana el `updatedAt` más nuevo, empate para la base; se conserva el `createdAt` de la base | se agrega con su `id`, `createdAt` y `updatedAt` | se queda |
| Foto del mapa | (dimensión, generación, rectángulo, `createdAt`) | no se toca | se agrega | se queda |

- **Nunca se borra nada.** Importar no aplica borrados: lo que se había borrado de ese mundo vuelve si el archivo lo tiene, con la fecha de ahora y sin su lápida, así la [sincronización](#sincronización-por-una-carpeta-compartida) no lo borra otra vez.
- **El mundo destino no cambia:** ni nombre, ni plataforma, ni versión del juego, ni `genVersion` (regla 4). Cada marca conserva la generación con la que se anotó.
- **Ids de marcadores:** si el `id` del archivo ya es de otro mundo de esta base (p. ej. importar como nuevo un mundo que ya está), se usa un id derivado del original y del mundo destino (`deriveMarkerId`). Es siempre el mismo, así que volver a importar no duplica. La sincronización usa el mismo id derivado cuando dos mundos comparten ids.
- Repetir la misma importación no agrega ni cambia nada.
- Lo que se agrega o actualiza cuenta como cambio (`meta.change_seq`), igual que si el usuario lo hubiera escrito.

## Sincronización por una carpeta compartida

Sin servidores propios: los dispositivos se encuentran en una carpeta que todos ven: de Google Drive, OneDrive u otra nube (en la PC se sugiere `OneDrive\Bedrock Atlas\Sincronización` si hay OneDrive). O en la carpeta oculta de la app en el Google Drive del usuario, con «Conectar con Google» ([ADR 0019](decisions/0019-vinculo-con-google-drive.md)). Decisión, alternativas y riesgos: [ADR 0009](decisions/0009-sincronizacion-por-carpeta.md) y [ADR 0014](decisions/0014-sincronizacion-que-no-pierde-datos.md). Formato, unión y lo común de cada vuelta en `core/sync/` (sin Node ni DOM); la base en `core/db/sync.mjs` y `core/db/tombstones.mjs`; disco y temporizadores en `platform/desktop/sync-folder.mjs` y `services.mjs`, y en el teléfono en `core/sync/port-sync.mjs` con el plugin `FolderAccess` ([ADR 0011](decisions/0011-sincronizacion-en-el-telefono.md)).

Con Google Drive, la PC y el teléfono usan lo mismo: `core/sync/port-sync.mjs` (cuándo y cómo) sobre `core/sync/google-drive.mjs` (listar, leer y escribir). El formato, la unión y los respaldos de antes no cambian. Solo cambia de dónde sale el permiso: `platform/desktop/google-auth.mjs` en la PC y `GoogleAccessPlugin.kt` en Android.

Se sincronizan los mundos (nombre, seed, plataforma, versión del juego, generación fijada, "mapa descargado" y su [mapa real](#mapa-real)), las marcas de estructuras y los marcadores, con sus [fotos](#las-fotos-de-los-marcadores-y-las-estructuras) y sus borrados. No se sincronizan las fotos del mapa, los ajustes, los respaldos, la carpeta del juego de cada mundo ni la última vez que se abrió.

### Archivos

- Cada dispositivo tiene un id (UUID) fuera de la base, para que un respaldo no lo copie: en la PC en `<datos de la app>\device.json`; en el teléfono en `no_backup/atlas-device.json`, que tampoco entra en la copia de seguridad de Android.
- Cada uno escribe **solo** `<carpeta>\atlas-sync-<id>.json` (como `.tmp` y renombrado; en el teléfono, si el proveedor no deja renombrar, encima) y lee los de los demás. Se ignoran los nombres que no calzan: `.tmp`, copias de conflicto de OneDrive y cualquier otro archivo.
- También se leen las copias `atlas-sync-<id> (N).json` que muestra Google Drive cuando hay dos archivos con el mismo nombre. Se unen todas las de cada dispositivo (`onePerDevice`), porque la de `writtenAt` más nuevo puede ser la vieja si ese reloj estuvo adelantado; el nombre y la fecha que se muestran son los de la más nueva; una copia del archivo propio nunca cuenta como otro dispositivo.
- El archivo se reescribe si cambió su contenido o si alguien lo tocó desde afuera (vacío, dañado o viejo). Si está ocupado se intenta de nuevo, también al cerrar. Apagar la sincronización no borra nada de la carpeta.
- Con Google Drive se quita el archivo de una instalación anterior de este mismo dispositivo, después de unir lo que tenía ([ADR 0034](decisions/0034-instalaciones-anteriores.md)). Es el único archivo de otro id que se borra.
- La carpeta se crea solo al elegirla. Si después falta, el estado es un error: nunca se crea otra vacía.

Formatos 1 y 2, con la misma regla que el [archivo de un mundo](#formatos-1-y-2): `2` si algún mundo es de una plataforma nueva (`SYNC_FILE_FORMAT` es el más nuevo que se sabe leer). JSON en UTF-8 con las listas ordenadas:

```json
{
  "kind": "bedrock-atlas-sync",
  "format": 1,
  "app": { "version": "0.1.0" },
  "device": { "id": "0b7f6c1e-3d2a-4c5b-9e8f-7a6b5c4d3e2f", "name": "PC de la sala" },
  "writtenAt": "2026-12-22T21:05:00.000Z",
  "worlds": [{ "id": "…", "aliases": ["…"], "name": "Isla del norte", "seed": "-1835621934", "platform": "xbox", "platformAt": null,
               "gameVersion": "26.60", "genVersion": "26.60", "isCustomMap": false, "realMap": null, "realMapAt": null, "createdAt": "…", "updatedAt": "…" }],
  "marks": [{ "worldId": "…", "dim": "overworld", "type": "village", "predX": 96, "predZ": -208, "status": "found",
              "realX": 120, "realY": null, "realZ": -190, "note": "Con herrería", "genVersion": "26.60", "updatedAt": "…" }],
  "markers": [{ "id": "…", "worldId": "…", "dim": "nether", "category": "portal", "name": "Portal", "x": 1, "y": 70, "z": 1,
                "color": null, "icon": null, "note": null, "contents": null, "hidden": false, "area": null, "createdAt": "…", "updatedAt": "…" }],
  "deleted": {
    "worlds": [{ "id": "…", "deletedAt": "…" }],
    "markers": [{ "id": "…", "worldId": "…", "deletedAt": "…" }],
    "marks": [{ "worldId": "…", "dim": "overworld", "type": "igloo", "predX": 1, "predZ": 2, "deletedAt": "…" }]
  }
}
```

Al leer, todo se valida como en `.atlas.json`. Lo que no se conoce se ignora (así la versión 0.5.0 lee estos archivos, aunque no conozca `platformAt` ni el `worldId` de los marcadores borrados); un `format` más nuevo, un archivo a medias o dañado, o una generación que el motor no conoce hacen que **ese** archivo se salte con un mensaje (en `sync.status().devices[].problem`) y se vuelva a intentar después.

### Al sincronizar

1. Se leen los archivos de los otros dispositivos.
2. `planSync()` compara el estado local con todos a la vez y dice qué cambia (reglas abajo). No escribe nada.
3. Si el plan borra un mundo o junta dos en uno, primero un respaldo `pre-sync`; si solo cambia una generación, un `pre-gen-change` (en el teléfono, una copia interna en OPFS; se quedan las 3 más nuevas). Si el respaldo falla, no se aplica nada.
4. El plan se aplica en una transacción, conservando las fechas de origen (`core/db/sync.mjs`).
5. Se escribe el archivo propio, ya con lo unido (así las lápidas pasan de un dispositivo a otro).

| Qué | Se identifica por | Si está en los dos | Borrado |
|---|---|---|---|
| Mundo | `id`, sus alias, o la misma seed + plataforma + nombre (sin mayúsculas) | nombre, versiones y "mapa descargado" del `updatedAt` más nuevo; la plataforma, del `platformAt` más nuevo; el mapa real, del `realMapAt` más nuevo | la lápida gana si es más nueva que el mundo **y** todo lo de adentro, también lo que se borró; antes, respaldo `pre-sync` |
| Marca de estructura | (mundo, dimensión, tipo, X y Z predichas) | gana el `updatedAt` más nuevo; su lista de fotos, del `photosAt` más nuevo; cada marca conserva su generación | la lápida gana si es más nueva |
| Marcador | su mundo y su `id` | gana el `updatedAt` más nuevo; su lista de fotos, del `photosAt` más nuevo; su área, del más nuevo que la sepa | la lápida gana si es más nueva |

- Una edición con la misma fecha que un borrado gana. Con la misma fecha y distinto contenido gana siempre el mismo en todos los dispositivos (el de texto "mayor"); con el mismo contenido no se toca nada.
- Un mundo unido por nombre guarda el id del otro como alias (`world_alias`) y lo publica: después ya no depende del nombre ni de la plataforma. Dos mundos que algún dispositivo tiene por separado nunca se unen por el nombre.
- Si los alias dicen que dos mundos de este dispositivo son el mismo (se renombraron sin conexión), se juntan en uno y `sync.status().joined` lo cuenta para que Ajustes lo diga.
- El mismo id con otra semilla no se une: sale como problema en el dispositivo que lo trae.
- El mismo id de marcador en dos mundos (un `.atlas.json` importado como nuevo en dos PC) son dos marcadores: uno de los mundos les cambia el id por el derivado, el mismo en todos los dispositivos.
- Repetir la sincronización sin cambios no cambia nada: ni fechas, ni `change_seq`, ni el archivo.
- Después de restaurar un respaldo, las lápidas que ya se conocían no vuelven a borrar lo que trajo el respaldo: se guardan en `meta` (`sync.revive`) y lo que vuelve se marca como editado justo después de su lápida. No se olvidan: un dispositivo apagado puede traerlas meses después. Si se borra otra vez, esa lápida es más nueva y sí se aplica. También se guarda la fecha de lo que el respaldo trae más viejo que como estaba: así una lápida anterior a esa edición tampoco lo borra.
- Cuando otro dispositivo borra un mundo, lo que tenía aquí se guarda en `meta` (`sync.removed`). No lo revive, pero si el mundo vuelve, se une con lo que traigan los demás: puede haber algo que todavía no se había enviado. Se deja de guardar cuando el mundo ya volvió.
- En el teléfono, una base nueva une primero el archivo propio que haya en la carpeta o en Drive (`sync.recovered`), por si es un teléfono que perdió la suya.
- Después de recuperar una base dañada (`recover()`, ADR 0015), `sync.recovered` hace que la primera vuelta lea también el archivo propio, que puede tener cambios más nuevos que el respaldo. Hasta unirlo no se reescribe.

### Los mapas reales

La referencia (`realMap`, `realMapAt`) va en el archivo de cada dispositivo. Los datos van aparte, en `atlas-map-<id>-<n>.json`: el 0 es el índice y de 1 en adelante, los datos en base64 con su CRC32, de unos 2.7 MB cada uno. Lo hace `core/sync/real-map-sync.mjs`, igual para la carpeta de la PC, la del teléfono y Google Drive.

- Pasan después de cada vuelta y sin que ella los espere. De a un archivo, primero lo que falta aquí y luego lo que falta allá. Si algo se corta, sigue con lo que falta.
- El índice va al final en los dos lados: si está, el mapa está completo. Al terminar de llegar sube `revision`.
- Si falla, espera cada vez más, hasta 30 minutos; «Sincronizar ahora» no espera. Cuánto falta sale en `sync.status().realMaps`, y el error, en `realMapsError`: no cuentan como error de la sincronización.
- Un mapa que nadie usa se borra de allá a los 7 días, y solo si en esa vuelta se leyó a todos los dispositivos y se entendió qué mapa usa cada mundo. En la carpeta del teléfono no se borra: el plugin no puede.
- Las versiones anteriores ignoran estos archivos.

### Las fotos de los marcadores y las estructuras

La lista (`photos`, `photosAt`) va en el archivo de cada dispositivo. Cada imagen va aparte, en `atlas-photo-<id>.json`, y se manda una sola vez. Lo hace `core/sync/photo-sync.mjs`, con las mismas reglas que los mapas reales: de a una, sin que la sincronización espere, primero lo que falta aquí y con más espera si falla. Sale en `sync.status().photos` y `photosError`.

- Al llegar se comprueba con su id: una cortada o cambiada no se guarda y se pide otra vez.
- Un marcador o una marca sin `photos` (lo escribió una versión anterior) quiere decir "no sé": no quita las que hay.
- Se borra de allá cuando ningún dispositivo la usa y se subió hace más de 7 días, solo si en esa vuelta se leyó a todos. En la carpeta del teléfono no se borra.

### Cuándo

Al abrir la app, cada 3 minutos, cuando cambia el archivo de otro dispositivo (`fs.watch`, con la revisión periódica por si no avisa), unos segundos después de un cambio local (solo escribe el archivo propio), con "Sincronizar ahora" en Ajustes y al cerrar (`onQuit` escribe el archivo antes del respaldo). Con Google no hay `fs.watch`: lo de los otros llega en la revisión de cada 3 minutos o con "Sincronizar ahora". Si una vuelta falla, se repite a los 30 segundos. Sin conexión todo sigue local y se pone al día cuando vuelve la carpeta. La interfaz pregunta `sync.status()` cada 15 s; si `revision` subió, vuelve a pedir los mundos, el mapa, las herramientas y los respaldos.

En el teléfono: al abrir, al volver a la app, cada 3 minutos en pantalla, unos segundos después de un cambio local y al salir de la pantalla (escribe el archivo propio enseguida). En segundo plano no, porque Android puede detener la app.

## Actualizaciones de la app

electron-builder genera el instalador NSIS y electron-updater revisa GitHub Releases. Sin firma de código, Windows SmartScreen mostrará un aviso al instalar la primera vez. Cada versión nueva corre las migraciones pendientes del esquema antes de abrir la base, y hace un respaldo antes de migrar.

En Android, `platform/mobile/updates.mjs` le pregunta a GitHub por la última versión como mucho una vez al día (una por hora si ya encontró una que no se ha instalado) y la interfaz avisa con los enlaces de `core/api/releases.mjs`. El APK lo descarga el navegador y lo instala la persona ([ADR 0035](decisions/0035-aviso-de-version-nueva-en-android.md)).
