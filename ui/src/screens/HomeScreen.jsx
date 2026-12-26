// Inicio: buscar por lo que te pasó, la barra rápida, seguir donde te quedaste, lo que te falta
// completar, lo último que hiciste y las guías del juego. Sin mundos, "Aquí va tu mundo". Las
// partes están en screens/home/.

import { useState } from 'react';
import { useBackHandler } from '../components/back-button.js';
import WorldSwitch from '../components/WorldSwitch.jsx';
import { usePhoneLayout } from '../components/phone.js';
import { openFeature } from './guide/open-feature.js';
import ContinueCard from './home/ContinueCard.jsx';
import { usePlatform } from '../api/capabilities.js';
import DataCareNotice from './home/DataCareNotice.jsx';
import FirstWorld from './home/FirstWorld.jsx';
import { GuidesCard, NewsCard, PendingCard, RecentCard, StartCard } from './home/HomeCards.jsx';
import HomeSearch from './home/HomeSearch.jsx';
import NewVersionNotice from './home/NewVersionNotice.jsx';
import QuickBar from './home/QuickBar.jsx';
import WebNotices from './home/WebNotices.jsx';
import { useLastPlace, useWorldNotes } from './home/use-world-notes.js';
import './guides/kit/guides.css';
import './home/home.css';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

/**
 * @param {{
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   params: { text?: string }|null,  lo que se estaba buscando, al regresar de un resultado
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   settings: import('../../../core/api/contract.mjs').Settings,
 *   backupStatus: import('../../../core/api/contract.mjs').BackupStatus|null,
 *   dataVersion: number,
 *   onNavigate: (screen: string, to?: object) => void,
 *   onOpenWorld: (id: string) => void,
 *   onSwitchWorld: (id: string) => void,
 *   onWorldsChanged: () => Promise<void>,
 * }} props
 */
export default function HomeScreen({ world, worlds, params, settings, dataVersion, onNavigate, onOpenWorld, onSwitchWorld, onWorldsChanged }) {
  if (!world) return <FirstWorld onNavigate={onNavigate} onOpenWorld={onOpenWorld} onWorldsChanged={onWorldsChanged} />;
  return <WorldHome key={world.id} world={world} worlds={worlds} onSwitchWorld={onSwitchWorld} startText={params?.text ?? ''} settings={settings} dataVersion={dataVersion} onNavigate={onNavigate} />;
}

const HERE = perLanguage(() => ({ screen: 'home', label: t('Inicio') }));

function WorldHome({ world, worlds, startText, settings, dataVersion, onNavigate, onSwitchWorld }) {
  const phone = usePhoneLayout();
  const platform = usePlatform();
  const [text, setText] = useState(startText);
  const notes = useWorldNotes(world.id, dataVersion);
  const place = useLastPlace(world);

  const searching = text.trim() !== '';
  const toMap = (intent = null) => onNavigate('map', { intent });
  const show = (pick) => toMap({ type: 'pick', pick });
  // En el teléfono la Guía no está abajo: lleva su propio regreso.
  const openGuide = () => onNavigate('guide', { returnTo: phone ? HERE() : null });
  useBackHandler(searching, () => setText(''));
  const empty = notes.ready && !notes.error && !notes.marks.length && !notes.markers.length;

  const bar = (
    <QuickBar
      phone={phone}
      onPick={(feature) => (feature.id === 'guide' ? openGuide() : openFeature(feature, { world, onNavigate }))}
    />
  );
  const web = platform === 'web' && <WebNotices world={world} notes={notes} />;
  const seguir = <ContinueCard world={world} settings={settings} dataVersion={dataVersion} place={place} notes={notes} onOpen={() => toMap()} />;
  const guides = <GuidesCard onOpen={(id) => onNavigate('guide', { page: id, returnTo: HERE() })} onAll={openGuide} />;
  const activity = notes.ready && !notes.error && (
    <>
      {empty ? <StartCard world={world} onIntent={toMap} /> : <PendingCard marks={notes.marks} place={place} onShow={show} />}
      <RecentCard world={world} marks={notes.marks} markers={notes.markers} onShow={show} />
    </>
  );

  return (
    <div className="screen">
      <div className="page home" data-phone={phone || undefined}>
        <h1 className={phone ? 'visually-hidden' : 'page-title'}>{phone ? t('Inicio') : t('¿Qué quieres hacer?')}</h1>
        {phone && !searching && (
          <div className="home-top">
            <WorldSwitch world={world} worlds={worlds} onPick={onSwitchWorld} onManage={() => onNavigate('worlds')} />
            {web}
            {platform === 'android' && <NewVersionNotice />}
            {seguir}
            {bar}
          </div>
        )}
        {/* Con su key, el campo no pierde lo escrito ni el foco cuando cambia lo de alrededor. */}
        <HomeSearch key="buscar" world={world} phone={phone} text={text} dim={place.view?.dim ?? 'overworld'} onText={setText} onNavigate={onNavigate} />
        {!searching && !phone && bar}
        {!searching && notes.error && (
          <div className="notice notice-error" role="alert">
            <span>{t('No se pudieron leer tus marcas y marcadores: {error}', { error: notes.error })}</span>
          </div>
        )}
        {!searching && (platform === 'web' ? !phone && web : <DataCareNotice notes={notes} syncFolder={settings?.syncFolder} onNavigate={onNavigate} />)}
        {!searching && (
          <div className="home-columns">
            <div className="home-column">
              {!phone && seguir}
              <NewsCard world={world} onOpen={() => onNavigate('guide', { page: 'whatsnew', returnTo: HERE() })} />
              {guides}
            </div>
            <div className="home-column">{activity}</div>
          </div>
        )}
      </div>
    </div>
  );
}
