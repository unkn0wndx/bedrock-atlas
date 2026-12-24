// Mesa de pociones: eliges una y te dice qué juntar y cómo prepararla, o marcas lo que tienes y
// te dice qué puedes preparar. Las recetas y las cuentas están en core/guides/potions/.

import { useEffect, useRef, useState } from 'react';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { POTION_MILESTONES, cleanPotionsMemory, openPotionsWith } from '../../../../../core/guides/potions/index.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import BrewPlan from './BrewPlan.jsx';
import EffectPicker from './EffectPicker.jsx';
import HaveView from './HaveView.jsx';
import { GUIDE_ICON } from './icons.mjs';
import './potions.css';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * `params`: `{ effect }` la abre con ese efecto elegido; puede traer también `strength` ('normal',
 * 'long', 'strong'), `form` ('drink', 'splash', 'lingering') y `bottles`.
 * @param {import('../registry.js').GuideProps} props
 */
export default function PotionsGuide({ world, params, back, onFind }) {
  const { title, summary } = gameGuide('potions');
  const version = useGuideVersion(world, POTION_MILESTONES());
  const [memory, setMemory] = useGuideMemory(world?.id, 'potions', cleanPotionsMemory, params, openPotionsWith);
  const change = (patch) => setMemory((prev) => ({ ...prev, ...patch }));
  const changeHave = (next) => setMemory((prev) => ({ ...prev, have: next(prev.have) }));

  // En una ventana angosta los efectos se guardan al elegir uno; en una ancha siempre se ven (CSS).
  const [picking, setPicking] = useState(!memory.effect);
  const picker = useRef(/** @type {HTMLElement|null} */ (null));
  const plan = useRef(/** @type {HTMLHeadingElement|null} */ (null));
  const moveFocus = useRef(/** @type {'plan'|'picker'|null} */ (null));

  useEffect(() => {
    const to = moveFocus.current;
    moveFocus.current = null;
    if (to === 'picker') picker.current?.querySelector('[aria-pressed="true"]')?.focus();
    // Si el botón que se tocó sigue a la vista, el foco se queda en él.
    if (to === 'plan' && (!picker.current?.offsetParent || !picker.current.contains(document.activeElement))) {
      plan.current?.focus({ preventScroll: true });
      plan.current?.closest('.guide-card')?.scrollIntoView({ block: 'start' });
    }
  });

  const openPotion = (patch) => {
    moveFocus.current = 'plan';
    setPicking(false);
    change({ view: 'brew', strength: 'normal', form: 'drink', via: null, ...patch });
  };

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={version} back={back}>
      <div className="segmented potions-tabs" role="group" aria-label={t('Por dónde empezar')}>
        <button type="button" aria-pressed={memory.view === 'brew'} onClick={() => change({ view: 'brew' })}>
          {t('Elegir una poción')}
        </button>
        <button type="button" aria-pressed={memory.view === 'have'} onClick={() => change({ view: 'have' })}>
          {t('Con lo que tengo')}
        </button>
      </div>

      {memory.view === 'have' ? (
        <HaveView have={memory.have} version={version.version} world={world} onHave={changeHave} onOpen={openPotion} onFind={onFind} />
      ) : (
        <div className="potions-layout">
          <EffectPicker
            ref={picker}
            open={picking || !memory.effect}
            selected={memory.effect}
            version={version.version}
            onPick={(effect) => openPotion({ effect, form: memory.form })}
          />
          {memory.effect ? (
            <BrewPlan
              memory={memory}
              version={version.version}
              world={world}
              headingRef={plan}
              picking={picking}
              onChange={change}
              onHave={changeHave}
              onRepick={() => {
                moveFocus.current = 'picker';
                setPicking(true);
              }}
              onFind={onFind}
            />
          ) : (
            <p className="empty potions-empty">{t('Elige un efecto y aquí sale lo que necesitas y cómo se prepara.')}</p>
          )}
        </div>
      )}
    </GuideFrame>
  );
}
