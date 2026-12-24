// Lo que se puede tocar en la portada de la Guía sin escribir: situaciones comunes y la página
// que las resuelve, ya abierta en su tema. coverage.test.mjs revisa que existan.

import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/** @type {() => readonly { id: string, label: string, page: string, params?: object }[]} */
export const SITUATIONS = perLanguage(() => Object.freeze([
  { id: 'died', label: t('Me morí'), page: 'died-here' },
  { id: 'diamonds', label: t('¿Dónde hay diamantes?'), page: 'mining', params: { ore: 'diamond' } },
  { id: 'far', label: t('Mi granja queda muy lejos'), page: 'nether-shortcut' },
  { id: 'villager', label: t('Mi aldeano no trabaja'), page: 'villagers', params: { view: 'how' } },
  { id: 'devices', label: t('Quiero verlo en otro dispositivo'), page: 'sync-setup' },
]));
