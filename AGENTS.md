# Guía para retomar el proyecto

Lee esto antes de cambiar algo. Si una regla de aquí choca con lo que te pidieron, pregunta.

## Qué es

App local, de escritorio y de teléfono, para mundos de Minecraft **Bedrock** de cualquier plataforma (PC, Xbox, PlayStation, Switch, teléfono): mapa de la seed, verificación de estructuras predichas, marcadores propios y respaldos. Visión y fases: [`README.es.md`](README.es.md) y [`docs/roadmap.md`](docs/roadmap.md).

## Mapa del repo

```
engine/                 Motor de generación (C → WebAssembly) y su API en JS
  vendor/cubiomes-bedrock/  Código del motor copiado tal cual de upstream. NO editar (ver UPSTREAM.md)
  src/bridge.c          Única capa en C escrita aquí: funciones eng_* que exporta el WASM
  index.mjs             API en JS. Todo el resto del proyecto usa SOLO esto
  dist/                 cubiomes.mjs + cubiomes.wasm compilados (se suben al repo a propósito)
  build.mjs             Compila con Emscripten
  test/                 Pruebas (node:test), fixtures comparadas contra Chunkbase, probe.mjs
core/                   Dominio sin dependencias de plataforma (corre igual en escritorio y teléfono)
  api/contract.mjs      Contrato entre la UI (window.atlas) y los servicios. Cámbialo aquí primero
  api/releases.mjs      La última versión publicada y sus enlaces (ADR 0035)
  db/                   Esquema, migraciones y repositorios de SQLite (reciben la conexión ya abierta)
  backup/               Nombres, rotación y horario de los respaldos (lógica pura)
  sync/                 Sincronización: formato del archivo de cada dispositivo y cómo se une (ADR 0009 y 0014), y Google Drive (ADR 0019)
    port-sync.mjs       Cuándo y cómo se sincroniza con la carpeta del teléfono y, en los dos lados, con Google Drive
    real-map-sync.mjs   Pasa los archivos de los mapas reales, de a uno (ADR 0031)
    photo-sync.mjs      Pasa las fotos de los marcadores y las estructuras, de a una (ADR 0036)
  real-map/             El mapa real de un mundo hecho a mano: lee la base LevelDB del juego, arma los cuadros, los pinta y revisa el formato (ADR 0031)
  photos/               Las fotos de los marcadores y las estructuras: qué se acepta, su id y dónde se guardan (ADR 0036 y 0042)
  share/link.mjs        Los enlaces para compartir un mapa o un lugar (ADR 0032)
  zones/area.mjs        Las zonas: revisar el área de un marcador, armarla, moverle esquinas y medirla (ADR 0038)
  tools/                Coordenadas, listas pegadas, viajes, rutas, atajo por el Nether, revisión de portales, slimes, lo más cercano y dónde hacer la base (ver docs/tools.md)
  guide/                Lo que explica la Guía: una ficha por función (features.mjs) y las teclas y gestos (controls.mjs) (ADR 0020)
  guides/               Las guías del juego: lista (registry.mjs), datos y cuentas de cada una en su carpeta
  i18n/                 Los textos en cada idioma: t(), tn(), perLanguage() y un diccionario por idioma (ADR 0021)
  worlds/leveldat.mjs   Lector de level.dat (NBT little-endian) → nombre, seed, versión
  worlds/player.mjs     Dónde quedó el jugador y su cama, en la base de un mundo de la PC (ADR 0033)
  worlds/game-version.mjs  Numeración de las versiones del juego ("1.26.60" y "26.60" son la misma); también la usa engine/index.mjs
app/electron/           Proceso principal, preload (expone window.atlas) y lanzador de desarrollo
  quit.mjs              Cierre: espera el respaldo y deja volver a abrir la app mientras tanto
  recover-database.mjs  Pregunta qué hacer si atlas.db está dañada (ADR 0015)
  lifecycle.mjs         Lo que corre solo: respaldo al cerrar, sincronización, respaldos y búsqueda de versiones
  updater.mjs           Actualizaciones con electron-updater (ADR 0007)
  companion.mjs         La ventana compañera: abrirla, su lugar, tamaño y opacidad (ADR 0039)
  path-guard.mjs        La ventana solo puede usar archivos y carpetas que se eligieron en un diálogo
  csp.mjs, zoom.mjs     Qué puede cargar la ventana; Ctrl +, Ctrl - y Ctrl 0
  smoke.mjs             La prueba de humo: pantallas, mapa, una marca y el tamaño de la app
app/mobile/             Entrada del teléfono: window.atlas sobre un Worker, botón Atrás, Vite y comandos android:*
app/web/                Versión web instalable, para el iPhone (docs/web.md): entrada, archivos, service worker y servidor de prueba
app/android/            Proyecto nativo de Android (Capacitor). Sus carpetas build/ no se suben
capacitor.config.json   Id, nombre y carpeta de la UI del teléfono (dist-android/)
ui/                     Interfaz en React (Vite). Solo usa window.atlas, el motor y core/tools
  src/App.jsx           Barra lateral y cambio de pantalla
  src/api/              Cliente de window.atlas, la API en memoria (mock.js) y qué puede cada plataforma (capabilities.js)
  src/map/              Mapa: cuadros de biomas en un worker, caché, capas y cálculos de la vista
  src/companion/        La ventana compañera, sin el mapa ni el motor (ADR 0039)
  src/screens/          Una pantalla por archivo (props en src/screens/README.md) y sus partes
    home/, guide/       Las partes de Inicio y de la Guía; guides/, las pantallas de las guías del juego; seeds/, el buscador de semillas
  src/styles/tokens.css Colores y tipos del diseño (tema oscuro y claro)
platform/
  contract.test.mjs     Las mismas pruebas del contrato contra el escritorio, el teléfono, la web y la API en memoria
  desktop/              Adaptadores de Node/Electron
    services.mjs        Implementa el contrato: abre la base, respaldos, mundos de la PC
    bedrock-worlds.mjs  Busca los mundos de Bedrock en esta PC (solo lectura)
    local-player.mjs    Dónde quedó el jugador: revisa las fechas y solo lee la base si cambió (ADR 0033 y 0039)
    real-map/           Lee la copia de un mundo con varios hilos, también un .mcworld, y guarda su mapa real (ADR 0031)
    photo-store.mjs     Los archivos de las fotos; backup-photos.mjs, su copia junto a los respaldos (ADR 0036)
    folders.mjs         Dónde no se puede escribir: la carpeta del juego
    recovery.mjs        Busca el último respaldo sano y aparta la base dañada sin borrarla
    sync-folder.mjs     Id del dispositivo y archivos de la carpeta de sincronización
    google-auth.mjs     El permiso de Google en el navegador y dónde se guarda, cifrado
  mobile/               Adaptadores del teléfono (ADR 0010)
    services.mjs        Implementa el contrato sobre core/db; lo que no hay falla con un mensaje en español
    sqlite.mjs          sqlite-wasm en OPFS con la forma de node:sqlite
    real-map-store.mjs  Los archivos de los mapas reales, en OPFS
    photo-store.mjs     Los archivos de las fotos, en OPFS
    updates.mjs         Busca si hay una versión nueva, una vez al día, y avisa (ADR 0035)
    sqlite-patch.mjs    Corrige sqlite-wasm al compilar: si el sistema cierra el archivo, da un error que se entiende
    data-worker.mjs     Lo que hace el Worker de los datos: abre la base y responde cada método
    db-worker.mjs       La entrada de ese Worker en Android
    host.mjs            El Worker le pide a la ventana leer y escribir en la carpeta y el acceso a Google (plugins de Android)
  web/                  Lo propio de la web: su Worker y el almacenamiento del navegador (ADR 0028)
README.md               Presentación en inglés; README.es.md, README.pt-BR.md y README.fr.md son sus traducciones (regla 8)
site/                   Página pública en inglés y español, con la política de privacidad. La publica .github/workflows/pages.yml
scripts/
  i18n.mjs              Qué texto falta traducir; ordena los diccionarios (`npm run i18n`)
  loot-tables.mjs       Lee las tablas de botín oficiales y escribe core/guides/loot/tables.mjs (docs/guides/loot.md)
  google-client.mjs     Pone las credenciales de Google al armar el instalador en GitHub Actions (docs/release.md)
  release-check.mjs     Revisa la app armada y los archivos de una versión antes de publicarla
  android-signing-setup.ps1  Crea la llave de firma del APK y sube los secretos (se corre una vez; docs/release.md)
docs/
  architecture.md       Capas, modelo de datos, respaldos, sincronización
  engine-update.md      Procedimiento para actualizar el motor
  tools.md              Las herramientas del mapa: qué calculan y de dónde salen los datos
  guides/               De dónde salió cada dato de las guías del juego, una por guía
  roadmap.md            Fases y criterios de "terminado"
  release.md            Instalador, actualizaciones y cómo publicar una versión
  release-notes/        Las notas de cada versión, desde la 0.16.0
  android.md            App de Android: compilar, probar, datos y lo que falta (sincronización, APK en CI)
  web.md                Versión web: probarla en un iPhone, publicarla y lo que falta
  decisions/            Registro de decisiones (ADR). Agrega uno por cada decisión grande
  design/               Pantallas del prototipo (canvas/) y guía de estilo
```

