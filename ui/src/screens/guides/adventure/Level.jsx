// Qué tan difícil es un destino: tres cuadros y la palabra.

import { LEVELS } from '../../../../../core/guides/adventure/trips.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/** @param {{ level: 1|2|3 }} props */
export default function Level({ level }) {
  return (
    <span className="adventure-level">
      <span className="adventure-pips" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} data-on={n <= level || undefined} />
        ))}
      </span>
      <span className="visually-hidden">{t('Dificultad:')} </span>
      {LEVELS()[level]}
    </span>
  );
}
