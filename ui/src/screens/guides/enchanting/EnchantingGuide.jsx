import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { GENERIC_PIXEL_ICON } from '../../../map/pixel-icons.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';

const { title, summary } = gameGuide('enchanting');

/** @param {import('../registry.js').GuideProps} props */
export default function EnchantingGuide({ world, onBack }) {
  const version = useGuideVersion(world);
  return (
    <GuideFrame title={title} lead={summary} rows={GENERIC_PIXEL_ICON} version={version} onBack={onBack}>
      <p className="muted">Falta programarla.</p>
    </GuideFrame>
  );
}
