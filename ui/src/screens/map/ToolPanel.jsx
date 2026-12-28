// El panel de la herramienta abierta (use-map-tool.js). Para agregar una herramienta: su
// definición y sus cambios van en ui/src/map/map-tools.mjs, lo que calcula y dibuja en
// ui/src/map/tool-views.mjs, y aquí su panel.
//
// Cada panel recibe { session, data }:
//   session  lo que devuelve useMapTool: tool, result, finder, setTool, type, showFocus, end…
//   data     lo que necesita del mundo y del mapa (MapScreen.jsx):
//     dim, genVersion, client, typesHere, enabled, worldMarkers
//     me                       "Tú", o null
//     spawn                    el spawn del mundo, o null si no se sabe
//     doubt                    en un mundo hecho a mano, por qué lo que se busca puede no existir
//     center                   el centro de lo que se ve, o null si todavía no se sabe
//     readPlayer               lee dónde te quedaste en el juego, o null si el mundo no es de esta PC
//     centerOfView()           el mismo, preguntado al mapa en ese momento
//     onDim(dim, point?)       pasa a otra dimensión, centrada en ese punto
//     onShowPoints(dim, points) muestra esos puntos
//     onShowMap()              en el teléfono, baja el panel a media pantalla
//     onOpenStructure(item)    abre el detalle de una estructura
//     onNewMarker(initial, dim) abre "Agregar marcador" con eso puesto
//     onCreateMarker(marker, notice) lo guarda de una vez; da el marcador, o null si falló
//     onSaveSpot(marker)       lo mismo, con "Deshacer" en el aviso
//     onNether(from, to, info) abre el atajo por el Nether entre esos dos lugares
//     zoneItems                las estructuras que se ven
//     seen                     { items, rect }: lo mismo, sin lo que tapa el panel de abajo
//     farTypes, marksReady, routeStops(), onMarkPicked(items, status), onAddToRoute(stops, said)  ver PickTool.jsx
//     onGo(point, info)        abre "Estoy aquí" con ese lugar como destino
//     onShowMarker(marker)     lo muestra en el mapa y abre su detalle
//     onChangeMarkers(list, patch), onRemoveMarkers(list)  varios a la vez, con "Deshacer"
//     onPasteList()            abre "Pegar una lista"
//     onSaveZone(tool, name)   guarda la zona dibujada o su forma nueva, y cierra; da false si falló
//     zoneContents             lo que hace falta para saber qué hay dentro de una zona (use-zone-contents.js)
//     touch                    se usa con el dedo
//     onSavePortals(list), onCopy(text, notice)

import { useCallback, useEffect, useMemo, useState } from 'react';
import { SEA, baseCopyText, baseIdeas, baseMarker, baseOptions } from '../../map/base-tool.mjs';
import { deathMarker } from '../../map/here-tool.mjs';
import { ME_ID, SPAWN_ID, addStops, addWish, pointFromView, setBase, setDestination, setMe, pickPoint, removeStop, sameTarget, setMarkerList, setNearest, setNetherPoint, setRoute, setVisited, showPlace, stepNearest, togglePicked, waitFor } from '../../map/map-tools.mjs';
import { markerGroups } from '../../map/marker-list.mjs';
import { removeLastPoint } from '../../map/measure.mjs';
import { nearestCopyText, nearestCount, nearestOptions, originPlaces, targetLabel } from '../../map/nearest-tool.mjs';
import { netherCopyText, portalMarkersToSave } from '../../map/nether-tool.mjs';
import { fixMarker, rowPoints } from '../../map/portals-tool.mjs';
import { pendingStops } from '../../map/route-tool.mjs';
import { slimeCopyText } from '../../map/slime-tool.mjs';
import { typeInfo } from '../../map/structure-types.mjs';
import { useEngineValue } from '../../map/use-structures.mjs';
import { markerName } from '../../map/tool-text.js';
import { suggestedName } from '../../map/zone-tool.mjs';
import BaseToolPanel from './BaseToolPanel.jsx';
import HereToolPanel from './HereToolPanel.jsx';
import MarkersToolPanel from './MarkersToolPanel.jsx';
import MeasurePanel from './MeasurePanel.jsx';
import NearestToolPanel from './NearestToolPanel.jsx';
import NetherToolPanel from './NetherToolPanel.jsx';
import PickTool from './PickTool.jsx';
import PortalsToolPanel from './PortalsToolPanel.jsx';
import { rescueFocus } from './rescue-focus.js';
import RouteToolPanel from './RouteToolPanel.jsx';
import SlimeToolPanel from './SlimeToolPanel.jsx';
import { useZoneContents } from './use-zone-contents.js';
import ZoneToolPanel from './ZoneToolPanel.jsx';
import { t } from '../../../../core/i18n/index.mjs';

