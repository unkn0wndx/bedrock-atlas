import app from './app.mjs';
import map from './map.mjs';
import guide from './guide.mjs';
import guides from './guides.mjs';
import services from './services.mjs';

export default { ...app, ...map, ...guide, ...guides, ...services };
