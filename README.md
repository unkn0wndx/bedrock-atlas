# Bedrock Atlas

App de escritorio (Windows) para llevar tus mundos de **Minecraft Bedrock**, de PC o de Xbox:

- Ver el mapa de la seed: biomas y estructuras por dimensión.
- Marcar cada estructura como **encontrada**, **completada**, **no existe** o **movida** (con su posición real), porque las predicciones a veces fallan.
- Poner tus propios marcadores (base, cofres, portales, granjas) con notas y lo que guardas ahí, y buscarlos.
- Respaldos automáticos de todo eso a una carpeta de OneDrive, más capturas de cómo se veía el mapa.

Todo es local: no hay cuentas ni servidores.

## Estado

| Fase | Qué incluye | Estado |
|---|---|---|
| 0. Motor | Motor de Bedrock compilado a WebAssembly, API en JS, pruebas comparadas contra Chunkbase | ✅ Listo |
| 0. Diseño | Prototipo navegable y sistema de diseño en [`docs/design/`](docs/design/) | ✅ Listo |
| 1. App base | Electron + SQLite, lista de mundos, importar de la PC, mapa con estructuras, herramientas | ✅ Listo |
| 2. Verificación | Estados de estructuras, correcciones, marcadores, búsqueda | ✅ Listo (falta probar las herramientas en el juego) |
| 3. Respaldos | Respaldo automático a OneDrive, restaurar, exportar mundo, capturas del mapa | ✅ Listo |
| 4. Actualizaciones | Instalador y actualización automática desde GitHub Releases | ✅ Listo (falta decidir dónde publicar las versiones, ver [`docs/release.md`](docs/release.md)) |
| 5. Teléfono | Misma app como web instalable o Capacitor, sincronizada por la carpeta de OneDrive | Idea |

El detalle de cada fase está en [`docs/roadmap.md`](docs/roadmap.md).

## Cómo correrlo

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

Para recompilar el motor necesitas Emscripten: ver [`docs/engine-update.md`](docs/engine-update.md).

Para publicar una versión (sube la versión, crea el tag `v*` y GitHub Actions arma el instalador): ver [`docs/release.md`](docs/release.md).

## Documentación

- [`AGENTS.md`](AGENTS.md): guía para quien retome el trabajo (personas o agentes).
- [`docs/architecture.md`](docs/architecture.md): capas, modelo de datos, respaldos y sincronización.
- [`docs/engine-update.md`](docs/engine-update.md): cómo actualizar el motor cuando sale una versión nueva de Bedrock.
- [`docs/decisions/`](docs/decisions/): decisiones importantes y por qué se tomaron.

## Créditos

El mapa usa [cubiomes-bedrock](https://github.com/FragrantResult186/cubiomes-bedrock), un fork para Bedrock de [cubiomes](https://github.com/Cubitect/cubiomes) (licencia MIT). Ver [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Este proyecto no es oficial ni está afiliado a Mojang o Microsoft.
