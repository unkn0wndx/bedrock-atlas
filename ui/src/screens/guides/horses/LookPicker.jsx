// Elegir el color y las manchas de un caballo tocando su dibujo.

import { COLORS, MARKS } from '../../../../../core/guides/horses/data.mjs';
import { t } from '../../../../../core/i18n/index.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import { HORSES } from './icons.mjs';

/**
 * @param {{
 *   look: { color: string|null, mark: string|null }, any?: boolean,
 *   onChange: (patch: { color?: string|null, mark?: string|null }) => void,
 * }} props  any: también se puede dejar en "cualquiera" (null)
 */
export default function LookPicker({ look, any = false, onChange }) {
  return (
    <div className="horses-look">
      <Row title={t('Color')} options={COLORS()} value={look.color} any={any} rows={(id) => HORSES[id][look.mark ?? 'none']} onChange={(color) => onChange({ color })} />
      <Row title={t('Manchas')} options={MARKS()} value={look.mark} any={any} rows={(id) => HORSES[look.color ?? 'chestnut'][id]} onChange={(mark) => onChange({ mark })} />
    </div>
  );
}

function Row({ title, options, value, any, rows, onChange }) {
  const chosen = options.find((o) => o.id === value)?.label ?? t('Cualquiera||color o manchas');
  return (
    <div role="group" aria-label={title}>
      <p className="horses-look-title">
        {title}: <strong>{chosen}</strong>
      </p>
      <div className="horses-swatches">
        {options.map((o) => (
          <button key={o.id} type="button" aria-label={o.label} title={o.label} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
            <PixelIcon rows={rows(o.id)} size={32} />
          </button>
        ))}
        {any && (
          <button type="button" className="horses-any" aria-pressed={value === null} onClick={() => onChange(null)}>
            {t('Cualquiera||color o manchas')}
          </button>
        )}
      </div>
    </div>
  );
}