function MeasureTool({ session, data }) {
  const { tool, setTool, end } = session;
  const setPoints = (fn) => setTool((prev) => (prev?.id === 'measure' ? { ...prev, points: fn(prev.points) } : prev));
  return <MeasurePanel points={tool.points} dim={data.dim} onRemoveLast={() => setPoints(removeLastPoint)} onClear={() => setPoints(() => [])} onEnd={end} />;
}

function NetherTool({ session, data }) {
  const { tool, setTool, result, type, end } = session;
  const { me, worldMarkers, onSavePortals, onCopy } = data;
  const [saving, setSaving] = useState(false);

  // Lugares para elegir: "Tú", los de la superficie y después los del Nether.
  const places = useMemo(
    () => [
      ...(me && me.dim !== 'end' ? [{ ...me, id: ME_ID, label: t('Tú') }] : []),
      ...['overworld', 'nether'].flatMap((dim) => worldMarkers.filter((m) => m.dim === dim).map((m) => ({ id: m.id, dim, x: m.x, z: m.z, label: markerName(m), marker: m }))),
    ],
    [me, worldMarkers],
  );
  const markerOf = useCallback((id) => (id ? worldMarkers.find((m) => m.id === id) ?? null : null), [worldMarkers]);
  /** Nombre del lugar de un punto: el de su marcador o el de su estructura. null si es un punto suelto
   *  o "Tú": los portales que se guardan no se llaman "Portal de Tú". */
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
      onSetPoint={(key, m) => setTool((prev) => setNetherPoint(prev, key, m.dim === 'nether' ? pointFromView(m, 'nether') : { x: m.x, z: m.z }, { markerId: m.id }))}
      onTypePoint={type}
      onWait={(key) => setTool((prev) => waitFor(prev, key))}
      onSavePortals={save}
      onCopy={() => result && onCopy(netherCopyText(result.planned), t('Coordenadas de los portales copiadas'))}
      onClose={end}
    />
  );
}

function SlimeTool({ session, data }) {
  const { tool, setTool, result, type, showFocus, end } = session;
  const { me, worldMarkers } = data;
  const places = useMemo(() => originPlaces(me, worldMarkers, 'overworld'), [me, worldMarkers]);
  return (
    <SlimeToolPanel
      tool={tool}
      result={result}
      places={places}
      onPlace={(id) => {
        const place = places.find((p) => p.id === id);
        if (place) setTool((prev) => pickPoint({ ...prev, waiting: 'origin' }, place, 'overworld', { markerId: id }));
      }}
      onTypePoint={(p) => type('origin', p)}
      onWait={() => setTool((prev) => waitFor(prev, 'origin'))}
      onFocus={showFocus}
      onCopy={() => result?.found && data.onCopy(slimeCopyText(result), t('Coordenadas del chunk copiadas'))}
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
    if (place) setTool((prev) => setNearest(prev, { origin: { x: place.x, z: place.z }, originId: id }));
  }

  return (
    <NearestToolPanel
      tool={tool}
      result={result}
      finder={finder}
      options={options}
      colors={colors.value}
      dim={dim}
      places={places}
      doubt={data.doubt}
      onTarget={(target) => {
        setTool((prev) => setNearest(prev, { target }));
        data.onShowMap();
      }}
      onOnlyUnchecked={(onlyUnchecked) => setTool((prev) => setNearest(prev, { onlyUnchecked }))}
      onStep={(delta) => setTool((prev) => stepNearest(prev, delta, nearestCount(result)))}
      onPlace={from}
      onTypePoint={(p) => type('origin', p)}
      onWait={() => setTool((prev) => waitFor(prev, 'origin'))}
      onFocus={showFocus}
      onDetail={() => hit?.item && data.onOpenStructure(hit.item)}
      onSaveMarker={() => hit && data.onNewMarker({ x: hit.x, y: null, z: hit.z, name: targetLabel(tool.target) }, dim)}
      onCopy={() => hit && data.onCopy(nearestCopyText(hit), t('Coordenadas copiadas: {coords}', { coords: nearestCopyText(hit) }))}
      onClose={end}
    />
  );
}

