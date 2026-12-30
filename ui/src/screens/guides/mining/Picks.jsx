// i18n: archivo sin textos
// Los picos que sacan un mineral, del más sencillo al mejor. El dibujo no dice solo cuáles son: sus
// nombres van para el lector de pantalla y al dejar el cursor encima.

import { PixelIcon } from '../../../map/icons.jsx';
import { picksForOre } from '../../../../../core/guides/mining/advice.mjs';
import { listAnd } from '../../../../../core/i18n/index.mjs';
import { PICKAXE_ICONS } from './icons.mjs';

/** @param {{ ore: import('../../../../../core/guides/mining/ores.mjs').Ore, version: string }} props */
export default function Picks({ ore, version }) {
  const picks = picksForOre(ore, version);
  return (
    <span className="ore-picks">
      {picks.map((p) => (
        <span key={p.id} title={p.label}>
          <PixelIcon rows={PICKAXE_ICONS[p.id]} size={32} />
        </span>
      ))}
      <span className="visually-hidden">{listAnd(picks.map((p) => p.label))}</span>
    </span>
  );
}
