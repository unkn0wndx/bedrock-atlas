// Preload de la ventana. Corre en sandbox, por eso es CommonJS y solo usa contextBridge e ipcRenderer.
//
// Expone `window.atlas` con la forma de core/api/contract.mjs: `atlas.worlds.list()`, etc.
// La lista de métodos la da el proceso principal (sale de API_METHODS del contrato),
// así el contrato sigue siendo la única fuente. Cada método viaja por IPC al canal
// con su mismo nombre ('worlds.list').

const { contextBridge, ipcRenderer } = require('electron');

const methods = ipcRenderer.sendSync('atlas:methods');
const api = {};

for (const name of Array.isArray(methods) ? methods : []) {
  const [ns, fn] = name.split('.');
  if (!ns || !fn) continue;
  api[ns] ??= {};
  api[ns][fn] = async (...args) => {
    const res = await ipcRenderer.invoke(name, ...args);
    if (res && res.ok) return res.value;
    // El error llega como texto: así el mensaje se ve limpio, sin "Error invoking remote method".
    throw new Error(res?.error?.message || 'Algo falló en la app.');
  };
}

contextBridge.exposeInMainWorld('atlas', api);
