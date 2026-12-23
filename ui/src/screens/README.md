# Pantallas

El armazón (`App.jsx`) dibuja la barra lateral y envuelve cada pantalla en `<main>`. Una pantalla no dibuja otro `<main>`: su raíz ocupa todo el alto disponible (`height: 100%`) y maneja su propio scroll.

Props que recibe cada pantalla:

| Pantalla | Archivo | Props |
|---|---|---|
| Mapa | `MapScreen.jsx` | `{ world, settings, params, onNavigate, dataVersion }` |
| Herramientas | `ToolsScreen.jsx` | `{ world, params, onNavigate, dataVersion }` |
| Mis mundos | `WorldsScreen.jsx` | `{ worlds, currentWorldId, onOpenWorld, onNavigate, onWorldsChanged }` |
| Respaldos | `BackupsScreen.jsx` | `{ world, settings, onNavigate, onBackupsChanged, onDataRestored, dataVersion }` |
| Ajustes | `SettingsScreen.jsx` | `{ settings, onSettingsChanged, onNavigate }` |

- `world` es un `World` de `core/api/contract.mjs` (o `null` si todavía no hay mundos).
- `dataVersion` es un número que sube cuando una sincronización con otros dispositivos trajo cambios (ADR 0009): la pantalla vuelve a pedir sus datos sin vaciarse. Es opcional.
- `onNavigate(screen, params?)` cambia de pantalla: `'map' | 'worlds' | 'tools' | 'backups' | 'settings'`. La pantalla de destino recibe `params`; `params.worldId` cambia el mundo actual.
- Los datos se piden con `window.atlas` (ver el contrato). El motor y `core/tools` se importan directo.
