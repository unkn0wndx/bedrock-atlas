import { gameGuide } from '../../../../../core/guides/registry.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { GUIDE_ICON } from './icons.mjs';

const { title, summary } = gameGuide('enchanting');

/** @param {import('../registry.js').GuideProps} props */
export default function EnchantingGuide({ world, onBack }) {
  const version = useGuideVersion(world);
  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={version} onBack={onBack}>
      <p className="muted">Falta programarla.</p>
    </GuideFrame>
  );
}
