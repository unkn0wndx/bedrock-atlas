// Las pantallas de la app, en el orden de la barra lateral (Sidebar.jsx). Aparte para que las
// pruebas de Node la lean: cada pantalla necesita su ficha en core/guide/features.mjs.

import { perLanguage, t } from '../../../core/i18n/index.mjs';

export const NAV_ITEMS = perLanguage(() => [
  { id: 'home', label: t('Inicio'), icon: 'home' },
  { id: 'map', label: t('Mapa'), icon: 'map' },
  { id: 'worlds', label: t('Mis mundos'), icon: 'worlds' },
  { id: 'backups', label: t('Respaldos'), icon: 'backups' },
  { id: 'guide', label: t('Guía'), icon: 'guide' },
  { id: 'settings', label: t('Ajustes'), icon: 'settings' },
]);
