// ¿Está la letra del sistema muy grande? (components/text-scale.js)

import { useTextScale } from '../../components/text-scale.js';

/** Desde aquí, las palabras de la barra rápida ya no caben en cuatro columnas. Android va de 85 % a 200 %. */
const BIG = 140;

/** @param {number} percent  a cuánto sale la letra; 100 es lo normal */
export const isBigText = (percent) => percent >= BIG;

/** true con la letra muy grande. Cambia sola si se cambia con la app abierta. */
export const useBigText = () => isBigText(Math.round(useTextScale() * 100));
