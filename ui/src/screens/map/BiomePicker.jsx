// "Resaltar un bioma" en el panel de filtros: el elegido se ve con su color y los demás se oscurecen.
// Mientras hay uno, se dice junto al botón "Filtros" (BiomeChip), y ahí mismo se quita.

import { useId, useMemo } from 'react';
import Select from '../../components/Select.jsx';
import { BIOMES, biomeLabel, drawnBiomes } from '../../map/biomes.mjs';
import { Icon } from '../../map/icons.jsx';
import { useEngineValue } from '../../map/use-structures.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/** Los de cueva no se ven en el mapa: su nombre lo dice. */
const nameOf = (id) => (BIOMES()[id]?.caveY === undefined ? biomeLabel(id) : t('{biome} (bajo tierra)', { biome: biomeLabel(id) }));

/**
 * @param {{
 *   client: import('../../map/engine-client.mjs').EngineClient|null,
 *   dim: 'overworld'|'nether'|'end',
 *   genVersion: string,
 *   value: string|null,
 *   onChange: (biome: string|null) => void,
 * }} props
 */
export default function BiomePicker({ client, dim, genVersion, value, onChange }) {
  const id = useId();
  const biomes = useMemo(() => drawnBiomes(dim, genVersion), [dim, genVersion]);
  const { value: colors } = useEngineValue(() => client?.call('biomeColors', { genVersion, biomes }, { priority: -40 }) ?? null, [client, genVersion, biomes]);
  const options = useMemo(
    () => biomes.map((b) => ({ value: b, label: nameOf(b), icon: <span className="map-biome-swatch map-biome-swatch-sm" style={{ background: colors?.[b] }} /> })),
    [biomes, colors],
  );
  return (
    <div className="map-filter-section">
      <h3 id={`${id}-title`} className="map-filter-title">
        {t('Resaltar un bioma')}
      </h3>
      <div className="map-tool-place">
        <Select aria-labelledby={`${id}-title`} options={options} value={value ?? ''} placeholder={t('Elige un bioma…')} onChange={onChange} />
        {value && (
          <button type="button" className="map-icon-btn" aria-label={t('Quitar el resaltado')} title={t('Quitar el resaltado')} onClick={() => onChange(null)}>
            <Icon name="close" size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

/** El bioma que se está resaltando. Tocarlo lo quita. */
export function BiomeChip({ biome, onClear }) {
  return (
    <button type="button" className="map-biome-chip" title={t('Quitar el resaltado')} onClick={onClear}>
      <span className="map-sr-only">{t('Quitar el resaltado')}: </span>
      {nameOf(biome)}
      <Icon name="close" size={14} />
    </button>
  );
}
