# 0002 · App de escritorio local con Electron, SQLite y respaldos a OneDrive

Fecha: 2026-12-22 · Estado: aceptada

## Contexto

El usuario juega Bedrock en PC y Xbox. Quiere varios mundos, el mapa de la seed, marcar estructuras y guardar sus propios puntos. No necesita cuentas. Le importa mucho no perder sus marcas si pierde la computadora. No le interesa respaldar los mundos completos del juego (pesan de 1 a 2 GB cada uno), sino sus marcas y cómo se veía el mapa. Más adelante quiere usarlo también en el teléfono.

## Decisión

- **Electron** para la app de escritorio en Windows. Permite leer la carpeta de mundos del juego y escribir respaldos en el disco.
- **SQLite** como base local, un solo archivo.
- **Respaldos** de la base y de las capturas del mapa a una carpeta elegida, por defecto dentro de OneDrive.
- **Capas separadas** (`engine`, `core`, `ui`, `platform`) para poder llevar la misma app al teléfono sin reescribirla.
- **Actualizaciones** con electron-updater desde GitHub Releases.

## Alternativas descartadas

- **Sitio web con cuentas** (como MinecraftSearch o Feed The Mods): el usuario no quiere depender de un servicio, y para lectura de los mundos locales hace falta una app de escritorio.
- **Tauri**: más ligera, pero agrega Rust al proyecto y el usuario pidió Electron. Se puede reconsiderar si el tamaño del instalador molesta.

## Consecuencias

- El instalador sin firma muestra un aviso de SmartScreen la primera vez.
- La sincronización con el teléfono queda para la fase 5 y tendrá su propio ADR.
