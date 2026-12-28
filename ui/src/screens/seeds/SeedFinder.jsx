// "Buscar una semilla", dentro de Mis mundos: dices qué quieres cerca del spawn, o que quieres empezar en una
// isla, y prueba semillas hasta encontrar algunas. Cada una se ve en miniatura con lo que tiene cerca, y se agrega como cualquier mundo.
// Qué se puede pedir y cómo se busca: ui/src/map/seed-search.mjs. Con menos texto que las herramientas del
// mapa, pero con sus mismas piezas (TargetPicker.jsx). Primero va lo que se quiere cerca, y "Buscar" se queda
// siempre a la vista. Mientras no se busca nada, las ideas llenan el lugar de los resultados (IdeaCards.jsx).

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { genForGame, loadGenVersions } from '../../api/generations.js';
import { calmBehavior } from '../../components/calm-scroll.js';
import { copyText } from '../../components/clipboard.js';
import { formatNumber, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';
import Icon from '../../components/Icon.jsx';
import { keepFocus } from '../../components/keep-focus.js';
import Select from '../../components/Select.jsx';
import { mapPreview } from '../../components/map-image.js';
import { NEAR_CHOICES } from '../../map/base-tool.mjs';
import { Icon as MapIcon, StructureIcon } from '../../map/icons.jsx';
import { MAX_WISHES } from '../../map/map-tools.mjs';
import { formatBlocks } from '../../map/measure.mjs';
import { ISLAND_SIZES, addSeedWish, inSea, islandSize, mayNotExist, previewView, sameWish, seedHitText, seedIdeas, seedOptions, seedWishLabel } from '../../map/seed-search.mjs';
import { withImageEngine } from '../../map/shared-engines.js';
import { isListedType } from '../../map/structure-types.mjs';
import SharedWorldDialog from '../dialogs/SharedWorldDialog.jsx';
import { versionOptions } from '../dialogs/world-form.js';
import TargetPicker, { TargetIcon } from '../map/TargetPicker.jsx';
import IdeaCards from './IdeaCards.jsx';
import '../map/map-tools.css';
import '../tools/tools.css';
import { useSeedSearch } from './use-seed-search.js';
import { useSideBySide } from './use-side-by-side.js';
import './seeds.css';

const sameQuery = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wishKey = (w) => `${w.kind}|${w.id}|${w.want ?? ''}`;

const ISLAND_TEXTS = perLanguage(() => ({
  any: { choice: t('Cualquiera||tamaño de isla') },
  small: { choice: t('Chica||tamaño de isla'), start: t('Empiezas en una isla chica') },
  medium: { choice: t('Mediana||tamaño de isla'), start: t('Empiezas en una isla mediana') },
  large: { choice: t('Grande||tamaño de isla'), start: t('Empiezas en una isla grande') },
}));
/** El largo sale de cuadros de 64 bloques: no hay que decirlo como si fuera exacto. */
const about = (blocks) => Math.round(blocks / 50) * 50;

/** Lo que hay en la superficie con una generación, y el color de cada bioma en el mapa. */
function useOffer(genVersion) {
  const [offer, setOffer] = useState({ options: [], colors: null });
  useEffect(() => {
    if (!genVersion) return undefined;
    let alive = true;
    withImageEngine(async (client) => {
      const types = await client.call('typesHere', { world: { seed: '0', genVersion }, dim: 'overworld' }, { priority: -20 });
      const options = seedOptions({ genVersion, types: (types ?? []).filter(isListedType) });
      const biomes = options.filter((o) => o.kind === 'biome' && o.id !== 'any_ocean').map((o) => o.id);
      const colors = await client.call('biomeColors', { genVersion, biomes }, { priority: -20 });
      return { options, colors: colors && { ...colors, any_ocean: colors.ocean } };
    }).then(
      (next) => alive && setOffer(next),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [genVersion]);
  return offer;
}

/** Lo que mide el pedazo de mapa, en píxeles de su imagen; en la tarjeta se estira a lo ancho. */
const PREVIEW = Object.freeze({ width: 400, height: 225 });

/** El mapa con el lugar de cada cosa: cabe todo lo que se pidió. Es decorativo: abajo se dice. */
function SeedPreview({ found, query }) {
  const { seed, spawn, near } = found;
  const { genVersion } = query;
  const [image, setImage] = useState(null);
  const { dim, cx, cz, bpp } = previewView(found, query, PREVIEW);
  useEffect(() => {
    let url = null;
    let alive = true;
    mapPreview({ seed, genVersion }, { dim, cx, cz, bpp }, PREVIEW).then(
      (made) => {
        url = made.url;
        if (alive) setImage(made);
        else URL.revokeObjectURL(url);
      },
      () => {}, // sin imagen se queda el fondo
    );
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [seed, genVersion, dim, cx, cz, bpp]);
  const across = (px) => `${(px / PREVIEW.width) * 100}%`;
  const down = (px) => `${(px / PREVIEW.height) * 100}%`;
  const at = (p) => ({ left: `calc(50% + ${across((p.x - cx) / bpp)})`, top: `calc(50% + ${down((p.z - cz) / bpp)})` });
  return (
    <div className="seed-preview" aria-hidden="true">
      {image && <img src={image.url} alt="" draggable={false} style={{ left: `calc(50% + ${across(image.left)})`, top: `calc(50% + ${down(image.top)})`, width: across(image.width), height: down(image.height) }} />}
      <span className="seed-pin seed-spawn" style={at(spawn)}>
        <MapIcon name="spawn" size={20} />
      </span>
      {query.wishes.map((wish, i) => (
        <span key={wishKey(wish)} className="seed-pin" data-kind={wish.kind} style={at(near[i])}>
          {wish.kind === 'structure' && <StructureIcon type={wish.id} size={24} />}
        </span>
      ))}
    </div>
  );
}

function Result({ found, query, colors, onOpen, onCopy }) {
  const { seed, spawn, near, island } = found;
  return (
    <li className="world-card">
      <SeedPreview found={found} query={query} />
      <div className="world-card-body">
        <div className="world-card-title-row">
          <span className="world-card-name input-mono">{seed}</span>
          <button type="button" className="btn-icon" aria-label={t('Copiar la semilla {seed}', { seed })} title={t('Copiar semilla')} onClick={() => onCopy(seed)}>
            <Icon name="copy" size={16} />
          </button>
        </div>
        <ul className="seed-near">
          {island && (
            <li>
              <span className="map-search-icon" aria-hidden="true">
                <MapIcon name="spawn" size={24} />
              </span>
              <span>
                <strong>{ISLAND_TEXTS()[islandSize(island)].start}</strong>
                <span className="small muted">{t('Mide unos {distance} de largo', { distance: formatBlocks(about(island.length)) })}</span>
              </span>
            </li>
          )}
          {query.wishes.map((wish, i) => (
            <li key={wishKey(wish)}>
              <TargetIcon target={wish} colors={colors} />
              <span>
                <strong>{seedWishLabel(wish)}</strong>
                <span className="small muted">
                  {seedHitText(spawn, near[i])}
                  {island && ` · ${inSea(wish) ? t('En el mar') : t('En la isla')}`}
                  {mayNotExist(wish) && ` · ${t('Puede no existir')}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn world-card-open" aria-label={t('Agregar la semilla {seed} y ver su mapa', { seed })} onClick={() => onOpen(seed)}>
          <Icon name="map" size={16} />
          {t('Agregar y ver el mapa')}
        </button>
      </div>
    </li>
  );
}

/** Cómo va la búsqueda, en una frase. */
function progressText({ running, found, checked, end, query }) {
  const n = formatNumber(checked);
  if (running) return found.length ? tn(found.length, 'Buscando… {n} encontrada de {checked} revisadas.', 'Buscando… {n} encontradas de {checked} revisadas.', { n: formatNumber(found.length), checked: n }) : t('Buscando… {checked} semillas revisadas.', { checked: n });
  if (found.length && !query.wishes.length) return tn(found.length, '{n} semilla encontrada de {checked} revisadas.', '{n} semillas encontradas de {checked} revisadas.', { n: formatNumber(found.length), checked: n });
  if (found.length) return tn(found.length, '{n} semilla encontrada de {checked} revisadas. Primero, las que tienen todo más cerca.', '{n} semillas encontradas de {checked} revisadas. Primero, las que tienen todo más cerca.', { n: formatNumber(found.length), checked: n });
  if (end === 'time' && query.island) return t('Ninguna de {checked} semillas empieza en una isla así. Pide menos cosas, más lejos del spawn u otro tamaño de isla.', { checked: n });
  if (end === 'time') return t('Ninguna de {checked} semillas tiene todo eso tan cerca. Pide menos cosas, o más lejos del spawn.', { checked: n });
  return t('Búsqueda detenida: {checked} semillas revisadas.', { checked: n });
}

/**
 * @param {{
 *   worlds: import('../../../../core/api/contract.mjs').World[],
 *   gameVersion: string|null,        la del mundo actual: con la que seguramente se juega
 *   onOpenWorld: (id: string) => void,
 *   onWorldsChanged: () => Promise<unknown>|void,
 * }} props
 */
export default function SeedFinder({ worlds, gameVersion, onOpenWorld, onWorldsChanged }) {
  const search = useSeedSearch();
  const [genVersions, setGenVersions] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [version, setVersion] = useState(() => search.query?.gameVersion ?? null);
  const [near, setNear] = useState(() => search.query?.near ?? NEAR_CHOICES[1]);
  const [wishes, setWishes] = useState(() => search.query?.wishes ?? []);
  const [island, setIsland] = useState(() => search.query?.island ?? null);
  const [picking, setPicking] = useState(false);
  const [opening, setOpening] = useState(null);
  const [message, setMessage] = useState('');
  const versionId = useId();
  const nearId = useId();
  const startId = useId();
  const sizeId = useId();
  const missingId = useId();
  const wishesId = useId();
  const side = useSideBySide();
  const askRef = useRef(null);
  const resultsRef = useRef(null);
  const headRef = useRef(null);

  useEffect(() => {
    let alive = true;
    loadGenVersions().then(
      (list) => alive && setGenVersions(list),
      () => alive && setLoadFailed(true),
    );
    headRef.current?.focus({ preventScroll: true });
    return () => {
      alive = false;
    };
  }, []);

  const versions = useMemo(() => (genVersions ? versionOptions(genVersions, null) : []), [genVersions]);
  // La de tu mundo si está en la lista; si no, la más nueva.
  const chosen = version ?? (versions.includes(gameVersion) ? gameVersion : versions[0] ?? null);
  const genVersion = genVersions && chosen ? genForGame(genVersions, chosen) : null;
  const { options, colors } = useOffer(genVersion);
  const ideas = useMemo(() => seedIdeas(options, island), [options, island]);
  // Con otra versión puede que algo ya no exista.
  const asked = options.length ? wishes.filter((w) => options.some((o) => sameWish(o, w))) : wishes;
  const query = { gameVersion: chosen, genVersion, near, wishes: asked, island };
  const same = Boolean(search.query) && sameQuery(search.query, query);

  // Sin resultados todavía, las ideas van a la derecha, con su dibujo; en una ventana angosta, arriba de todo.
  const ideasAside = side && !search.query;
  const showIdeas = !asked.length && !ideasAside && ideas.length > 0;
  const nothingAsked = !asked.length && !island;

  /** Lo que se tocó desaparece (una idea, "Quitar", la lista): el foco pasa a "Buscar". */
  const settle = () => keepFocus({ currentTarget: askRef.current }, 'section', '.seed-go button:not(:disabled), .seed-idea');

  // En una ventana angosta los resultados quedan abajo: al buscar, se baja hasta ellos.
  useEffect(() => {
    const results = resultsRef.current;
    if (search.running && results.getBoundingClientRect().top > window.innerHeight / 2) results.scrollIntoView({ block: 'start', behavior: calmBehavior() });
  }, [search.running]);
  function start(next = query) {
    setPicking(false);
    search.start(next);
  }
  function startIdea(idea) {
    const place = idea.island ? island ?? idea.island : null;
    setWishes(idea.wishes);
    setIsland(place);
    start({ ...query, wishes: idea.wishes, island: place });
    settle();
  }
  function open(seed) {
    const known = worlds.find((w) => w.seed === seed && w.genVersion === search.query.genVersion && !w.isCustomMap);
    if (known) onOpenWorld(known.id);
    else setOpening({ seed, genVersion: search.query.genVersion, gameVersion: search.query.gameVersion, place: null });
  }

  return (
    <div className="screen seed-screen">
      <div className="page seed-page">
        <header className="page-header">
          <div className="page-intro">
            <h1 className="page-title" ref={headRef} tabIndex={-1}>
              {t('Buscar una semilla')}
            </h1>
            <p className="page-lead">{t('Di qué quieres cerca del spawn, donde empieza tu mundo, y pruebo semillas hasta encontrar algunas. Todo se calcula en este dispositivo, sin internet.')}</p>
          </div>
        </header>

        <div className="seed-layout">
          <section className="seed-ask" ref={askRef} aria-label={t('Qué quieres cerca del spawn')}>
            <div className="seed-fields">
              {loadFailed && (
                <div className="notice notice-error" role="alert">
                  <span>{t('No se pudo iniciar el motor del mapa')}</span>
                </div>
              )}
              {asked.length > 0 && (
                <div className="field">
                  <span id={wishesId} className="field-label">
                    {t('Lo que quieres cerca')}
                  </span>
                  <ul className="map-base-wishes" aria-labelledby={wishesId}>
                    {asked.map((wish) => (
                      <li key={wishKey(wish)} className="map-base-wish">
                        <TargetIcon target={wish} colors={colors} />
                        <span className="map-base-wish-text">
                          <strong>{seedWishLabel(wish)}</strong>
                        </span>
                        <button
                          type="button"
                          className="btn-icon"
                          aria-label={t('Quitar {name}', { name: seedWishLabel(wish) })}
                          title={t('Quitar')}
                          onClick={() => {
                            setWishes(asked.filter((w) => !sameWish(w, wish)));
                            settle();
                          }}
                        >
                          <Icon name="close" size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {showIdeas && (
                <div className="map-base-ideas" role="group" aria-label={t('Ideas para empezar')}>
                  <span className="map-label" aria-hidden="true">
                    {t('Ideas para empezar')}
                  </span>
                  <div className="seed-ideas">
                    {ideas.map((idea) => (
                      <button key={idea.id} type="button" className="btn seed-idea" onClick={() => startIdea(idea)}>
                        <span className="map-base-idea-icons">
                          {idea.wishes.map((w) => (
                            <TargetIcon key={w.id} target={w} colors={colors} />
                          ))}
                        </span>
                        {idea.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {asked.length > 0 && asked.length < MAX_WISHES && !picking && (
                <button type="button" className="btn" onClick={() => setPicking(true)}>
                  <Icon name="plus" size={16} />
                  {t('Agregar otra cosa')}
                </button>
              )}
              {asked.length < MAX_WISHES ? (
                options.length > 0 && (picking || !asked.length) && (
                  <TargetPicker
                    label={island ? t('Qué quieres en la isla') : asked.length ? t('Qué más quieres cerca') : showIdeas ? t('O elige tú qué quieres cerca') : t('Qué quieres cerca del spawn')}
                    options={options.filter((o) => !asked.some((w) => sameWish(w, o)))}
                    colors={colors}
                    dim="overworld"
                    hint={t('Aquí solo sale lo de la superficie: prueba con otro nombre.')}
                    takeFocus={picking}
                    onCancel={picking ? () => setPicking(false) : undefined}
                    onPick={(wish) => {
                      setWishes(addSeedWish(asked, wish));
                      setPicking(false);
                      settle();
                    }}
                  />
                )
              ) : (
                <p className="field-help">{t('Se pueden pedir hasta {max} cosas a la vez.', { max: MAX_WISHES })}</p>
              )}

              <div className="field">
                <span id={nearId} className="field-label">
                  {t('Bloques desde el spawn, como mucho')}
                </span>
                <div className="segmented" role="group" aria-labelledby={nearId}>
                  {NEAR_CHOICES.map((n) => (
                    <button key={n} type="button" aria-pressed={near === n} onClick={() => setNear(n)}>
                      {formatNumber(n)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span id={startId} className="field-label">
                  {t('Dónde empiezas')}
                </span>
                <div className="segmented" role="group" aria-labelledby={startId}>
                  <button type="button" aria-pressed={!island} onClick={() => setIsland(null)}>
                    {t('Donde sea')}
                  </button>
                  <button type="button" aria-pressed={Boolean(island)} onClick={() => setIsland(island ?? 'any')}>
                    {t('En una isla')}
                  </button>
                </div>
              </div>
              {island && (
                <div className="field">
                  <span id={sizeId} className="field-label">
                    {t('Tamaño de la isla')}
                  </span>
                  <div className="segmented" role="group" aria-labelledby={sizeId}>
                    {ISLAND_SIZES.map((size) => (
                      <button key={size} type="button" aria-pressed={island === size} onClick={() => setIsland(size)}>
                        {ISLAND_TEXTS()[size].choice}
                      </button>
                    ))}
                  </div>
                  <p className="field-help">{t('Una chica mide hasta unos {small} bloques de largo; una grande, más de {large}.', { small: formatNumber(500), large: formatNumber(1000) })}</p>
                  <p className="field-help">{t('Todo sale en la misma isla. Lo del mar, como naufragios y monumentos, se busca alrededor.')}</p>
                </div>
              )}
              <div className="field">
                <label htmlFor={versionId} className="field-label">
                  {t('Versión del juego')}
                </label>
                <Select id={versionId} options={versions.map((v) => ({ value: v, label: v }))} value={chosen ?? ''} disabled={!versions.length} onChange={setVersion} />
              </div>
            </div>

            <div className="seed-go">
              {!search.running && nothingAsked && (
                <p id={missingId} className="field-help">
                  {t('Falta decir qué quieres cerca o que empiezas en una isla.')}
                </p>
              )}
              {search.running ? (
                <button type="button" className="btn" onClick={search.stop}>
                  {t('Detener')}
                </button>
              ) : (
                <button type="button" className="btn btn-primary" disabled={nothingAsked || !genVersion} aria-describedby={nothingAsked ? missingId : undefined} onClick={() => (same && search.found.length ? search.more() : start())}>
                  <Icon name="search" size={16} />
                  {same && search.found.length ? t('Buscar más') : t('Buscar')}
                </button>
              )}
            </div>
          </section>

          <section className="seed-results" ref={resultsRef} aria-label={t('Semillas encontradas')} aria-busy={search.running}>
            {search.query ? (
              <>
                <p className="seed-progress" role="status">
                  {search.error ? t('No se pudo buscar: {error}', { error: search.error }) : progressText(search)}
                </p>
                {!same && !search.running && <p className="field-help">{t('Cambiaste lo que pides: toca «Buscar» para buscar otra vez.')}</p>}
                <ul className="world-grid seed-list">
                  {search.found.map((found) => (
                    <Result
                      key={found.seed}
                      found={found}
                      query={search.query}
                      colors={colors}
                      onOpen={open}
                      onCopy={async (seed) => setMessage((await copyText(seed)) ? t('Semilla {seed} copiada', { seed }) : t('No se pudo copiar la semilla.'))}
                    />
                  ))}
                </ul>
                {search.found.length > 0 && (
                  <p className="field-help">{t('El spawn y el terreno son aproximados: en el juego puedes aparecer a unos bloques de donde dice el mapa. Las semillas sirven para la versión {version}, a {near} o menos del spawn.', { version: search.query.gameVersion, near: formatBlocks(search.query.near) })}</p>
                )}
              </>
            ) : (
              <>
                {ideasAside && <IdeaCards ideas={island ? ideas : [...ideas, ...seedIdeas(options, 'any').filter((idea) => !ideas.some((i) => i.id === idea.id))]} colors={colors} onPick={startIdea} />}
                <p className="muted">{t('Aquí salen las semillas. Son números cortos, fáciles de escribir en cualquier plataforma.')}</p>
              </>
            )}
            <p className="seed-message" role="status">
              {message}
            </p>
          </section>
        </div>

        <SharedWorldDialog
          shared={opening}
          found
          worlds={worlds}
          onClose={() => setOpening(null)}
          onAdded={async (world) => {
            await onWorldsChanged?.();
            onOpenWorld(world.id);
          }}
        />
      </div>
    </div>
  );
}
