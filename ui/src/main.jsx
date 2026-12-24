import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import './styles/tokens.css';
import App from './App.jsx';
import { applyLanguage, rememberedLanguage } from './components/language.js';

// Antes de dibujar, para que nada salga un momento en otro idioma.
await applyLanguage(rememberedLanguage()).catch((err) => console.error('[atlas] No se pudo cargar el idioma:', err));

createRoot(document.getElementById('root')).render(<App />);
