// La marca de lo que el teléfono no tiene (Feature.requires).

import { t } from '../../../../core/i18n/index.mjs';

export default function PcOnly() {
  return <span className="ficha-pc">{t('Solo en la PC')}</span>;
}
