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

Una sola base, `atlas.db`, en la carpeta de datos de la app. Las columnas de seed y versión son texto.

```sql
-- Versión del esquema para migraciones
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE world (
  id            TEXT PRIMARY KEY,          -- UUID
  name          TEXT NOT NULL,
  seed          TEXT NOT NULL,             -- entero de 64 bits como texto
  platform      TEXT NOT NULL,             -- 'pc' | 'xbox' | 'otro'
  game_version  TEXT,                      -- p. ej. '1.21.132' (informativo)
  gen_version   TEXT NOT NULL,             -- versión del motor fijada, p. ej. '1.21.60'
  source_folder TEXT,                      -- carpeta del juego si vino de la PC
  is_custom_map INTEGER NOT NULL DEFAULT 0,-- mapa descargado: el mapa de seed no aplica
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

-- Estado de una estructura predicha
CREATE TABLE structure_mark (
  world_id    TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE,
  dim         TEXT NOT NULL,               -- 'overworld' | 'nether' | 'end'
  type        TEXT NOT NULL,               -- nombre del motor: 'village', 'monument'...
  pred_x      INTEGER NOT NULL,            -- posición predicha (la llave)
  pred_z      INTEGER NOT NULL,
  status      TEXT NOT NULL,               -- 'unchecked'|'found'|'completed'|'missing'|'moved'
  real_x      INTEGER, real_y INTEGER, real_z INTEGER,  -- si está movida o para guardar la Y exacta
  note        TEXT,
  gen_version TEXT NOT NULL,               -- versión con la que se hizo la predicción
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (world_id, dim, type, pred_x, pred_z)
);

-- Marcadores propios
CREATE TABLE marker (
  id         TEXT PRIMARY KEY,
  world_id   TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE,
  dim        TEXT NOT NULL,
  category   TEXT NOT NULL,                -- 'base'|'storage'|'portal'|'farm'|'other'
  name       TEXT NOT NULL,
  x INTEGER NOT NULL, y INTEGER, z INTEGER NOT NULL,
  color      TEXT,
  icon       TEXT,
  note       TEXT,
  contents   TEXT,                         -- "qué guardo aquí", se indexa para búsqueda
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE VIRTUAL TABLE marker_fts USING fts5(name, note, contents, content='marker', content_rowid='rowid');

-- Capturas de cómo se veía el mapa
CREATE TABLE snapshot (
  id          TEXT PRIMARY KEY,
  world_id    TEXT NOT NULL REFERENCES world(id) ON DELETE CASCADE,
  dim         TEXT NOT NULL,
  gen_version TEXT NOT NULL,
  x0 INTEGER, z0 INTEGER, x1 INTEGER, z1 INTEGER, scale INTEGER,
  file        TEXT NOT NULL,               -- PNG en la carpeta de datos, junto a la base
  created_at  TEXT NOT NULL
);
```

Las estructuras predichas **no** se guardan: se recalculan con el motor (son deterministas para seed + versión). Solo se guardan las marcas del usuario.

## Respaldos

Lo que se respalda es lo que no se puede recalcular: la base `atlas.db` y las capturas PNG. No se respaldan los mundos del juego.

- **Automático:** al cerrar la app y una vez al día. Usa la API de respaldo en línea de SQLite (consistente aunque la base esté abierta) y empaqueta `atlas.db` + capturas en un `.zip` con fecha.
- **Destino:** carpeta elegida por el usuario. Por defecto, `OneDrive\Bedrock Atlas\Respaldos` si existe OneDrive; así llega a la nube sin hacer nada más.
- **Rotación:** se guardan los últimos 30 respaldos automáticos. Los manuales no se borran solos.
- **Restaurar:** se elige un respaldo, se hace antes un respaldo del estado actual y luego se reemplaza.
- **Exportar un mundo:** archivo `.atlas.json` con el mundo, sus marcas, marcadores y capturas en base64, para moverlo o compartirlo.
- **Capturas del mapa:** el usuario puede guardar una imagen del área visible con su versión de generación. Sirve para ver cómo era el mapa aunque el juego o la app cambien.

## Sincronización con el teléfono (fase 5)

Sin cuentas. Idea inicial: usar la misma carpeta de OneDrive como punto de encuentro.

- Cada dispositivo guarda sus cambios como un registro de operaciones (`ops/<dispositivo>/<fecha>.jsonl`) en esa carpeta, con marcas de tiempo e id de dispositivo.
- Al abrir, cada dispositivo lee los registros de los demás y los aplica (gana el cambio más reciente por registro).
- Evita que dos dispositivos escriban el mismo archivo `.db` a la vez, que es lo que corrompe bases en carpetas sincronizadas.

Si esto se queda corto, la alternativa es un servicio con base de datos en la nube (p. ej. Supabase). Esa decisión se tomará con su propio ADR.

## Actualizaciones de la app

electron-builder genera el instalador NSIS y electron-updater revisa GitHub Releases. Sin firma de código, Windows SmartScreen mostrará un aviso al instalar la primera vez. Cada versión nueva corre las migraciones pendientes del esquema antes de abrir la base, y hace un respaldo antes de migrar.
