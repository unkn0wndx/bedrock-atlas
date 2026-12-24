// "Buscar en mi mapa": abre "Lo más cercano" con una estructura o un bioma ya elegido. Sin un
// mundo abierto no sale: no hay mapa donde buscar.

import Icon from '../../../components/Icon.jsx';
import { targetLabel } from '../../../map/nearest-tool.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * @typedef {{ kind: 'structure'|'biome', id: string, dim: 'overworld'|'nether'|'end', want?: string }} MapPlace
 *   id: el nombre del motor (STRUCTURE_TYPES o BIOMES), nunca su número. want: lo que tiene que
 *   haber adentro (WANTS de map/inside.mjs)
 * @param {{ place: MapPlace, world: object|null, onFind: (place: MapPlace) => void }} props
 */
export default function FindOnMap({ place, world, onFind }) {
  if (!world) return null;
  const name = targetLabel(place);
  return (
    <button type="button" className="btn btn-sm find-on-map" onClick={() => onFind(place)} aria-label={t('Buscar en mi mapa: {name}', { name })}>
      <Icon name="search" size={16} />
      {name}
    </button>
  );
}
