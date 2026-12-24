// "¿Dónde consigo…?": eliges un objeto y ves en qué cofres, bóvedas o criaturas sale, con qué
// probabilidad, y lo buscas en tu mapa. Los datos y las cuentas están en core/guides/loot/.
//
// params: { item }, el id de un objeto de LOOT_ITEMS, o { view }, una de LOOT_VIEWS.

import Icon from '../../../components/Icon.jsx';
import { LOOT_VIEWS, cleanLoot, openLoot } from '../../../../../core/guides/loot/memory.mjs';
import { LOOT_VERSIONS, beforeTables } from '../../../../../core/guides/loot/plan.mjs';
import { FIRST_VERSION } from '../../../../../core/guides/loot/tables.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import FindView from './FindView.jsx';
import TrimsView from './TrimsView.jsx';
import { GUIDE_ICON } from './icons.mjs';
import './loot.css';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

const VIEW_LABELS = perLanguage(() => ({ find: t('¿Qué buscas?'), trims: t('Plantillas de armadura') }));
const VIEW_SCREENS = { find: FindView, trims: TrimsView };

/** @param {import('../registry.js').GuideProps} props */
export default function LootGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('loot');
  const version = useGuideVersion(world, LOOT_VERSIONS);
  const [state, setState] = useGuideMemory(world?.id, 'loot', cleanLoot, params, openLoot);
  const View = VIEW_SCREENS[state.view];
  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={version} back={back}>
      {beforeTables(version.version) && (
        <p className="notice notice-warn">
          <Icon name="warning" className="notice-icon" />
          <span className="notice-body">{t('No hay datos oficiales de antes de la {version}. Aquí ves los de esa versión: en la tuya algunos pueden ser otros.', { version: FIRST_VERSION })}</span>
        </p>
      )}
      <div className="segmented loot-tabs" role="group" aria-label={t('Qué quieres ver')}>
        {LOOT_VIEWS.map((v) => (
          <button key={v} type="button" aria-pressed={state.view === v} onClick={() => setState((s) => ({ ...s, view: v }))}>
            {VIEW_LABELS()[v]}
          </button>
        ))}
      </div>
      <View state={state} change={setState} version={version.version} world={world} onFind={onFind} onOpenGuide={onOpenGuide} />
    </GuideFrame>
  );
}
