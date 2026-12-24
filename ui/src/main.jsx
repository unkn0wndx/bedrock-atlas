import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import './styles/tokens.css';
import { atlas } from './api/atlas.js';
import App from './App.jsx';
import { applyLanguage, rememberedLanguage } from './components/language.js';
import { t } from '../../core/i18n/index.mjs';

// Antes de dibujar, para que nada salga un momento en otro idioma.
await applyLanguage(rememberedLanguage()).catch((err) => console.error('[atlas] No se pudo cargar el idioma:', err));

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
