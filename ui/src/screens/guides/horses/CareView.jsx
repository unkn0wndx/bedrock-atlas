// "Domar y cuidar": domar, criar, qué comen, la silla y las armaduras.

import { breedSteps, tameSteps } from '../../../../../core/guides/horses/advice.mjs';
import { ARMORS, FOODS } from '../../../../../core/guides/horses/data.mjs';
import { heartsOf } from '../../../../../core/guides/horses/plan.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import { t } from '../../../../../core/i18n/index.mjs';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import Steps from '../kit/Steps.jsx';
import { growText, short } from './horses-text.mjs';
import { ARMOR_ICONS, FOOD_ICONS, SADDLE_ICON } from './icons.mjs';

export default function CareView({ version, onOpenGuide }) {
  return (
    <div className="horses-care">
      <section className="guide-card" aria-labelledby="horses-tame">
        <h2 id="horses-tame">{t('Domar uno')}</h2>
        <Steps steps={tameSteps(version)} />
        <button type="button" className="btn btn-sm horses-link" onClick={() => onOpenGuide('loot', { item: 'saddle' })}>
          <PixelIcon rows={SADDLE_ICON} size={16} />
          {t('Dónde sale la silla')}
          <Icon name="arrowRight" size={16} />
        </button>
      </section>
      <section className="guide-card" aria-labelledby="horses-breed">
        <h2 id="horses-breed">{t('Tener crías')}</h2>
        <Steps steps={breedSteps(version)} />
      </section>
      <Foods version={version} />
      <Armors version={version} onOpenGuide={onOpenGuide} />
    </div>
  );
}

function Foods({ version }) {
  return (
    <section className="guide-card" aria-labelledby="horses-food">
      <h2 id="horses-food">{t('Qué comen')}</h2>
      <table className="horses-table">
        <thead>
          <tr>
            <th scope="col">{t('Comida')}</th>
            <th scope="col">{t('Cura')}</th>
            <th scope="col">{t('La cría crece')}</th>
          </tr>
        </thead>
        <tbody>
          {FOODS()
            .filter((f) => inVersion(f, version))
            .map((f) => (
              <tr key={f.id}>
                <th scope="row">
                  <span>
                    <PixelIcon rows={FOOD_ICONS[f.id]} size={32} />
                    <span>
                      {f.label}
                      {f.breeds && <span className="horses-tag">{t('Para criar')}</span>}
                    </span>
                  </span>
                </th>
                <td>{t('{hearts} ♥', { hearts: short(heartsOf(f.heal)) })}</td>
                <td>{growText(f.grow)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="horses-small">{t('El fardo de heno es lo que más cura. A un burro o a una mula les sirve lo mismo.')}</p>
    </section>
  );
}

function Armors({ version, onOpenGuide }) {
  return (
    <section className="guide-card" aria-labelledby="horses-armor">
      <h2 id="horses-armor">{t('Armaduras')}</h2>
      <ul className="horses-armors">
        {ARMORS()
          .filter((a) => inVersion(a, version))
          .map((a) => (
            <li key={a.id}>
              <PixelIcon rows={ARMOR_ICONS[a.id]} size={32} />
              <span>
                <strong>{a.label}</strong>
                <span>{t('Protección: {points}', { points: a.points })}</span>
                <span className="horses-small">{a.how}</span>
              </span>
            </li>
          ))}
      </ul>
      <p className="horses-small">{t('No se gastan. Los burros y las mulas no las usan.')}</p>
      <button type="button" className="btn btn-sm horses-link" onClick={() => onOpenGuide('loot', { item: 'diamond_horse_armor' })}>
        {t('Dónde sale la de diamante')}
        <Icon name="arrowRight" size={16} />
      </button>
    </section>
  );
}
