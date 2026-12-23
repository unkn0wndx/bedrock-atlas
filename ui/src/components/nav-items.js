// Las pantallas de la app, en el orden de la barra lateral (Sidebar.jsx). Aparte para que las
// pruebas de Node la lean: cada pantalla necesita su ficha en core/guide/features.mjs.

export const NAV_ITEMS = [
  { id: 'home', label: 'Inicio', icon: 'home' },
  { id: 'map', label: 'Mapa', icon: 'map' },
  { id: 'worlds', label: 'Mis mundos', icon: 'worlds' },
  { id: 'backups', label: 'Respaldos', icon: 'backups' },
  // En el teléfono la barra de abajo no tiene lugar para la guía: se abre desde Inicio.
  { id: 'guide', label: 'Guía', icon: 'guide', phone: false },
  { id: 'settings', label: 'Ajustes', icon: 'settings' },
];
