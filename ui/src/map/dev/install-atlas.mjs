// Solo para la página de desarrollo del mapa: si no hay window.atlas (navegador sin
// Electron), se usa uno en memoria.

import { installMemoryAtlas } from './memory-atlas.mjs';

if (!window.atlas) installMemoryAtlas();
