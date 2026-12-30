# Roadmap

Cada fase termina cuando se cumplen sus criterios y `npm test` pasa. Marca aquí lo que vayas cerrando.

## Fase 0: motor y diseño

- [x] Motor de Bedrock compilado a WebAssembly con API en JS (`engine/index.mjs`).
- [x] Pruebas comparadas contra Chunkbase (Overworld y Nether, Bedrock 1.21.120 - 1.21.132).
- [x] Prototipo y sistema de diseño en `docs/design/` (pantallas en `docs/design/canvas/`, tokens en `ui/src/styles/tokens.css`).

## Fase 1: app base

- [x] Esqueleto Electron + Vite + React (JavaScript con JSDoc, ver ADR 0003), con `core/` separado de `platform/desktop/`.
- [x] SQLite con migraciones (esquema en `docs/architecture.md`), respaldo antes de migrar. (`core/db/`, ADR 0004)
- [x] Detectar mundos de la PC (ruta nueva y ruta UWP vieja), leer nombre, seed y versión de `level.dat`. Solo lectura. (`core/worlds/leveldat.mjs`, `platform/desktop/bedrock-worlds.mjs`)
- [x] Pantalla para importar los mundos detectados.
- [x] Agregar un mundo de cualquier plataforma a mano (dónde juegas, nombre, semilla y versión), corregirlo y borrarlo. (ADR 0016)
- [x] Mapa: cuadros de biomas generados en un Web Worker con caché, pan, zoom, ir a coordenadas, coordenadas bajo el cursor.
- [x] Estructuras del área visible con íconos por tipo, filtro por tipo, cambio de dimensión.
- [x] Filtros del mapa con un botón por tipo de estructura (con su ícono), mis marcadores, spawn, chunks de slimes y cuadrícula con coordenadas; "En esta zona" cuenta por tipo y también filtra. Se recuerdan en el equipo.

**Terminado cuando:** se importan los mundos de la PC, se ve el mapa de cualquiera y coincide con la fixture de pruebas.

## Fase 2: verificación y marcadores

- [x] Estados por estructura: sin revisar, encontrada, completada, no existe, y nota. Si está en otro lugar, con su X/Y/Z real y cualquier estado.
- [x] Filtros por estado ("ocultar completadas", "solo sin revisar"): la leyenda del mapa y la sección "Estado" de Filtros ocultan o muestran cada uno, y se recuerda.
- [x] Agregar una estructura que el motor no encontró, y el estado "Oculto" para estructuras y marcadores. (ADR 0037)
- [x] Marcadores propios con categoría, nota y contenido (se crean desde el mapa).
- [x] Editar y borrar marcadores desde el panel del mapa (borrar pide confirmación).
- [x] Búsqueda de texto (FTS5) que lleva el mapa al resultado.
- [x] Conversión de coordenadas Overworld ↔ Nether (÷8). (`core/tools/coords.mjs`)
- [x] Herramientas: atajo por el Nether (dónde poner cada portal y dónde sales) y chunks de slimes, también como capa del mapa. (`core/tools/`, `docs/tools.md`)
- [x] Herramientas en el mapa: botón "Herramientas" junto a "Medir", atajo por el Nether desde y hasta un punto (con la ruta dibujada en la superficie y en el Nether, y guardar los portales como marcadores), chunk de slimes más cercano. (ADR 0012, `ui/src/map/map-tools.mjs`)
- [x] X y Z escritas en las herramientas del mapa, que reemplazan a la pantalla Herramientas. (ADR 0013)
- [x] Lo más cercano (estructura o bioma), Estoy aquí (con "Morí aquí") y Revisar mis portales, en el botón "Herramientas". (ADR 0018, `docs/tools.md`)
- [x] Dónde hacer mi base: pides lo que quieres cerca (estructuras, biomas y el mar) y a cuántos bloques, y da los mejores lugares. (`docs/tools.md`)
- [ ] Probar en el juego el atajo por el Nether, la revisión de portales y un par de chunks de slimes.

**Terminado cuando:** una marca o marcador sobrevive reinicios y se encuentra con la búsqueda.

## Fase 3: respaldos

- [x] Respaldo automático diario y al cerrar, a la carpeta elegida (por defecto OneDrive). Rotación de 30.
- [x] Lista de respaldos, restaurar con confirmación (respaldando antes el estado actual).
- [x] Exportar e importar un mundo (`.atlas.json`): unir con un mundo de la misma seed o agregarlo como nuevo, sin borrar nada y con respaldo antes. (ADR 0006)
- [x] Capturas del mapa con fecha y versión de generación.
- [x] Barra de estado con "Último respaldo".
- [x] Exportar un mundo a la carpeta que elija el usuario. En Ajustes, "Guardar copia de todo" deja un respaldo manual en la carpeta de respaldos.
- [x] Varias PC en la misma carpeta de respaldos sin borrarse ni taparse, respaldo con la app abierta, respaldo antes de borrar un mundo y recuperar la app si `atlas.db` se daña. (ADR 0015)

