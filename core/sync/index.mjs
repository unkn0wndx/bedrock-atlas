// Sincronización por carpeta (ADR 0009), sin dependencias de plataforma: el formato del
// archivo de cada dispositivo y cómo se une con el estado local. Leer y escribir la
// carpeta, y cuándo sincronizar, es trabajo de la plataforma.

export {
  DEVICE_NAME_MAX,
  SYNC_FILE_KIND,
  NEWER_FORMAT,
  SYNC_FILE_MAX_BYTES,
  buildSyncFile,
  canonicalState,
  cleanDeviceName,
  deviceIdFromFileName,
  genVersionsIn,
  isDeviceId,
  parseSyncFile,
  serializeSyncFile,
  syncFileDataKey,
  syncFileName,
} from './format.mjs';
export { NO_ACCESS_MESSAGE, fileErrorMessage, folderErrorMessage, readFolder, readOwnDevice, readOwnFile, writeOwnFile } from './folder-port.mjs';
export { GOOGLE_LABEL, GOOGLE_MESSAGES, GOOGLE_PLACE, GOOGLE_SCOPE, createGoogleDrivePort, googleError, isGooglePlace } from './google-drive.mjs';
export { KEEP_UNUSED_MS, MAP_FILE_TIMEOUT_MS, createRealMapSync, decodeMapFile, encodeMapFile, isMapIndexName, mapFileName } from './real-map-sync.mjs';
export { createPhotoSync, decodePhotoFile, encodePhotoFile, isPhotoFileName, photoFileName } from './photo-sync.mjs';
export { applySyncPlan, normalizeWorldName, parseReviveRecord, planSync, reviveRecord } from './merge.mjs';
export { OLD_INSTALL_MS, blockedMessage, collectRemotes, oldInstalls, onePerDevice, parseInstallRecord, safetyKindFor, withConflicts } from './round.mjs';
