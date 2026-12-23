// Inicio: seguir donde te quedaste, atajos y lo último del mundo abierto.

/**
 * @param {{
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   settings: import('../../../core/api/contract.mjs').Settings,
 *   backupStatus: import('../../../core/api/contract.mjs').BackupStatus|null,
 *   dataVersion: number,
 *   onNavigate: (screen: string, to?: object) => void,
 *   onOpenWorld: (id: string) => void,
 *   onWorldsChanged: () => Promise<void>,
 * }} props
 */
export default function HomeScreen({ onNavigate }) {
  return (
    <div className="screen">
      <div className="page">
        <h1 className="page-title">Inicio</h1>
        <button type="button" className="btn" onClick={() => onNavigate('map')}>
          Seguir en el mapa
        </button>
      </div>
    </div>
  );
}