**Terminado cuando:** se borra la base, se restaura desde OneDrive y no falta nada.

## Fase 4: distribución y actualizaciones

- [x] Instalador NSIS con electron-builder (`npm run dist`, ver `docs/release.md` y ADR 0007).
- [x] Actualización automática con electron-updater desde GitHub Releases (busca al abrir y desde Ajustes).
- [x] GitHub Actions: pruebas en cada push, compilar el motor y armar el instalador como borrador de release al crear un tag `v*`.
- [x] Decidir dónde se publican las versiones: el repo es público y la app lee sus Releases (`docs/release.md`).
- [ ] Firmar el instalador (opcional; sin firma, Windows SmartScreen avisa la primera vez).

## Fase 5: teléfono

- [x] App de Android con Capacitor y la misma UI: mapa a pantalla completa, panel de abajo, navegación abajo, gestos táctiles y botón Atrás (ADR 0010, `docs/android.md`).
- [x] Datos en el teléfono: `core/db` sin cambios sobre sqlite-wasm en OPFS, con FTS5; siguen ahí al cerrar y reinstalar la app.
- [x] La interfaz esconde lo que el teléfono no tiene (mundos de la PC, respaldos en carpeta, archivos) con `app.info().capabilities`.
- [x] Avisar en Android cuando hay una versión nueva, con el enlace para descargarla. (ADR 0035)
- [x] Hasta tres fotos por marcador, también con la cámara del teléfono, en los respaldos, el archivo exportado y la sincronización. (ADR 0036)
- [ ] Probar los gestos de dos dedos en un teléfono de verdad (en el emulador solo con eventos de DevTools).
- [x] APK firmado desde GitHub Actions: al subir un tag `v*` sale `Bedrock-Atlas-<versión>.apk` en el mismo borrador que el instalador; sin los secretos de la firma se salta con un aviso (`docs/release.md`).
- [x] Crear la llave de firma y subir sus secretos (una vez: `scripts/android-signing-setup.ps1`). El APK sale con cada versión desde la 0.3.0.
- [x] Revisar la versión de producción (R8) en el emulador: mapa, datos y sincronización.
- [x] Sincronización por una carpeta compartida (Google Drive, OneDrive u otra nube): cada dispositivo escribe su archivo y lee los de los demás, sin cuentas ni servidores. En escritorio y en la API en memoria (ADR 0009).
- [x] Base: el archivo `.atlas.json` se une sin borrar nada y repetir la importación no cambia nada (sirve hoy para pasar datos a mano).
- [x] Llevar la cuenta de lo que se borra (lápidas), para que un borrado también viaje entre dispositivos, con un respaldo `pre-sync` antes de borrar un mundo (ADR 0009).
- [x] Sincronización en el teléfono: plugin propio con el selector de carpetas de Android, la misma lógica de `core/sync/` y copia interna antes de un borrado que llega de otro dispositivo (ADR 0011, `docs/android.md`). Revisada en el emulador con una carpeta local y una PC simulada.
- [x] Corregir la sincronización: borrados, relojes, respaldos restaurados, mundos repetidos, carpeta que falta y listas a medias de la nube, y decir cómo va cada dispositivo (ADR 0014).
- [x] «Conectar con Google» en la PC y en Android: la carpeta oculta de la app en el Google Drive de cada quien, sin instalar nada ni elegir carpetas (ADR 0019).
- [x] Probar «Conectar con Google» entre la PC y un teléfono (ADR 0019).
- [x] Crear los clientes definitivos de Google, uno para la PC y otro para Android (ADR 0019).
- [x] Sacar la versión con el botón (0.7.0) y publicar la app en la consola de Google (ADR 0019).
- [ ] Probar la sincronización por carpeta en un teléfono de verdad. El plan A no sirvió (2026-12-22: OneDrive no apareció en el selector); falta el plan C (Google Drive en la PC y en el teléfono) o, si Drive no deja, el plan B con FolderSync o Autosync. Ver docs/android.md.
- [ ] Pantalla para volver a una copia interna del teléfono (`atlas-pre-sync-…`). Hoy se vuelve atrás desde un respaldo de la PC.
- [x] Versión web instalable, para el iPhone: compila, funciona sin internet y pasa mundos con archivos. Publicada desde la 0.11.0. (ADR 0028)
- [ ] Terminar la lista de pruebas en un iPhone (`docs/web.md`).

## Fase 6: Inicio, Guía y guías del juego