## Comandos

```powershell
npm test                     # todas las pruebas; siempre antes de hacer commit
npm run smoke                # la app real, oculta y con datos temporales; también antes de commit si tocas la UI o Electron
npm run i18n                 # qué texto no pasa por t() o no está traducido; -- --missing en lo saca, -- --merge en archivo.json lo agrega, -- --fix ordena
npm run dev                  # la app con Vite y recarga en vivo (ATLAS_MOCK=1 usa datos de ejemplo en memoria)
npm start                    # compila la UI y abre la app como la usará el usuario
npm run dist                 # instalador de Windows en release/; publicar una versión: tag v* (docs/release.md)
npm run build:engine         # requiere Emscripten activo (docs/engine-update.md)
npm run probe -- --seed=<seed> --game=<versión del juego> [--dim=nether] [--radius=1500] [--png=out.png]
npm run build:web            # la versión web en dist-web/; npm run serve:web la sirve como GitHub Pages (docs/web.md)
npm run android:run          # compila la UI del teléfono, arma el APK y lo abre en el emulador o teléfono (docs/android.md)
```

## Reglas del proyecto

1. **Capas separadas.** `engine/` y `core/` (dominio y datos) no pueden importar nada de Electron, del DOM ni de Node fuera de lo indispensable. Así la misma lógica corre en escritorio, web y teléfono. Lo específico de cada plataforma va en adaptadores.
2. **Seeds de 64 bits.** Guárdalas como texto y conviértelas con `toSeed()` (BigInt). Nunca como `Number`: pierde precisión.
3. **No guardes ids del motor.** Los ids de versión y de tipo de estructura son enums de C que cambian entre versiones del motor. En la base de datos guarda los nombres (`"1.21.60"`, `"village"`).
4. **Versión fijada por mundo.** Cada mundo guarda la versión de generación con la que se calcula su mapa. Actualizar la app o el juego no debe cambiar el mapa de un mundo existente sin que el usuario lo pida.
5. **Las correcciones del usuario son sagradas.** Un estado, una foto o una corrección de estructura se identifica por `(mundo, dimensión, tipo, x, z predichos)`. Si una actualización del motor mueve una predicción, la marca vieja no se borra: se muestra como "huérfana" para que el usuario decida. Las estructuras que agregó el usuario (`added`, ADR 0037) no dependen del motor: nunca son huérfanas.
6. **`engine/vendor/` no se edita.** Si el motor necesita un cambio, va en `bridge.c` o en flags de `build.mjs`. Si de verdad hay que parchear vendor, documenta el parche en `engine/UPSTREAM.md`.
7. **Pruebas.** Todo cambio en `engine/` debe pasar `npm run test:engine`. Si cambian posiciones de las fixtures, no actualices el número para que pase: compara contra Chunkbase primero (docs/engine-update.md).
8. **Idioma.** Los textos de la interfaz se escriben en español latinoamericano dentro del código y pasan por `t()`; en el mismo cambio van sus traducciones a inglés, portugués de Brasil y francés, con los nombres oficiales del juego (`core/i18n/`, ADR 0021). Frases completas, nunca armadas por partes. `core/i18n/coverage.test.mjs` falla si falta algo. La documentación va en español latinoamericano. La excepción es el README: `README.md` va en inglés, con traducciones en `README.es.md`, `README.pt-BR.md` y `README.fr.md`. Llevan las mismas secciones en el mismo orden (para programar, la de portugués y la de francés mandan a la de inglés) y se actualizan juntas, en el mismo cambio. Las notas de cada versión (`docs/release-notes/`) van en inglés, con un resumen y la guía de instalación en los otros idiomas de la app. La página (`site/`) va en inglés y español; si la app guarda, lee o manda algo distinto, se corrige también su política de privacidad. Nombres de código en inglés. En la interfaz se dice "semilla", como en el juego, y nada da por hecho en qué plataforma se juega.
9. **Commits.** Mensajes cortos en español, en imperativo ("Agrega respaldo automático"). Sin líneas de coautoría generadas por herramientas ni menciones a asistentes de IA en commits, código o documentación.
10. **Decisiones.** Si cambias algo de la arquitectura, agrega un ADR en `docs/decisions/` con el contexto y el porqué.
11. **La Guía va al día.** Toda función nueva o cambiada actualiza su ficha en `core/guide/features.mjs` en el mismo cambio: pasos, nombres de los botones, situaciones y a dónde lleva "Probar". `ui/src/screens/guide/coverage.test.mjs` falla si algo no tiene ficha y dice cuál. Las guías del juego (`core/guides/`) se revisan con cada versión nueva de Minecraft: qué cambió, desde qué versión y de dónde salió el dato (ADR 0020).

