// Lo que se recuerda de la guía de granjas: cuál se está viendo, qué plano y qué ya se juntó. Lógica pura.

import { farmById, FARMS } from './data.mjs';
import { PLANS } from './plans.mjs';

/** La llave de un material de una granja: juntar tolvas para una no las junta para otra. */
export const haveKey = (farmId, materialId) => `${farmId}:${materialId}`;

const allKeys = () => new Set(FARMS().flatMap((f) => f.materials.map((m) => haveKey(f.id, m.id))));

/**
 * Lo guardado, sin lo que ya no existe o está dañado.
 * @param {unknown} saved
 * @returns {{ farm: import('./data.mjs').FarmId, plan: string, have: string[] }}
 */
export function cleanFarms(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const farm = farmById(s.farm)?.id ?? FARMS()[0].id;
  const plans = PLANS()[farm];
  const known = allKeys();
  return {
    farm,
    plan: plans.find((p) => p.id === s.plan)?.id ?? plans[0].id,
    have: Array.isArray(s.have) ? [...new Set(s.have.filter((k) => known.has(k)))] : [],
  };
}

/** Otra granja: empieza por su primer plano. */
export const pickFarm = (state, id) => cleanFarms({ ...state, farm: id, plan: null });

/** Con lo que se abre: `{ farm }`. */
export const openFarms = (state, params) => (farmById(params?.farm) ? pickFarm(state, params.farm) : state);

/** Los planos en orden, para pasar de uno a otro. `null` si no hay más. */
export function nextPlan(farmId, planId, step) {
  const plans = PLANS()[farmId];
  return plans[plans.findIndex((p) => p.id === planId) + step]?.id ?? null;
}
