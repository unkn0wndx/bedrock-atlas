// "Parientes": burro, mula, caballo esqueleto y caballo zombi, y lo que en Java es distinto.

import { donkeyBiomes, kinFacts, otherEditions } from '../../../../../core/guides/horses/advice.mjs';
import { KIN } from '../../../../../core/guides/horses/data.mjs';
import { t } from '../../../../../core/i18n/index.mjs';
import { biomesFor } from '../../../map/biomes.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import { kinNumbers } from './horses-text.mjs';
import { KIN_ICONS } from './icons.mjs';

export default function KinView({ version, world, onFind }) {
  const donkeys = world ? donkeyBiomes(version).filter((id) => biomesFor('overworld', world.genVersion).includes(id)) : [];
  return (
    <div className="horses-kin">
      {KIN().map((k) => (
        <section key={k.id} className="guide-card" aria-labelledby={`horses-${k.id}`}>
          <div className="horses-head">
            <span className="slot slot-lg" aria-hidden="true">
              <PixelIcon rows={KIN_ICONS[k.id]} size={48} />
            </span>
            <h2 id={`horses-${k.id}`}>{k.label}</h2>
          </div>
          <Numbers kin={k} />
          <ul className="horses-list">
            {kinFacts(k.id, version).map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          {k.id === 'donkey' && donkeys.length > 0 && (
            <div className="horses-find">
              <span className="horses-small">{t('Buscar en mi mapa:')}</span>
              <FindOnMap places={donkeys.map((id) => ({ kind: 'biome', id, dim: 'overworld' }))} world={world} onFind={onFind} />
            </div>
          )}
        </section>
      ))}
      <section className="guide-card horses-java" aria-labelledby="horses-java">
        <h2 id="horses-java">{t('Si viste un video de Java, o uno viejo')}</h2>
        <ul className="horses-list">
          {otherEditions(version).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Numbers({ kin }) {
  const { hearts, speed, jump } = kinNumbers(kin);
  return (
    <dl className="horses-numbers">
      <div>
        <dt>{t('Corazones')}</dt>
        <dd>{hearts}</dd>
      </div>
      <div>
        <dt>{t('Bloques por segundo')}</dt>
        <dd>{speed}</dd>
      </div>
      <div>
        <dt>{t('Bloques que salta')}</dt>
        <dd>{jump}</dd>
      </div>
    </dl>
  );
}
