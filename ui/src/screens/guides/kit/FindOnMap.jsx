// "Buscar en mi mapa": abre "Lo más cercano" con una estructura o un bioma ya elegido. Sin un
// mundo abierto no sale: no hay mapa donde buscar.

import Icon from '../../../components/Icon.jsx';
import { placeNames } from './place-names.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * @typedef {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', want?: string }} MapPlace
 *   id: el nombre del motor (STRUCTURE_TYPES o BIOMES), nunca su número. want: lo que tiene que
 *   haber adentro (WANTS de map/inside.mjs)
 */

/**
 * Los botones de una tarjeta o un renglón, uno por lugar.
 * @param {{ places: MapPlace[], world: object|null, onFind: (place: MapPlace) => void, short?: boolean }} props
 *   short: el renglón ya dice el nombre, así que el botón solo dice "Buscar" (si hay uno solo). El
 *   lector de pantalla siempre lee el nombre completo.
 */
export default function FindOnMap({ places, world, onFind, short = false }) {
  if (!world) return null;
  const names = placeNames(places);
  return places.map((place, i) => (
    <button
      key={`${place.kind}|${place.id}|${place.dim}|${place.want ?? ''}`}
      type="button"
      className="btn btn-sm find-on-map"
      onClick={() => onFind(place)}
      aria-label={t('Buscar en mi mapa: {name}', { name: names[i] })}
    >
      <Icon name="search" size={16} />
      {short && places.length === 1 ? t('Buscar') : names[i]}
    </button>
  ));
}
