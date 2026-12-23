# Bedrock Atlas

Mapa de la seed y bitácora para tus mundos de **Minecraft Bedrock**, de PC o de Xbox. Ves dónde caen las aldeas, templos, fortalezas y demás estructuras; anotas cuáles ya encontraste o completaste, pones marcadores en tu base, tus cofres y tus portales, y todo se respalda solo en OneDrive.

**[⬇ Descargar para Windows](https://github.com/unkn0wndx/bedrock-atlas/releases/latest)** · [Todas las versiones](https://github.com/unkn0wndx/bedrock-atlas/releases)

![Mapa de un mundo con sus estructuras](docs/screenshots/mapa.png)

Todo pasa en tu PC: no hay cuentas, servidores ni anuncios, y la app nunca modifica los archivos del juego.

## Instalar

1. Entra a la [última versión](https://github.com/unkn0wndx/bedrock-atlas/releases/latest) y descarga `Bedrock-Atlas-Setup-<versión>.exe`.
2. Ábrelo. Como el instalador no está firmado, Windows puede mostrar "Windows protegió su PC": da clic en **Más información** → **Ejecutar de todas formas**.
3. Elige la carpeta (o deja la que viene) y listo. No pide permisos de administrador: se instala solo para tu usuario.

Después la app se **actualiza sola**: al abrir busca si hay una versión nueva, la descarga en segundo plano y la instala cuando la cierras (o desde Ajustes → Actualizaciones). Si la desinstalas, tus datos se quedan.

Requisitos: Windows 10 u 11 de 64 bits.

## Qué puedes hacer

### Ver el mapa de tu seed

Biomas de la superficie, el Nether y el End, con las estructuras de cada dimensión: aldeas, templos, iglús, monumentos, mansiones, portales en ruinas, cámaras de desafío, ciudades antiguas, fortalezas, bastiones, ciudades del End y más. Cada tipo tiene su propio ícono en pixel art. Puedes moverte, acercarte, ir a unas coordenadas o buscar. En **Filtros** eliges qué tipos ver (uno por uno, con su ícono), tus marcadores, los chunks de slimes y una **cuadrícula con coordenadas**; el panel de la derecha cuenta cuántas hay de cada tipo en lo que ves.

### Llevar la cuenta de cada estructura

![Panel de una estructura con su estado](docs/screenshots/estructura.png)

Toca una estructura y márcala como **encontrada**, **completada**, **no existe** o **movida** (con su posición real), y escribe una nota. La leyenda del mapa sirve de filtro: por ejemplo, ver solo lo que te falta revisar.

### Tus propios marcadores

Tu base, cofres, portales y granjas, con notas y lo que guardas en cada lugar. Se buscan por texto y el mapa te lleva directo.

### Herramientas

![Atajo por el Nether y chunks de slimes](docs/screenshots/herramientas.png)

- **Atajo por el Nether:** de un punto a otro, te dice dónde poner cada portal, dónde sales y cuántos bloques te ahorras.
- **Chunks de slimes:** dónde pueden aparecer slimes (también en los filtros del mapa).

### Respaldos en OneDrive

![Pantalla de respaldos](docs/screenshots/respaldos.png)

Un respaldo diario y al cerrar, a la carpeta que elijas (por defecto OneDrive), con las últimas 30 copias. Si cambias de PC, instalas la app, eliges la misma carpeta y restauras. También puedes **exportar un mundo** a un archivo `.atlas.json` y unirlo en otra PC sin borrar nada.

### Mundos de PC y de Xbox

- **PC:** la app encuentra tus mundos y lee su nombre, seed y versión (solo lectura).
- **Xbox:** escribes la seed (Configuración del mundo → Semilla) y la versión. Si creaste el mundo con una seed de texto, la app la convierte al número que usa el juego.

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
| 5. Teléfono | App de Android sincronizada con la PC por una carpeta de OneDrive | En camino |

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
- Publicar una versión (tag `v*` → GitHub Actions arma el instalador): [`docs/release.md`](docs/release.md).
- [`AGENTS.md`](AGENTS.md): guía para quien retome el trabajo.
- [`docs/architecture.md`](docs/architecture.md): capas, modelo de datos, respaldos y sincronización.
- [`docs/decisions/`](docs/decisions/): decisiones importantes y por qué se tomaron.

## Créditos

El mapa usa [cubiomes-bedrock](https://github.com/FragrantResult186/cubiomes-bedrock), un fork para Bedrock de [cubiomes](https://github.com/Cubitect/cubiomes) (licencia MIT). Ver [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Este proyecto no es oficial ni está afiliado a Mojang o Microsoft. Minecraft es una marca de Mojang AB.
