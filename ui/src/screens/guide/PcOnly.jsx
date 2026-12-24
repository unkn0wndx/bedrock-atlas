// La marca de lo que el teléfono o la web no tienen (only-in.js).

import { useCapabilities, usePlatform } from '../../api/capabilities.js';
import { onlyIn } from './only-in.js';

export default function PcOnly({ feature }) {
  const label = onlyIn(feature, { caps: useCapabilities(), platform: usePlatform() });
  return label && <span className="ficha-pc">{label}</span>;
}
