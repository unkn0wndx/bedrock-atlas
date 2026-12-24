import { Icon, ToolIcon } from '../../map/icons.jsx';
import { toolDef } from '../../map/map-tools.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * Encabezado del panel de una herramienta: ícono, nombre, una frase y cerrar. El título recibe
 * el foco desde el código (rescue-focus.js).
 * @param {{ tool: string, onClose: () => void, children?: import('react').ReactNode }} props
 */
export default function ToolPanelHead({ tool, onClose, children }) {
  const def = toolDef(tool);
  return (
    <div className="map-detail-head">
      <span className="map-detail-icon map-tool-icon" data-tool={tool}>
        <ToolIcon name={def.icon} size={22} />
      </span>
      <div className="map-detail-title">
        <h2 tabIndex={-1}>{def.label}</h2>
        {children && <p>{children}</p>}
      </div>
      <button type="button" className="map-icon-btn" aria-label={t('Cerrar «{label}»', { label: def.label })} title={t('Cerrar')} onClick={onClose}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
