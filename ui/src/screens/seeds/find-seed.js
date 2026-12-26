// Cómo se llega a "Buscar una semilla" (SeedFinder.jsx): `navigate('worlds', FIND_SEED())`. Vive dentro de
// Mis mundos; con `from` se regresa a otra pantalla.

import { t } from '../../../../core/i18n/index.mjs';

export const FIND_SEED = (from = { screen: 'worlds', label: t('Mis mundos') }) => ({ params: { open: 'seeds' }, returnTo: from });
