// El panel de la herramienta abierta (use-map-tool.js). Para agregar una herramienta: su
// definición y sus cambios van en ui/src/map/map-tools.mjs, lo que calcula y dibuja en
// ui/src/map/tool-views.mjs, y aquí su panel.
//
// Cada panel recibe { session, data }:
//   session  lo que devuelve useMapTool: tool, result, finder, setTool, type, showFocus, end…
//   data     lo que necesita del mundo y del mapa (MapScreen.jsx):
//     dim, genVersion, client, typesHere, enabled, worldMarkers
//     me                       "Tú", o null
//     centerOfView()           el bloque del centro del mapa
//     onDim(dim, point?)       pasa a otra dimensión, centrada en ese punto
//     onShowPoints(dim, points) muestra esos puntos
//     onShowMap()              en el teléfono, baja el panel a media pantalla
//     onOpenStructure(item)    abre el detalle de una estructura
//     onNewMarker(initial, dim) abre "Agregar marcador" con eso puesto
//     onCreateMarker(marker, notice) lo guarda de una vez; da el marcador, o null si falló
//     onSavePortals(list), onCopy(text, notice)

import { useCallback, useEffect, useMemo, useState } from 'react';
import { deathMarker } from '../../map/here-tool.mjs';
import { pointFromView, setDestination, setMe, setNearest, setNetherPoint, stepNearest, waitFor } from '../../map/map-tools.mjs';
import { removeLastPoint } from '../../map/measure.mjs';
import { nearestCopyText, nearestCount, nearestOptions, originPlaces, targetLabel } from '../../map/nearest-tool.mjs';
import { netherCopyText, portalMarkersToSave } from '../../map/nether-tool.mjs';
import { fixMarker, rowPoints } from '../../map/portals-tool.mjs';
import { slimeCopyText } from '../../map/slime-tool.mjs';
import { DIM_LABELS, typeInfo } from '../../map/structure-types.mjs';
import { useEngineValue } from '../../map/use-structures.mjs';
import { markerName } from '../tools/text.js';
import HereToolPanel from './HereToolPanel.jsx';
import MeasurePanel from './MeasurePanel.jsx';
import NearestToolPanel from './NearestToolPanel.jsx';
import NetherToolPanel from './NetherToolPanel.jsx';
import PortalsToolPanel from './PortalsToolPanel.jsx';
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

function NearestTool({ session, data }) {
  const { tool, setTool, result, finder, type, showFocus, end } = session;
  const { dim, genVersion, client, typesHere, enabled, worldMarkers, me } = data;
  const options = useMemo(() => nearestOptions({ dim, genVersion, types: typesHere, enabled }), [dim, genVersion, typesHere, enabled]);
  const biomes = useMemo(() => options.filter((o) => o.kind === 'biome').map((o) => o.id), [options]);
  const colors = useEngineValue(() => client?.call('biomeColors', { genVersion, biomes }, { priority: -40 }) ?? null, [client, genVersion, biomes]);
  const places = useMemo(() => originPlaces(me, worldMarkers, dim), [me, worldMarkers, dim]);
  const hit = result?.hit ?? null;

  function from(id) {
    const place = id === 'center' ? data.centerOfView() : places.find((p) => p.id === id);
    if (place) setTool((t) => setNearest(t, { origin: { x: place.x, z: place.z }, originId: id }));
  }

  return (
    <NearestToolPanel
      tool={tool}
      result={result}
      finder={finder}
      options={options}
      colors={colors.value}
      dimLabel={DIM_LABELS[dim]}
      places={places}
      onTarget={(target) => {
        setTool((t) => setNearest(t, { target }));
        data.onShowMap();
      }}
      onOnlyUnchecked={(onlyUnchecked) => setTool((t) => setNearest(t, { onlyUnchecked }))}
      onStep={(delta) => setTool((t) => stepNearest(t, delta, nearestCount(result)))}
      onPlace={from}
      onTypePoint={(p) => type('origin', p)}
      onWait={() => setTool((t) => waitFor(t, 'origin'))}
      onFocus={showFocus}
      onDetail={() => hit?.item && data.onOpenStructure(hit.item)}
      onSaveMarker={() => hit && data.onNewMarker({ x: hit.x, y: null, z: hit.z, name: targetLabel(tool.target) }, dim)}
      onCopy={() => hit && data.onCopy(nearestCopyText(hit), `Coordenadas copiadas: ${nearestCopyText(hit)}`)}
      onClose={end}
    />
  );
}

function HereTool({ session, data }) {
  const { tool, setTool, result, showFocus, end } = session;
  const { dim, worldMarkers } = data;
  const [saving, setSaving] = useState(false);

  async function died() {
    if (!tool.me || saving) return;
    setSaving(true);
    const marker = await data.onCreateMarker(deathMarker(tool.me, new Date()));
    setSaving(false);
    // Al reaparecer se escribe la posición nueva, y el camino de regreso ya está puesto.
    if (marker) setTool((t) => setDestination(t, marker, marker.dim, { markerId: marker.id, death: true }));
  }

  return (
    <HereToolPanel
      tool={tool}
      result={result}
      dim={dim}
      markers={worldMarkers}
      saving={saving}
      onHere={(point, where) => {
        setTool((t) => setMe(t, point, where));
        if (where !== dim) data.onDim(where, point);
        data.onShowMap();
      }}
      onClear={() => setTool((t) => setMe(t, null))}
      onDest={(m) => setTool((t) => setDestination(t, m, m?.dim, { markerId: m?.id }))}
      onWait={() => setTool((t) => waitFor(t, 'dest'))}
      onFocus={() => (tool.me.dim === dim ? showFocus() : data.onDim(tool.me.dim, tool.me))}
      onSaveMarker={() => data.onNewMarker({ x: tool.me.x, y: null, z: tool.me.z }, tool.me.dim)}
      onDied={died}
      onClose={end}
    />
  );
}

function PortalsTool({ session, data }) {
  const { result, end } = session;
  const [savingId, setSavingId] = useState(null);

  async function saveFix(row) {
    if (savingId) return;
    setSavingId(row.id);
    await data.onSavePortals([fixMarker(row.link)]);
    setSavingId(null);
  }

  return (
    <PortalsToolPanel
      result={result}
      savingId={savingId}
      onShow={(row) => {
        const { dim, points } = rowPoints(row);
        data.onShowPoints(dim, points);
      }}
      onSaveFix={saveFix}
      onAddPortal={() => data.onNewMarker({ ...data.centerOfView(), y: null, category: 'portal' }, data.dim)}
      onClose={end}
    />
  );
}

const PANELS = { nearest: NearestTool, here: HereTool, measure: MeasureTool, nether: NetherTool, portals: PortalsTool, slime: SlimeTool };

export default function ToolPanel({ session, data }) {
  // Al volver del detalle de un pin, el botón que se tocó ya no existe: el foco va al título.
  useEffect(rescueFocus, []);
  const Panel = PANELS[session.tool.id];
  return <Panel session={session} data={data} />;
}