function BaseTool({ session, data }) {
  const { tool, setTool, result, finder, type, showFocus, end } = session;
  const { genVersion, client, typesHere, enabled, worldMarkers, me, spawn } = data;
  const options = useMemo(() => baseOptions({ dim: 'overworld', genVersion, types: typesHere, enabled }), [genVersion, typesHere, enabled]);
  const ideas = useMemo(() => baseIdeas(options), [options]);
  const biomes = useMemo(() => options.filter((o) => o.kind === 'biome' && o.id !== SEA).map((o) => o.id), [options]);
  const colors = useEngineValue(
    () => client?.call('biomeColors', { genVersion, biomes }, { priority: -40 }).then((c) => c && { ...c, [SEA]: c.ocean }) ?? null,
    [client, genVersion, biomes],
  );
  const places = useMemo(() => {
    const list = originPlaces(me, worldMarkers, 'overworld');
    if (!spawn) return list;
    const at = list[0]?.id === ME_ID ? 1 : 0;
    return [...list.slice(0, at), { id: SPAWN_ID, label: t('Spawn'), x: spawn.x, z: spawn.z }, ...list.slice(at)];
  }, [me, worldMarkers, spawn]);
  const [saving, setSaving] = useState(false);
  const place = result?.place ?? null;

  function from(id) {
    const p = id === 'center' ? data.centerOfView() : places.find((q) => q.id === id);
    if (p) setTool((prev) => setBase(prev, { origin: { x: p.x, z: p.z }, originId: id }));
  }
  async function save() {
    if (!place || saving) return;
    setSaving(true);
    await data.onSaveSpot(baseMarker(place));
    setSaving(false);
  }

  return (
    <BaseToolPanel
      tool={tool}
      result={result}
      finder={finder}
      options={options}
      ideas={ideas}
      colors={colors.value}
      places={places}
      doubt={data.doubt}
      saved={Boolean(place) && worldMarkers.some((m) => m.dim === 'overworld' && m.x === place.x && m.z === place.z)}
      onIdea={(wishes) => {
        setTool((prev) => setBase(prev, { wishes }));
        data.onShowMap();
      }}
      onAdd={(wish) => {
        setTool((prev) => addWish(prev, wish));
        data.onShowMap();
      }}
      onRemove={(wish) => setTool((prev) => setBase(prev, { wishes: prev.wishes.filter((w) => !sameTarget(w, wish)) }))}
      onNear={(near) => setTool((prev) => setBase(prev, { near }))}
      onShow={(at) => setTool((prev) => showPlace(prev, at))}
      onPlace={from}
      onTypePoint={(p) => type('origin', p)}
      onWait={() => setTool((prev) => waitFor(prev, 'origin'))}
      onFocus={showFocus}
      onDetail={data.onOpenStructure}
      onSave={save}
      onCopy={() => place && data.onCopy(baseCopyText(place), t('Coordenadas copiadas: {coords}', { coords: baseCopyText(place) }))}
      onClose={end}
    />
  );
}

/** Desde cuántos bloques se ofrece el atajo por el Nether. Más cerca, armar dos portales tarda más que caminar. */
const NETHER_WORTH = 300;

function HereTool({ session, data }) {
  const { tool, setTool, result, showFocus, end } = session;
  const { dim, worldMarkers } = data;
  const [saving, setSaving] = useState(false);
  const byNether = result && tool.me.dim !== 'end' && result.dest.dim !== 'end' && result.travel?.distance >= NETHER_WORTH;

  async function died() {
    if (!tool.me || saving) return;
    setSaving(true);
    const marker = await data.onCreateMarker(deathMarker(tool.me, new Date()));
    setSaving(false);
    // Al reaparecer se escribe la posición nueva, y el camino de regreso ya está puesto.
    if (marker) setTool((prev) => setDestination(prev, marker, marker.dim, { markerId: marker.id, death: true }));
  }

  return (
    <HereToolPanel
      tool={tool}
      result={result}
      dim={dim}
      markers={worldMarkers}
      saving={saving}
      onHere={(point, where) => {
        setTool((prev) => setMe(prev, point, where));
        if (where !== dim) data.onDim(where, point);
        data.onShowMap();
      }}
      onClear={() => setTool((prev) => setMe(prev, null))}
      onDest={(m) => setTool((prev) => setDestination(prev, m, m?.dim, { markerId: m?.id }))}
      onWait={() => setTool((prev) => waitFor(prev, 'dest'))}
      onFocus={() => (tool.me.dim === dim ? showFocus() : data.onDim(tool.me.dim, tool.me))}
      onNether={byNether ? () => data.onNether(tool.me, result.dest, { markerId: tool.dest.markerId, type: tool.dest.type }) : undefined}
      game={
        data.readPlayer && {
          read: data.readPlayer,
          onFound: (place) => setTool((prev) => (prev?.me ? prev : setMe(prev, place, place.dim))),
          onBed: (bed) => {
            setTool((prev) => setDestination(prev, bed, bed.dim, { bed: true }));
            data.onShowMap();
          },
          onSaveBed: data.onSaveSpot,
        }
      }
      onSaveMarker={() => data.onNewMarker({ x: tool.me.x, y: null, z: tool.me.z }, tool.me.dim)}
      onDied={died}
      onClose={end}
    />
  );
}