## Lo que sabemos del motor

- Coincide con Chunkbase (Bedrock 1.21.120 - 1.21.132) en biomas, aldeas, monumentos, trial chambers, spawn, fortalezas y bastiones (revisado el 2026-12-22).
- Su generación más nueva es la 26.60 y sirve también para Bedrock 26.70 (las cuevas de hielo ya vienen en ella; en el juego eran un experimento en la 26.60 y son normales desde la 26.70). Comparada con Chunkbase 26.70 el 2026-12-24: cuevas de hielo, aldeas, iglús y cámaras de desafío coinciden; en ciudades antiguas y campamentos faltan alrededor de 1 de cada 28, y el motor marca además unas pocas que Chunkbase no da, sin explicar (números en `engine/UPSTREAM.md`). Hasta qué versión del juego sirve cada generación está en `gameUpTo()` (`ui/src/api/generations.js`).
- Algunas estructuras pueden marcarse donde no existen (pirámides, templos de selva, mansiones dependen de la altura del terreno, que el motor solo aproxima). Por eso existe la verificación manual.
- El bioma cambia con la altura desde la 1.18: a Y 64, dentro de una montaña sale el de la cueva. El mapa y las búsquedas de la superficie leen Y 256 (`SURFACE_Y`).
- Geodas, lagos de lava y barrancos se pueden calcular, pero son poco confiables: la app no debe mostrarlos por defecto.
- Fortalezas del Overworld (strongholds): Bedrock pone 3 junto a aldeas (en espiral desde unos 640-880 bloques del origen) y además una por celda de 200×200 chunks con 25 % de probabilidad, en los 100×100 chunks del centro de la celda (nunca a menos de 800 bloques de los ejes). `structures('stronghold', área)` y `strongholds(área)` dan las dos; `source` dice cuál es. Las dos clases coinciden con Chunkbase en posición (seeds -899768065723880815 y 4242, revisado el 2026-12-22; están en las fixtures como lista exacta). Antes el motor daba una cuarta fortaleza "de aldea" que no existe; ya no.
- Altura (Y): `structureY()` solo la da donde sale del RNG y no del terreno: trial chambers (pieza inicial, de -40 a -20) y el portal del End de las fortalezas. Sin comparar contra el juego. La del portal coincide con la que da Chunkbase en su ficha ("End Portal") en seis fortalezas; la Y principal de esa ficha es otra, la de la escalera de entrada, y por eso la app no muestra la Y de las fortalezas. Lo de la superficie (aldeas, templos, etc.) depende del terreno, que el motor solo aproxima.
- Qué hay adentro (`structureDetails()`, desde la generación 1.18; ADR 0024, revisado el 2026-12-24). Coincide con Chunkbase: barco de las ciudades del End (1 diferencia en unas 200), aldeas de zombis, edificios y cofres del herrero de armas, sótano de los iglús, ojos del portal y tipo de bastión. Los generadores de blazes coincidieron con un mundo guardado (7 de 7, 2026-12-29). Sin comparar, porque Chunkbase no lo da: verrugas de las fortalezas del Nether, armeros y herreros de herramientas. El cofre secreto de los campamentos no coincide: no se expone.
- Mazmorras (`dungeons()`, desde la generación 1.18; ADR 0043, revisado el 2026-12-29): son posibles, no seguras. Contra un mundo guardado de la 1.20 existían 129 de 180, y el motor encontró 129 de las 434 que había. Tardan entre 1.2 y 1.9 ms por chunk: nunca se piden de un área grande. Las arañas de cueva de las minas no se calculan.
- Seeds de texto: Bedrock (desde 1.18.30) las convierte como Java, con `String.hashCode()`. Se hace en `core/worlds/seed.mjs` (ADR 0008); `toSeed()` sigue aceptando solo números.

