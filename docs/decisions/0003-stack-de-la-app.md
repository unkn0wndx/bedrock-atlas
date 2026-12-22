# 0003. Stack de la app: Electron 45, Vite + React en JavaScript, SQLite integrado

Fecha: 2026-12-22. Estado: aceptada.

## Contexto

La fase 1 arranca la app de escritorio. El roadmap decía TypeScript y el plan de la arquitectura asumía un SQLite nativo. Antes de empezar revisamos qué traen las versiones actuales.

## Decisión

- **Electron 45** (trae Node 24.24 y SQLite 3.54).
- **SQLite con el módulo integrado `node:sqlite`** (`DatabaseSync`). Probado dentro de Electron 45 y en Node 24: tiene FTS5 y la función `backup()`. No hay módulos nativos que recompilar para cada versión de Electron, y las pruebas corren con el mismo código en Node.
- `core/db` recibe la conexión ya abierta (cualquier objeto con la forma de `DatabaseSync`). Así `core/` no importa nada de Node y en el teléfono se podrá usar otra implementación de SQLite con la misma forma.
- **Vite + React 19 en JavaScript (ESM) con JSDoc**, no TypeScript. Todo el repo ya es `.mjs` probado con `node:test`; agregar un paso de compilación de tipos ahora no paga. Los tipos viven en JSDoc (ver `core/api/contract.mjs`). Si más adelante hace falta, se puede activar `// @ts-check` por archivo.
- La UI habla con el proceso principal solo por `window.atlas` (contrato en `core/api/contract.mjs`), con `contextIsolation` y sin `nodeIntegration`. El motor y las herramientas de cálculo se importan directo en la UI.
- Fuentes empaquetadas con `@fontsource` para que la app funcione sin internet.

## Consecuencias

- `node:sqlite` todavía se marca como experimental en Node: las pruebas usan `--disable-warning=ExperimentalWarning`. Si su API cambia, el impacto queda dentro de `platform/desktop/`.
- Para el teléfono (fase 5) habrá que elegir un SQLite para ese entorno, que respete la misma forma.
