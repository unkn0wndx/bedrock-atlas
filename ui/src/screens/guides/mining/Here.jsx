// Lo que sale a la altura de la línea, del mineral que mejor va al que peor. Va junto al dibujo.

import { keepFocus } from '../../../components/keep-focus.js';
import { PixelIcon } from '../../../map/icons.jsx';
import { yText } from '../../../../../core/guides/mining/advice.mjs';
import { oresAt, worldShape } from '../../../../../core/guides/mining/distribution.mjs';
import { ORE_ICONS } from './icons.mjs';
import { LEVELS, goodHereText, heightNote, missingText } from './mining-text.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   dim: 'overworld'|'nether', version: string,
 *   biome?: import('../../../../../core/guides/mining/ores.mjs').OreBiome|null,
 *   picked?: string|null, y: number, start: number, onChange: (y: number) => void,
 * }} props  picked: el mineral elegido; start: a dónde regresa la línea
 */
export default function Here({ dim, version, biome = null, picked = null, y, start, onChange }) {
  const list = oresAt(y, dim, version, biome);
  const { rockFrom, rockTo } = worldShape(dim, version);
  const note = heightNote(y, dim, version);
  const missing = missingText(list);
  return (
    <div className="mining-here">
      <div className="mining-step">
        <button type="button" className="btn-icon" aria-label={t('Bajar un bloque')} disabled={y <= rockFrom} onClick={() => onChange(y - 1)}>
          −
        </button>
        <strong>{yText(y)}</strong>
        <button type="button" className="btn-icon" aria-label={t('Subir un bloque')} disabled={y >= rockTo} onClick={() => onChange(y + 1)}>
          +
        </button>
      </div>
      <p className="mining-good" aria-live="polite">
        {goodHereText(list)}
      </p>
      <ul className="mining-list" aria-label={t('Qué sale a {y}', { y: yText(y) })}>
        {list
          .filter((o) => o.level !== 'none')
          .map(({ ore, level }) => (
            <li key={ore.id} data-picked={ore.id === picked || undefined}>
              <PixelIcon rows={ORE_ICONS[ore.id]} size={32} />
              <span className="mining-list-text">
                <span className="mining-list-name">{ore.label}</span>
                <span className="mining-list-level">
                  <Meter blocks={LEVELS()[level].blocks} />
                  {LEVELS()[level].label}
                </span>
                {ore.home && <span className="mining-list-level">{t('Solo en montañas')}</span>}
              </span>
            </li>
          ))}
      </ul>
      {missing && <p className="mining-small">{missing}</p>}
      {note && <p className="mining-small">{note}</p>}
      {y !== start && (
        <button
          type="button"
          className="mining-inline"
          onClick={(e) => {
            keepFocus(e, '.mining-here', '.mining-step button:not(:disabled)');
            onChange(start);
          }}
        >
          {t('Volver a {start}', { start: yText(start) })}
        </button>
      )}
    </div>
  );
}

function Meter({ blocks }) {
  return (
    <span className="mining-meter" aria-hidden="true">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} data-on={n <= blocks || undefined} />
      ))}
    </span>
  );
}
