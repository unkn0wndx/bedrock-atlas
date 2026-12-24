# 0005. La UI se carga con el protocolo app:// y hay una API en memoria de respaldo

Fecha: 2026-12-22. Estado: aceptada.

## Contexto

En producción la UI se carga desde `dist-ui/`. Con `file://` el navegador no da un origen real: `fetch`, los workers de módulo y el WASM del motor fallan o necesitan excepciones. Además, la UI se desarrolla en paralelo con los servicios de escritorio y necesita una API completa para funcionar sin ellos.

## Decisión

- El proceso principal registra un protocolo propio, `app://atlas`, que sirve `dist-ui/` con los tipos MIME correctos (incluido `application/wasm`). La CSP de `ui/index.html` solo permite ese origen y, en desarrollo, el servidor de Vite.
- `window.atlas` lo arma el preload a partir de `API_METHODS` (`core/api/contract.mjs`), que le pide al proceso principal por `ipcRenderer.sendSync('atlas:start')`. El contrato es la única lista de métodos.
- Cada respuesta por IPC viaja como `{ ok, value | error }` y el preload vuelve a lanzar el error con un mensaje limpio.
- `ui/src/api/mock.js` implementa todo el contrato en memoria, sin DOM ni Node. Se usa en el navegador (desarrollo de la UI), en sus pruebas y, solo en desarrollo, si `platform/desktop/services.mjs` no se puede cargar. `ATLAS_MOCK=1` lo fuerza. Una app empaquetada nunca cae a la API en memoria: si los servicios fallan, falla con un error visible.
- `npm run smoke` abre la app en una ventana oculta con una carpeta de datos temporal, recorre las pantallas y falla ante cualquier error de consola. Desde el 2026-12-24 también agrega un mundo, espera a que el mapa se dibuje y guarda una marca (`app/electron/smoke.mjs`): sin mundos, un mapa roto pasaba sin que nadie lo viera.

### Agregado el 2026-12-24: menos confianza en la ventana

Por si algún día un fallo dejara correr código ajeno en la ventana:

- **La CSP va también como cabecera** de todo lo que sirve `app://` (`app/electron/csp.mjs`), sin formularios, `<base>` ni objetos. Al compilar se quita el `ws://localhost` de la recarga en vivo; una prueba revisa que la página y la cabecera digan lo mismo.
- **La ventana no elige rutas** (`app/electron/path-guard.mjs`). El proceso principal recuerda lo que se eligió en cada diálogo, y solo con eso se puede exportar, importar, mostrar un archivo o cambiar las carpetas de Ajustes. Lo recuerda mientras la app está abierta. Un método nuevo del contrato que reciba una ruta se agrega ahí.

## Consecuencias

- Al empaquetar (fase 4) hay que incluir `ui/src/api/mock.js` o quitar el respaldo en memoria del proceso principal.
- Cualquier método nuevo se agrega primero al contrato, luego a los servicios y a la API en memoria; la UI y el preload lo toman solos.

**Nota (2026-12-24):** la API en memoria se había separado de la de verdad: `marks.set` borraba la nota y la posición real que no venían, y aceptaba datos que las otras rechazan. Ahora valida con las mismas funciones de `core/db` (`mergeMark`, `parseMarker`, `parseWorldPatch`, `parseSettings`…), y `platform/contract.test.mjs` corre las mismas pruebas contra el escritorio, el teléfono y la memoria. Lo que las tres deben cumplir se prueba ahí; lo propio de cada una, junto a ella.
