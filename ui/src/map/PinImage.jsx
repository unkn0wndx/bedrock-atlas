// El pin de una estructura como imagen (pin-sprites.mjs): en los botones del mapa, en las listas y en
// Inicio. Es más grande que el lugar que ocupa (`size`): lo que sobresale son el filo y la insignia.

import { GridImage } from './PixelImage.jsx';
import { addedBadge, movedBadge, photoBadge, pinGrid, pinOpacity, shipBadge, statusBadge } from './pin-sprites.mjs';

/** @param {{ look: import('./pin-sprites.mjs').PinLook, size?: number }} props */
export function PinImage({ look, size = 32 }) {
  const opacity = pinOpacity(look);
  return <GridImage grid={pinGrid(look)} size={size} opacity={opacity < 1 ? opacity : undefined} className="pin-image" />;
}

const badges = new Map();
const badgeOf = (id, draw) => {
  if (!badges.has(id)) badges.set(id, draw());
  return badges.get(id);
};

/** El cuadrito de un estado: el mismo que lleva el pin en la esquina. cell: cuánto mide cada pixel suyo. */
export function StatusBadge({ status, size = 13, cell, className }) {
  return <GridImage grid={badgeOf(status, () => statusBadge(status))} size={size} cell={cell} className={className} />;
}

/** La marca de una estructura que agregaste. */
export function AddedBadge() {
  return <GridImage grid={badgeOf('added', addedBadge)} size={13} />;
}

/** La marca de una que está en otro lugar. */
export function MovedBadge() {
  return <GridImage grid={badgeOf('moved', movedBadge)} size={13} />;
}

/** La marca de lo que tiene fotos. small: para una ficha chica. */
export function PhotoBadge({ small = false, className }) {
  return <GridImage grid={badgeOf(small ? 'photo-small' : 'photo', () => photoBadge(small))} size={small ? 9 : 13} className={className} />;
}

/** La marca de una ciudad con barco. */
export function ShipBadge() {
  return <GridImage grid={badgeOf('ship', shipBadge)} size={13} />;
}
