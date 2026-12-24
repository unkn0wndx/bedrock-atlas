// Dónde existe una función que no está en todas las plataformas (Feature.requires).

import { featureAvailable } from '../../../../core/guide/features.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * La marca que lleva junto a su nombre, o null. La sincronización está en la PC y en Android: solo se
 * marca en la web. Ahí, lo que sí funciona no lleva marca.
 * @param {import('../../../../core/guide/features.mjs').Feature} feature
 * @param {{ caps: import('../../../../core/api/capabilities.mjs').Capabilities, platform: import('../../../../core/api/capabilities.mjs').AppPlatform }} here
 */
export function onlyIn(feature, { caps, platform }) {
  if (!feature.requires) return null;
  if (platform === 'web' && featureAvailable(feature, caps)) return null;
  if (feature.requires === 'sync') return platform === 'web' ? t('Solo en PC y Android') : null;
  return t('Solo en la PC');
}
