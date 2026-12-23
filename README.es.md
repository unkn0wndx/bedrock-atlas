# Bedrock Atlas

Mapa de la semilla y bitácora para tus mundos de **Minecraft Bedrock**, juegues en PC, Xbox, PlayStation, Nintendo Switch o teléfono. Ves dónde caen las aldeas, templos, fortalezas y demás estructuras; anotas cuáles ya encontraste o completaste, pones marcadores en tu base, tus cofres y tus portales, y todo se respalda solo en OneDrive.

**[⬇ Descargar para Windows](https://github.com/unkn0wndx/bedrock-atlas/releases/latest)** · **[⬇ Descargar para Android](https://github.com/unkn0wndx/bedrock-atlas/releases/latest)** · [Todas las versiones](https://github.com/unkn0wndx/bedrock-atlas/releases)

![Mapa de un mundo con sus estructuras](docs/screenshots/mapa.png)

Todo pasa en tu PC y en tu teléfono: no hay cuentas, servidores ni anuncios, y la app nunca modifica los archivos del juego.

## Instalar

### En Windows

1. Entra a la [última versión](https://github.com/unkn0wndx/bedrock-atlas/releases/latest) y descarga `Bedrock-Atlas-Setup-<versión>.exe`.
2. Ábrelo. Como el instalador no está firmado, Windows puede mostrar "Windows protegió su PC": da clic en **Más información** → **Ejecutar de todas formas**.
3. Elige la carpeta (o deja la que viene) y listo. No pide permisos de administrador: se instala solo para tu usuario.

Después la app se **actualiza sola**: al abrir busca si hay una versión nueva, la descarga en segundo plano y la instala cuando la cierras (o desde Ajustes → Actualizaciones). Si la desinstalas, tus datos se quedan.

Requisitos: Windows 10 u 11 de 64 bits.

### En Android

1. En el teléfono, entra a la [última versión](https://github.com/unkn0wndx/bedrock-atlas/releases/latest) y descarga `Bedrock-Atlas-<versión>.apk`.
2. Ábrelo desde la descarga o desde la app Archivos. La primera vez, Android te pide permiso para instalar apps desde ahí: **Configuración** → activa **Permitir de esta fuente** y vuelve.
3. Toca **Instalar**. Como no viene de la Play Store, Play Protect puede preguntar: elige instalar de todos modos.

Para actualizar, descarga el APK de la versión nueva e instálalo encima: tus datos se quedan. La app del teléfono no se actualiza sola.

Requisitos: Android 8 o más nuevo, con Chrome (o Android System WebView) al día.

## Qué puedes hacer

### Ver el mapa de tu semilla

Biomas de la superficie, el Nether y el End, con las estructuras de cada dimensión: aldeas, templos, iglús, monumentos, mansiones, portales en ruinas, cámaras de desafío, ciudades antiguas, fortalezas, bastiones, ciudades del End y más. Cada tipo tiene su propio ícono en pixel art. Puedes moverte, acercarte, ir a unas coordenadas o buscar. En **Filtros** eliges qué tipos ver (uno por uno, con su ícono), tus marcadores, los chunks de slimes y una **cuadrícula con coordenadas**; el panel de la derecha cuenta cuántas hay de cada tipo en lo que ves.

### Llevar la cuenta de cada estructura

![Panel de una estructura con su estado](docs/screenshots/estructura.png)

Toca una estructura y márcala como **encontrada**, **completada**, **no existe** o **movida** (con su posición real), y escribe una nota. La leyenda del mapa sirve de filtro: por ejemplo, ver solo lo que te falta revisar.

### Tus propios marcadores

Tu base, cofres, portales y granjas, con notas y lo que guardas en cada lugar. Se buscan por texto y el mapa te lleva directo.

### Herramientas

![Atajo por el Nether dibujado en el mapa](docs/screenshots/herramientas.png)

En el mapa, con el botón de la llave o con clic derecho en un punto. Los puntos se eligen en el mapa, de tus marcadores o escribiendo X y Z.

- **Lo más cercano:** la aldea, el bioma de cerezos o lo que busques, desde donde quieras, con la distancia y hacia dónde caminar.
- **Estoy aquí:** escribe tu X y tu Z, elige a dónde vas y te dice cuánto falta y hacia dónde. "Morí aquí" guarda el lugar para volver por tus cosas.
- **Revisar mis portales:** con cuál conecta cada uno de ida y de vuelta, cuáles están cruzados y dónde poner el que falta.
- **Atajo por el Nether:** de un punto a otro, te dice dónde poner cada portal, dónde sales y cuántos bloques te ahorras. Puedes guardar los portales como marcadores.
- **Chunks de slimes:** el más cercano a un punto, y todos los de la zona en los filtros del mapa.
- **Medir distancia** entre varios puntos.

### Respaldos en OneDrive

![Pantalla de respaldos](docs/screenshots/respaldos.png)

Un respaldo diario y al cerrar, a la carpeta que elijas (por defecto OneDrive), con las últimas 30 copias. Si cambias de PC, instalas la app, eliges la misma carpeta y restauras. También puedes **exportar un mundo** a un archivo `.atlas.json` y unirlo en otra PC sin borrar nada.

### En el teléfono, con lo mismo que en la PC

La app de Android tiene el mismo mapa, los estados de las estructuras, los marcadores y las herramientas. Para tener lo mismo en los dos, elige en Ajustes → Sincronización la misma carpeta de tu nube (Google Drive, OneDrive u otra) en la PC y en el teléfono, con tu cuenta de siempre: se pasan los mundos, los marcadores y las estructuras revisadas, también lo que borras.

### Tus mundos, juegues donde juegues

- **En la PC:** la app encuentra tus mundos y lee su nombre, semilla y versión (solo lectura).
- **En consola o teléfono:** escribes la semilla (Editar mundo → Juego → Semilla) y la versión. Si creaste el mundo con una semilla de texto, la app la convierte al número que usa el juego.
- **El mapa de tu mundo de la PC en el teléfono:** escribe ahí su semilla, que está en su tarjeta con un botón para copiarla, o tráelo con la sincronización, con todo lo que anotaste.

En el menú **Más** de cada mundo puedes corregir el nombre, dónde lo juegas y la versión, o borrarlo de la app (el mundo del juego no se toca).

Cada mundo queda fijado a la versión de generación con la que se calcula su mapa: actualizar la app o el juego no te cambia el mapa sin avisar.

## Qué tan confiable es el mapa

El motor es [cubiomes-bedrock](https://github.com/FragrantResult186/cubiomes-bedrock). Lo comparamos contra Chunkbase en Bedrock 1.21.120 – 1.21.132 y coincide en biomas, spawn, aldeas, monumentos, cámaras de desafío, fortalezas, fortalezas del Nether y bastiones.

- Pirámides, templos de la selva y mansiones a veces se marcan donde no aparecen, porque dependen de la altura del terreno. Para eso está el estado **no existe**.
- Geodas, lagos de lava y barrancos son poco confiables y vienen apagados.
- Bedrock 26.70 (cuevas de hielo) todavía no está soportado: la versión más nueva del motor es 26.60.

## Estado del proyecto

| Fase | Qué incluye | Estado |
|---|---|---|
| 0. Motor | Motor de Bedrock compilado a WebAssembly, API en JS, pruebas comparadas contra Chunkbase | ✅ Listo |
| 0. Diseño | Prototipo navegable y sistema de diseño en [`docs/design/`](docs/design/) | ✅ Listo |
| 1. App base | Electron + SQLite, lista de mundos, importar de la PC, mapa con estructuras, herramientas | ✅ Listo |
| 2. Verificación | Estados de estructuras, correcciones, marcadores, búsqueda | ✅ Listo (falta probar las herramientas en el juego) |
| 3. Respaldos | Respaldo automático a OneDrive, restaurar, exportar mundo, capturas del mapa | ✅ Listo |
| 4. Actualizaciones | Instalador y actualización automática desde GitHub Releases | ✅ Listo |
| 5. Teléfono | App de Android sincronizada con la PC por una carpeta de tu nube | En camino |

El detalle de cada fase está en [`docs/roadmap.md`](docs/roadmap.md).

## Para programar

Requisitos: Node 24 o más nuevo (el mismo que trae Electron 45).

```powershell
npm install
npm start             # compila la interfaz y abre la app
npm run dev           # la app con recarga en vivo mientras programas
npm test              # todas las pruebas (no necesita compilar: engine/dist ya viene en el repo)
npm run smoke         # abre la app oculta con datos temporales y revisa las cinco pantallas
npm run dist          # instalador de Windows en release/ (no publica nada)
npm run probe -- --seed=-899768065723880815 --game=1.21.132 --radius=1500
```

- Recompilar el motor (necesita Emscripten): [`docs/engine-update.md`](docs/engine-update.md).
- Publicar una versión (tag `v*` → GitHub Actions arma el instalador y el APK): [`docs/release.md`](docs/release.md).
- App de Android (compilar, probar en el emulador, sincronización): [`docs/android.md`](docs/android.md).
- [`AGENTS.md`](AGENTS.md): guía para quien retome el trabajo.
- [`docs/architecture.md`](docs/architecture.md): capas, modelo de datos, respaldos y sincronización.
- [`docs/decisions/`](docs/decisions/): decisiones importantes y por qué se tomaron.

## Créditos

El mapa usa [cubiomes-bedrock](https://github.com/FragrantResult186/cubiomes-bedrock), un fork para Bedrock de [cubiomes](https://github.com/Cubitect/cubiomes) (licencia MIT). Ver [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Este proyecto no es oficial ni está afiliado a Mojang o Microsoft. Minecraft es una marca de Mojang AB.
