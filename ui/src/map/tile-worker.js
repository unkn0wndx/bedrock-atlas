// Web Worker del mapa: carga el motor (WASM) y atiende pedidos de cuadros,
// estructuras, spawn y revisión de marcas. También descomprime y pinta los cuadros
// del mapa real, que no esperan al motor. Los píxeles vuelven como buffer
// transferible (sin copiarse).
//
// Mensaje de entrada: { id, op, args }. Respuesta: { id, ok: true, result } o
// { id, ok: false, error }. Toda la lógica está en tiles.mjs y real-tiles.mjs.
//
// En la web, el primer mensaje es { engine }: el motor ya compilado por la ventana (engine-client.mjs).

import { loadEngine } from '../../../engine/index.mjs';
import { createRealMapService } from './real-tiles.mjs';
import { createMapService } from './tiles.mjs';

/** Con este nombre, el worker espera el motor en lugar de cargarlo. */
const waits = self.name === 'atlas-mapa-web';
let hand;
const ready = (waits ? new Promise((resolve) => (hand = resolve)) : Promise.resolve())
  .then(loadEngine)
  .then((engine) => createMapService(engine));
const realMap = createRealMapService();

self.onmessage = async (event) => {
  if (waits && 'engine' in event.data) return hand(event.data.engine);
  const { id, op, args } = event.data ?? {};
  try {
    const service = realMap.has(op) ? realMap : await ready;
    const { result, transfer } = await service.handle(op, args ?? {});
    self.postMessage({ id, ok: true, result }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message ?? err) });
  }
};
