import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import './styles/tokens.css';
import { atlas } from './api/atlas.js';
import { applyLanguage, rememberedLanguage } from './components/language.js';
import { t } from '../../core/i18n/index.mjs';

// La ventana compañera es esta misma página con una marca en la dirección (app/electron/companion.mjs). Cada
// una carga solo lo suyo: la compañera abre sin el mapa ni el motor (ADR 0039).
const companion = new URLSearchParams(window.location.search).get('ventana') === 'companera';
const loading = companion ? import('./companion/CompanionApp.jsx') : import('./App.jsx');
loading.catch(() => {}); // lo dice el await de abajo

// Antes de dibujar, para que nada salga un momento en otro idioma.
await applyLanguage(rememberedLanguage()).catch((err) => console.error('[atlas] No se pudo cargar el idioma:', err));
const { default: App } = await loading;

/** La app abrió sin lo que lee y guarda los datos: se dice, en lugar de enseñar una app vacía. */
function NoData() {
  return (
    <div className="app-message" role="alert">
      <p className="strong">{t('No se pudieron abrir tus datos.')}</p>
      <p className="muted">{t('A la app le falta la parte que los lee. No se borró nada. Cierra Bedrock Atlas y ábrelo otra vez; si sigue igual, instálalo de nuevo sin quitar el que tienes.')}</p>
    </div>
  );
}

createRoot(document.getElementById('root')).render(atlas ? <App /> : <NoData />);
