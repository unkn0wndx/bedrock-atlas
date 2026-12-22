// Web Worker del mapa: carga el motor (WASM) y atiende pedidos de cuadros,
// estructuras, spawn y revisión de marcas. Los píxeles vuelven como buffer
// transferible (sin copiarse).
//
// Mensaje de entrada: { id, op, args }. Respuesta: { id, ok: true, result } o
// { id, ok: false, error }. Toda la lógica está en tiles.mjs.

import { loadEngine } from '../../../engine/index.mjs';
import { createMapService } from './tiles.mjs';

const ready = loadEngine().then((engine) => createMapService(engine));

self.onmessage = async (event) => {
  const { id, op, args } = event.data ?? {};
  try {
    const service = await ready;
    const { result, transfer } = service.handle(op, args ?? {});
    self.postMessage({ id, ok: true, result }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message ?? err) });
  }
};
