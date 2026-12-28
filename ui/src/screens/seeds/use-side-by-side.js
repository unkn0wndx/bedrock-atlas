// i18n: archivo sin textos
// ¿Lo que se pide y las semillas van lado a lado? El mismo corte está en seeds.css.

import { useSyncExternalStore } from 'react';

const WIDE = typeof window === 'undefined' ? null : window.matchMedia('(min-width: 900.02px)');

const subscribe = (onChange) => {
  WIDE?.addEventListener('change', onChange);
  return () => WIDE?.removeEventListener('change', onChange);
};

export const useSideBySide = () => useSyncExternalStore(subscribe, () => Boolean(WIDE?.matches));