- [x] Inicio: buscador por situación, barra rápida (teclas 1 a 9), seguir donde te quedaste, lo que falta completar, lo último que hiciste y las guías del juego. Sin mundos, "Aquí va tu mundo". (ADR 0020)
- [x] Guía: una página por función, con sus pasos y "Probar", y una hoja de teclas y gestos. Una prueba avisa si a algo le falta su ficha. (`core/guide/`)
- [x] Guías del juego: pociones, aventuras, encantamientos, minar, picos, aldeanos, caballos y granjas, comparadas con los archivos oficiales del juego. Falta armar las granjas dentro del juego (`docs/guides/farms.md`). El buscador de Inicio abre el tema exacto ("hierro", "caída lenta"). (`core/guides/`)
- [x] Dos guías más: "¿Dónde consigo…?", con la probabilidad por cofre sacada de las tablas oficiales, y "Logros de lugares". ([`loot.md`](guides/loot.md), [`achievements.md`](guides/achievements.md))
- [x] Lo nuevo de tu versión: biomas y estructuras que llegaron desde que se hizo el mundo, con las fuentes en `docs/guides/whatsnew.md`. (`core/guides/whatsnew/`)
- [x] Pegar una lista de coordenadas y revisarla antes de guardarla como marcadores. (`core/tools/coord-list.mjs`)
- [ ] Comprobar dentro del juego los costos del yunque y algunas recetas y precios de las guías.
- [ ] Revisar las guías del juego con cada versión nueva de Minecraft.

**Terminado cuando:** toda función de la app se encuentra desde Inicio por lo que hace o por lo que te pasó, y cada guía dice con qué versión calcula.

## Fase 7: idiomas y relieve

- [x] La app en español, inglés, portugués de Brasil y francés, con el idioma del dispositivo por defecto. Una prueba avisa si falta una traducción. (ADR 0021)
- [x] Capa de relieve: sombras, costas según la altura y Y aproximada junto a las coordenadas. (ADR 0022)
- [ ] Que alguien que hable cada idioma lea la app y corrija lo que suene raro.

## Fase 8: mundos hechos a mano

- [x] Leer cómo se ve de verdad un mundo desde una copia en la PC (carpeta o `.mcworld`), ligarlo a cualquier mundo y dibujarlo. (ADR 0031)
- [x] Pasar ese mapa a los demás dispositivos con la sincronización.
- [x] Avisar solo cuando un mundo de la PC no coincide con su semilla.
- [ ] Probarlo con un mundo de Xbox en la PC y en un teléfono de verdad.

**Terminado cuando:** un mundo de WorldPainter que se juega en Xbox se ve en la PC y en el teléfono como es en el juego.

## Fase 9: menos pasos para lo de siempre

- [x] El nombre del bioma bajo el puntero y resaltar uno solo en el mapa.
- [x] El estado arriba del panel, "Marcar como" en el menú del punto y "Cómo llegar" desde una estructura o un marcador.
- [x] Cambiar de mundo desde su nombre, sin pasar por Mis mundos.
- [x] El buscador del mapa encuentra también las guías, y Ctrl+F lleva a él.
- [x] "Mis marcadores": la lista de todos, con cambios en varios a la vez.
- [x] Encoger la barra lateral en todas las pantallas y esconder el panel del mapa, para ver más mapa.
- [x] "Estoy aquí" lee dónde te quedaste y tu cama en los mundos de esta PC. (ADR 0033)
- [x] Compartir un mapa o un lugar con un enlace. (ADR 0032)
- [x] "Ruta de exploración": en qué orden visitar varios lugares.
- [x] "Buscar una semilla" por lo que tiene cerca del spawn, también para empezar en una isla.
- [x] "Zonas": granjas, territorios y radios del juego dibujados en el mapa. (ADR 0038)
- [x] "Marcar varias": elegir estructuras con un recuadro y ponerles el mismo estado de una vez.
- [x] "Vistas guardadas": combinaciones de filtros con nombre. (ADR 0040)
- [x] "Ventana compañera" en la PC: tu posición y tu destino en una ventana siempre encima. (ADR 0039)
- [x] "Qué pico usar": qué saca cada pico y en cuánto tiempo. Y en "A qué altura minar", todos los minerales a la vez.
- [ ] Publicar la web con una versión que entienda los enlaces.
- [ ] Probar la cama con un mundo de verdad que tenga una puesta.
- [ ] Probar la ventana compañera con el juego abierto: que se quede encima y que se pueda leer dónde estás.

**Terminado cuando:** un enlace mandado desde la PC abre el mismo lugar en un iPhone y en un teléfono Android.

## Pendientes del motor

- [x] Bedrock 26.70: la generación 26.60 sirve también para ella, comparada con Chunkbase el 2026-12-24 (`engine/UPSTREAM.md`).
- [ ] Copiar el motor cuando upstream agregue la 26.70 por su nombre (revisado el 2026-12-22: sigue en 26.60).
- [x] Seeds de texto (hash como lo hace Bedrock desde 1.18.30). (ADR 0008)
- [x] Altura (Y) donde sale del RNG: trial chambers y portal del End de las fortalezas. Lo demás depende del terreno.
- [x] Fortalezas en cualquier zona (junto a aldeas y por cuadrícula), comparadas contra Chunkbase.
