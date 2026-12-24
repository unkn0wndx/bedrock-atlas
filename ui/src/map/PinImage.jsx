// El pin de una estructura como imagen (pin-sprites.mjs): en los botones del mapa, en las listas y en
// Inicio. Es más grande que el lugar que ocupa (`size`): lo que sobresale son el filo y la insignia.

import { GridImage } from './PixelImage.jsx';
import { ORPHAN_OPACITY, pinGrid, shipBadge, statusBadge } from './pin-sprites.mjs';

/** @param {{ look: import('./pin-sprites.mjs').PinLook, size?: number }} props */
export function PinImage({ look, size = 32 }) {
  return <GridImage grid={pinGrid(look)} size={size} opacity={look.orphan ? ORPHAN_OPACITY : undefined} className="pin-image" />;
}

const badges = new Map();
const badgeOf = (id, draw) => {
  if (!badges.has(id)) badges.set(id, draw());
  return badges.get(id);
};

/** El cuadrito de un estado: el mismo que lleva el pin en la esquina. */
export function StatusBadge({ status, size = 13, className }) {
  return <GridImage grid={badgeOf(status, () => statusBadge(status))} size={size} className={className} />;
}

/** La marca de una ciudad con barco. */
export function ShipBadge() {
  return <GridImage grid={badgeOf('ship', shipBadge)} size={13} />;
}
