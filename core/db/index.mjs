// Datos de la app sobre SQLite, sin dependencias de plataforma.
// Todas las funciones reciben una conexión ya abierta con la forma de DatabaseSync;
// abrir el archivo es trabajo de la plataforma (platform/desktop/database.mjs).

export { LATEST_SCHEMA_VERSION, MIGRATIONS, getSchemaVersion, migrate } from './migrations.mjs';
export { createRepositories } from './repositories.mjs';
export { DEFAULT_SETTINGS, SETTING_KEYS } from './settings.mjs';
export { buildFtsQuery } from './search.mjs';
export { SQLITE, readableDbError, sqliteErrorCode, transaction } from './sql.mjs';