## Dónde están los mundos de Bedrock en Windows

`%APPDATA%\Minecraft Bedrock\Users\<id>\games\com.mojang\minecraftWorlds\<carpeta>\`
con `levelname.txt` (nombre) y `level.dat` (NBT little-endian con cabecera de 8 bytes; `RandomSeed` es un long y `lastOpenedWithVersion` una lista de enteros). Las versiones viejas del juego usaban `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang\minecraftWorlds`. Solo se leen: la app nunca escribe en la carpeta del juego.

El terreno está en `db/`, una base LevelDB con compresión zlib. Lo que se sabe de ella y cómo se lee: `core/real-map/leveldb.mjs` y `chunks.mjs`. Medido el 2026-12-24 con cinco mundos: en uno normal, el 97 % de los biomas guardados coincide con el motor; en uno hecho a mano, el 3 %. Las alturas que guarda el juego no son confiables en los mundos convertidos de Java: se sacan de los bloques.

En consola y en el teléfono no hay acceso a esos archivos: el usuario escribe la semilla (Editar mundo → Juego → Semilla) y la versión. Dónde se juega es solo informativo: la misma semilla y versión dan el mismo mapa en todas (ADR 0016).

`lastOpenedWithVersion` puede traer la versión 26.60 como `[26, 60, …]` o `[1, 26, 60, …]`: no está confirmado cuál escribe el juego. `core/worlds/game-version.mjs` lee las dos como `26.60`. En la interfaz se dice "semilla", como en el juego; en el código, `seed`.
