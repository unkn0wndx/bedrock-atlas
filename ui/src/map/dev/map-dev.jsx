// Página de desarrollo: la pantalla del mapa sola, sin el armazón de la app.
// Abre http://localhost:5173/map-dev.html con `npm run dev:ui`.
//
// Parámetros de la URL:
//   ?empty   muestra el estado sin mundo
//   ?seed=…  ?gen=…  cambia la seed o la generación del mundo de ejemplo
//   ?unreliable  prende "Poco confiables" desde los ajustes

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '../../styles/tokens.css';
import MapScreen from '../../screens/MapScreen.jsx';
import { installMemoryAtlas } from './memory-atlas.mjs';

// Solo aquí: si no hay window.atlas (navegador sin Electron), se usa uno en memoria.
if (!window.atlas) installMemoryAtlas();

function DevApp() {
  const params = new URLSearchParams(window.location.search);
  const [world, setWorld] = useState(undefined);
  const [settings, setSettings] = useState(null);
  const [screen, setScreen] = useState('map');

  useEffect(() => {
    Promise.all([window.atlas.worlds.list(), window.atlas.settings.get()]).then(([worlds, s]) => {
      const w = worlds[0] ?? null;
      if (w && params.get('seed')) w.seed = params.get('seed');
      if (w && params.get('gen')) w.genVersion = params.get('gen');
      setWorld(w);
      setSettings(params.has('unreliable') ? { ...s, showUnreliable: true } : s);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (world === undefined) return null;
  if (screen !== 'map') {
    return (
      <div style={{ padding: 24 }}>
        <p>La pantalla pidió ir a “{screen}”.</p>
        <button type="button" onClick={() => setScreen('map')}>
          Volver al mapa
        </button>
      </div>
    );
  }
  return <MapScreen world={params.has('empty') ? null : world} settings={settings} onNavigate={setScreen} onSettingsChanged={setSettings} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <main style={{ height: '100vh', overflow: 'hidden' }}>
      <DevApp />
    </main>
  </StrictMode>,
);
