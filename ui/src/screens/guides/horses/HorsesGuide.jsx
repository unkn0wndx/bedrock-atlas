// Caballos: qué cría sale al cruzar dos, qué tan buenos son, cómo cuidarlos y sus parientes. Entiende
// `{ view }` (una de VIEWS), `{ color }` (el de la cría que se busca) y `{ kin }` (uno de KIN). Los datos
// y las cuentas están en core/guides/horses/.

import { HORSE_MILESTONES } from '../../../../../core/guides/horses/data.mjs';
import { VIEWS, cleanHorses, openHorses } from '../../../../../core/guides/horses/plan.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import CareView from './CareView.jsx';
import CrossView from './CrossView.jsx';
import KinView from './KinView.jsx';
import StatsView from './StatsView.jsx';
import { GUIDE_ICON } from './icons.mjs';
import './horses.css';

const VIEW_LABELS = perLanguage(() => ({ cross: t('Cruzar por color'), stats: t('Velocidad y corazones'), care: t('Domar y cuidar'), kin: t('Parientes') }));
const VIEW_SCREENS = { cross: CrossView, stats: StatsView, care: CareView, kin: KinView };

/** @param {import('../registry.js').GuideProps} props */
export default function HorsesGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('horses');
  const picker = useGuideVersion(world, HORSE_MILESTONES);
  const [state, setState] = useGuideMemory(world?.id, 'horses', cleanHorses, params, openHorses);
  const change = (patch) => setState((s) => ({ ...s, ...patch }));
  /** Cambia algo de uno de los dos caballos: "a" o "b". */
  const changeHorse = (which, patch) => setState((s) => ({ ...s, [which]: { ...s[which], ...patch } }));

  const View = VIEW_SCREENS[state.view];
  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={picker} back={back}>
      <div className="segmented horses-tabs" role="group" aria-label={t('Qué quieres ver')}>
        {VIEWS.map((v) => (
          <button key={v} type="button" aria-pressed={state.view === v} onClick={() => change({ view: v })}>
            {VIEW_LABELS()[v]}
          </button>
        ))}
      </div>
      <View state={state} change={change} changeHorse={changeHorse} version={picker.version} world={world} onFind={onFind} onOpenGuide={onOpenGuide} />
    </GuideFrame>
  );
}
