// El marco de todas las guías del juego: volver a la Guía, ícono, título, la versión con la que
// se calcula y el contenido.

import { useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import { NEWEST_GUIDE_VERSION, guideVersion } from '../../../../../core/guides/version.mjs';
import { compareVersions } from '../../../../../core/worlds/game-version.mjs';
import './guides.css';

/**
 * La versión con la que trabaja una guía: la del mundo, o la que se elija para ver otra. Si el
 * mundo no tiene versión anotada, la más nueva.
 * @param {import('../../../../../core/api/contract.mjs').World|null} world
 * @param {string[]} milestones  versiones donde cambia algo de esta guía ("1.21", "26.70")
 */
export function useGuideVersion(world, milestones = []) {
  const own = guideVersion(world?.gameVersion);
  const [picked, setPicked] = useState(null);
  const options = useMemo(() => {
    const list = [...new Set([NEWEST_GUIDE_VERSION, ...milestones, ...(own ? [own] : [])])];
    return list.sort((a, b) => compareVersions(b, a));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, milestones.join()]);
  const version = picked ?? own ?? NEWEST_GUIDE_VERSION;
  return { version, own, options, setVersion: setPicked, worldName: world?.name ?? null };
}

/**
 * @param {{
 *   title: string, lead: string, rows: string[],
 *   version?: ReturnType<typeof useGuideVersion>,
 *   onBack: () => void,
 *   children: import('react').ReactNode,
 * }} props  rows: el ícono, en el formato de ui/src/map/pixel-icons.mjs
 */
export default function GuideFrame({ title, lead, rows, version, onBack, children }) {
  return (
    <div className="screen guide-screen">
      <div className="page guide-page">
        <button type="button" className="guide-back" onClick={onBack}>
          <Icon name="back" />
          Guía
        </button>
        <header className="guide-head">
          <span className="slot slot-lg" aria-hidden="true">
            <PixelIcon rows={rows} size={48} />
          </span>
          <div className="guide-head-text">
            <h1 className="page-title">{title}</h1>
            <p className="page-lead">{lead}</p>
          </div>
          {version && <VersionPicker {...version} />}
        </header>
        {children}
      </div>
    </div>
  );
}

function VersionPicker({ version, own, options, setVersion, worldName }) {
  return (
    <label className="field guide-version">
      <span className="field-label">Versión del juego</span>
      <select className="select" value={version} onChange={(e) => setVersion(e.target.value)}>
        {options.map((v) => (
          <option key={v} value={v}>
            Bedrock {v}
            {v === own && worldName ? ` · ${worldName}` : ''}
          </option>
        ))}
      </select>
      {!own && worldName && <span className="field-help">“{worldName}” no tiene versión anotada.</span>}
    </label>
  );
}