function MarkersTool({ session, data }) {
  const { tool, setTool, result, end } = session;
  const { dim, me, center, worldMarkers } = data;
  const { category, sort } = tool;
  const groups = useMemo(() => markerGroups(worldMarkers, { dim, category, sort, me, center }), [worldMarkers, dim, category, sort, me, center]);
  return (
    <MarkersToolPanel
      tool={tool}
      result={result}
      groups={groups}
      me={me}
      onSet={(patch) => setTool((prev) => setMarkerList(prev, patch))}
      onToggle={(id) => setTool((prev) => togglePicked(prev, id))}
      onShow={data.onShowMarker}
      onChange={data.onChangeMarkers}
      onRemove={data.onRemoveMarkers}
      onAdd={() => data.onNewMarker({ ...data.centerOfView(), y: null }, dim)}
      onPasteList={data.onPasteList}
      onClose={end}
    />
  );
}

function RouteTool({ session, data }) {
  const { tool, setTool, result, type, end } = session;
  const { dim, me, worldMarkers, zoneItems } = data;
  const places = useMemo(() => originPlaces(me, worldMarkers, dim), [me, worldMarkers, dim]);
  const pending = useMemo(() => pendingStops(zoneItems, tool), [zoneItems, tool]);
  return (
    <RouteToolPanel
      tool={tool}
      result={result}
      pending={pending.length}
      places={places}
      doubt={data.doubt}
      onAddPending={() => setTool((prev) => ({ ...addStops(prev, pending), waiting: null }))}
      onWait={(key) => setTool((prev) => waitFor(prev, key))}
      onPlace={(id) => {
        const place = id === 'center' ? data.centerOfView() : places.find((p) => p.id === id);
        if (place) setTool((prev) => setRoute(prev, { origin: { x: place.x, z: place.z }, originId: id }));
      }}
      onTypePoint={(p) => type('origin', p)}
      onBack={(back) => setTool((prev) => setRoute(prev, { back }))}
      onShow={(place) => {
        if (place.item) {
          data.onShowPoints(dim, [place]);
          data.onOpenStructure(place.item);
        } else if (place.marker) data.onShowMarker(place.marker);
        else data.onShowPoints(dim, [place]);
      }}
      onGo={(place) => data.onGo(place, { markerId: place.marker?.id ?? null, type: place.item?.type ?? null })}
      onVisited={(place, done) => setTool((prev) => setVisited(prev, place.stop, done, place.item?.status))}
      onRemove={(place) => setTool((prev) => removeStop(prev, place.stop))}
      onClear={() => setTool((prev) => setRoute(prev, { stops: [] }))}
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

function ZoneTool({ session, data }) {
  const { tool, draw, end } = session;
  const { worldMarkers } = data;
  const inside = useZoneContents({ ...data.zoneContents, zone: tool.zone, zoneId: tool.editing?.id ?? null });
  const suggested = useMemo(() => suggestedName(tool, { markers: worldMarkers, structures: inside.items }), [tool, worldMarkers, inside]);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    // Si se pudo, la herramienta ya se cerró, salvo que mientras tanto la hayas cambiado.
    await data.onSaveZone(tool, tool.name?.trim() || suggested);
    setSaving(false);
  }

  return (
    <ZoneToolPanel
      tool={tool}
      touch={data.touch}
      inside={inside}
      me={data.me?.dim === tool.dim ? data.me : null}
      suggested={suggested}
      saving={saving}
      centerOfView={data.centerOfView}
      onChange={draw.onChange}
      onDim={(next) => data.onDim(next)}
      onSave={save}
      onClose={end}
    />
  );
}

const PANELS = { nearest: NearestTool, base: BaseTool, here: HereTool, markers: MarkersTool, measure: MeasureTool, nether: NetherTool, pick: PickTool, portals: PortalsTool, route: RouteTool, slime: SlimeTool, zone: ZoneTool };

export default function ToolPanel({ session, data }) {
  // Al abrirla desde un menú o volver del detalle de un pin, el botón que se tocó ya no existe: el
  // foco va al título. Después de que el menú se quita, que puede ser en otra vuelta.
  useEffect(() => {
    const timer = setTimeout(rescueFocus, 0);
    return () => clearTimeout(timer);
  }, [session.tool.id]);
  const Panel = PANELS[session.tool.id];
  return <Panel session={session} data={data} />;
}
