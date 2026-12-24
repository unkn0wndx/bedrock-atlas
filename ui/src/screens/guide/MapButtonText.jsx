// Un texto de la Guía con el ícono de cada botón del mapa junto a su nombre.

import { Icon } from '../../map/icons.jsx';
import { splitButtonNames } from '../../map/button-names.mjs';

export default function MapButtonText({ children }) {
  return splitButtonNames(children).map(({ text, icon }, i) =>
    icon ? (
      <span key={i}>
        <span style={{ display: 'inline-block', verticalAlign: '-3px', marginRight: 4 }}>
          <Icon name={icon} size={16} />
        </span>
        {text}
      </span>
    ) : (
      text
    ),
  );
}
