// El panel de la herramienta abierta (use-map-tool.js). Para agregar una herramienta: su
// definición y sus cambios van en ui/src/map/map-tools.mjs, lo que calcula y dibuja en
// ui/src/map/tool-views.mjs, y aquí su panel.
//
// Cada panel recibe { session, data }:
//   session  lo que devuelve useMapTool: tool, result, setTool, type, showFocus, end…
//   data     { dim, worldMarkers, onSavePortals, onCopy }: lo que necesita del mundo

import { useCallback, useEffect, useMemo, useState } from 'react';
import { pointFromView, setNetherPoint, waitFor } from '../../map/map-tools.mjs';
import { removeLastPoint } from '../../map/measure.mjs';
import { netherCopyText, portalMarkersToSave } from '../../map/nether-tool.mjs';
import { slimeCopyText } from '../../map/slime-tool.mjs';
import { typeInfo } from '../../map/structure-types.mjs';
import { markerName } from '../tools/text.js';
import MeasurePanel from './MeasurePanel.jsx';
import NetherToolPanel from './NetherToolPanel.jsx';
import { rescueFocus } from './rescue-focus.js';
import SlimeToolPanel from './SlimeToolPanel.jsx';

function MeasureTool({ session, data }) {
  const { tool, setTool, end } = session;
  const setPoints = (fn) => setTool((t) => (t?.id === 'measure' ? { ...t, points: fn(t.points) } : t));
  return <MeasurePanel points={tool.points} dim={data.dim} onRemoveLast={() => setPoints(removeLastPoint)} onClear={() => setPoints(() => [])} onEnd={end} />;
}

function NetherTool({ session, data }) {
  const { tool, setTool, result, type, end } = session;
  const { worldMarkers, onSavePortals, onCopy } = data;
  const [saving, setSaving] = useState(false);

  // Lugares para elegir: los de la superficie y después los del Nether.
  const places = useMemo(() => [...worldMarkers.filter((m) => m.dim === 'overworld'), ...worldMarkers.filter((m) => m.dim === 'nether')], [worldMarkers]);
  const markerOf = useCallback((id) => (id ? worldMarkers.find((m) => m.id === id) ?? null : null), [worldMarkers]);
  /** Nombre del lugar de un punto: el de su marcador o el de su estructura. null si es un punto suelto. */
  const nameOf = (key) => {
    const marker = markerOf(tool[`${key}Id`]);
    if (marker) return markerName(marker);
    return tool[`${key}Type`] ? typeInfo(tool[`${key}Type`]).label : null;
  };
  const fromName = nameOf('from');
  const toName = nameOf('to');
  const toSave = useMemo(() => (result ? portalMarkersToSave(result.planned, result.matches, { fromName, toName }) : []), [result, fromName, toName]);

  async function save() {
    if (!toSave.length || saving) return;
    setSaving(true);
    await onSavePortals(toSave);
    setSaving(false);
  }

  return (
    <NetherToolPanel
      tool={tool}
      result={result}
      places={places}
      markerOf={markerOf}
      fromName={fromName}
      toName={toName}
      toSave={toSave}
      saving={saving}
      onSetPoint={(key, m) => setTool((t) => setNetherPoint(t, key, m.dim === 'nether' ? pointFromView(m, 'nether') : { x: m.x, z: m.z }, { markerId: m.id }))}
      onTypePoint={type}
      onWait={(key) => setTool((t) => waitFor(t, key))}
      onSavePortals={save}
      onCopy={() => result && onCopy(netherCopyText(result.planned), 'Coordenadas de los portales copiadas')}
      onClose={end}
    />
  );
}

function SlimeTool({ session, data }) {
  const { tool, setTool, result, type, showFocus, end } = session;
  return (
    <SlimeToolPanel
      tool={tool}
      result={result}
      onTypePoint={(p) => type('origin', p)}
      onWait={() => setTool((t) => waitFor(t, 'origin'))}
      onFocus={showFocus}
      onCopy={() => result?.found && data.onCopy(slimeCopyText(result), 'Coordenadas del chunk copiadas')}
      onClose={end}
    />
  );
}

const PANELS = { measure: MeasureTool, nether: NetherTool, slime: SlimeTool };

export default function ToolPanel({ session, data }) {
  // Al volver del detalle de un pin, el botón que se tocó ya no existe: el foco va al título.
  useEffect(rescueFocus, []);
  const Panel = PANELS[session.tool.id];
  return <Panel session={session} data={data} />;
}
