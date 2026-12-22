# Roadmap

Cada fase termina cuando se cumplen sus criterios y `npm test` pasa. Marca aquí lo que vayas cerrando.

## Fase 0: motor y diseño

- [x] Motor de Bedrock compilado a WebAssembly con API en JS (`engine/index.mjs`).
- [x] Pruebas comparadas contra Chunkbase (Overworld y Nether, Bedrock 1.21.120 - 1.21.132).
- [x] Prototipo y sistema de diseño en `docs/design/` (pantallas en `docs/design/canvas/`, tokens en `ui/src/styles/tokens.css`).

## Fase 1: app base

- [ ] Esqueleto Electron + Vite + React (JavaScript con JSDoc, ver ADR 0003), con `core/` separado de `platform/desktop/`.
- [ ] SQLite con migraciones (esquema en `docs/architecture.md`), respaldo antes de migrar.
- [x] Detectar mundos de la PC (ruta nueva y ruta UWP vieja), leer nombre, seed y versión de `level.dat`. Solo lectura. (`core/worlds/leveldat.mjs`, `platform/desktop/bedrock-worlds.mjs`)
- [ ] Pantalla para importar los mundos detectados.
- [ ] Agregar mundo de Xbox a mano (nombre, seed, versión).
- [ ] Mapa: cuadros de biomas generados en un Web Worker con caché, pan, zoom, ir a coordenadas, coordenadas bajo el cursor.
- [ ] Estructuras del área visible con íconos por tipo, filtro por tipo, cambio de dimensión.

**Terminado cuando:** se importan los mundos de la PC, se ve el mapa de cualquiera y coincide con la fixture de pruebas.

## Fase 2: verificación y marcadores

- [ ] Estados por estructura: sin revisar, encontrada, completada, no existe, movida (con X/Y/Z real) y nota.
- [ ] Filtros por estado ("ocultar completadas", "solo sin revisar").
- [ ] Marcadores propios con categoría, color, ícono, nota y contenido.
- [ ] Búsqueda de texto (FTS5) que lleva el mapa al resultado.
- [ ] Conversión de coordenadas Overworld ↔ Nether (÷8).
- [ ] Herramientas: atajo por el Nether (dónde poner cada portal y dónde sales) y chunks de slimes.

**Terminado cuando:** una marca o marcador sobrevive reinicios y se encuentra con la búsqueda.

## Fase 3: respaldos

- [ ] Respaldo automático diario y al cerrar, a la carpeta elegida (por defecto OneDrive). Rotación de 30.
- [ ] Lista de respaldos, restaurar con confirmación (respaldando antes el estado actual).
- [ ] Exportar e importar un mundo (`.atlas.json`).
- [ ] Capturas del mapa con fecha y versión de generación.
- [ ] Barra de estado con "Último respaldo".

**Terminado cuando:** se borra la base, se restaura desde OneDrive y no falta nada.

## Fase 4: distribución y actualizaciones

- [ ] Instalador NSIS con electron-builder.
- [ ] Actualización automática con electron-updater desde GitHub Releases.
- [ ] GitHub Actions: pruebas en cada push, compilar el motor y publicar el instalador al crear un tag.

## Fase 5: teléfono (idea)

- [ ] Misma UI como app web instalable (PWA) o empaquetada con Capacitor.
- [ ] Sincronización por la carpeta de OneDrive con registro de operaciones (ver `docs/architecture.md`).

## Pendientes del motor

- [ ] Soportar Bedrock 26.70 cuando upstream lo agregue.
- [ ] Seeds de texto (hash como lo hace Bedrock).
- [ ] Altura aproximada de estructuras (Y) donde el motor la pueda dar.
