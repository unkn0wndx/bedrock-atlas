// Lo que llena el lugar de los resultados mientras no se ha buscado nada: las ideas para empezar, cada una
// con su dibujo (idea-art.mjs). Miden lo mismo que las semillas que las van a reemplazar.

import { useMemo } from 'react';
import Icon from '../../components/Icon.jsx';
import { Icon as MapIcon, StructureIcon } from '../../map/icons.jsx';
import { gridUrl } from '../../map/pixel-art.mjs';
import { ideaGrid, ideaPins } from './idea-art.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/** El spawn va al centro, como en el mapa de una semilla. */
const SPAWN = { left: '50%', top: '50%' };

function IdeaArt({ idea, colors }) {
  const url = useMemo(() => gridUrl(ideaGrid(idea, colors)), [idea, colors]);
  return (
    <span className="seed-preview" aria-hidden="true">
      <img className="seed-idea-map" src={url} alt="" draggable={false} />
      <span className="seed-pin seed-spawn" style={SPAWN}>
        <MapIcon name="spawn" size={20} art={16} />
      </span>
      {ideaPins(idea).map((pin) => (
        <span key={pin.type} className="seed-pin" style={{ left: `${pin.left}%`, top: `${pin.top}%` }}>
          <StructureIcon type={pin.type} size={32} />
        </span>
      ))}
    </span>
  );
}

/**
 * @param {{
 *   ideas: import('../../map/seed-search.mjs').SeedIdea[],
 *   colors: Record<string, string>|null,
 *   onPick: (idea: import('../../map/seed-search.mjs').SeedIdea) => void,
 * }} props
 */
export default function IdeaCards({ ideas, colors, onPick }) {
  if (!ideas.length) return null; // el motor todavía no dice qué se puede pedir
  return (
    <>
      <h2 className="seed-ideas-title">{t('Toca una idea y la busco')}</h2>
      <ul className="world-grid seed-list">
        {ideas.map((idea) => (
          <li key={idea.id}>
            <button type="button" className="world-card seed-idea-card" onClick={() => onPick(idea)}>
              <IdeaArt idea={idea} colors={colors} />
              <span className="seed-idea-name">
                {idea.label}
                <Icon name="arrowRight" size={16} color="var(--muted)" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
