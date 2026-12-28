import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_KINDS } from '../../../core/api/contract.mjs';
import { useLanguage } from '../../../core/i18n/index.mjs';
import {
  BACKUP_KIND_LABELS,
  backupContents,
  backupOwner,
  cloudService,
  folderPlace,
  formatBytes,
  formatDate,
  formatDateTime,
  formatDaysAgo,
  formatPercent,
  formatTimeAgo,
  formatWhen,
  friendlyFolder,
  isOnlyOnThisPc,
  reviewProgress,
} from './format.js';

// Fechas locales para que la prueba no dependa de la zona horaria de la PC.
const now = new Date(2026, 11, 22, 15, 0);
const local = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

test('fechas como en el historial de respaldos', () => {
  assert.equal(formatDateTime(local(2026, 12, 22, 13, 5), now), 'Hoy, 13:05');
  assert.equal(formatDateTime(local(2026, 12, 21, 22, 40), now), 'Ayer, 22:40');
  assert.equal(formatDateTime(local(2026, 12, 20, 21, 14), now), '20 dic 2026, 21:14');
  assert.equal(formatDate(local(2026, 1, 5)), '5 ene 2026');
  assert.equal(formatWhen(local(2026, 12, 22, 9, 3), now), 'hoy a las 09:03');
  assert.equal(formatWhen(local(2026, 12, 20, 21, 14), now), 'el 20 dic 2026 a las 21:14');
});

test('hace cuánto, en palabras', () => {
  assert.equal(formatDaysAgo(local(2026, 12, 22, 1), now), 'hoy');
  assert.equal(formatDaysAgo(local(2026, 12, 21, 23), now), 'ayer');
  assert.equal(formatDaysAgo(local(2026, 12, 18), now), 'hace 4 días');
  assert.equal(formatDaysAgo(local(2026, 12, 15), now), 'hace 1 semana');
  assert.equal(formatDaysAgo(local(2026, 12, 8), now), 'hace 2 semanas');
  assert.equal(formatDaysAgo(local(2026, 10, 23), now), 'hace 2 meses');
  assert.equal(formatDaysAgo(local(2025, 12, 1), now), 'hace 1 año');
  assert.equal(formatTimeAgo(new Date(now.getTime() - 20_000), now), 'hace un momento');
  assert.equal(formatTimeAgo(new Date(now.getTime() - 5 * 60_000), now), 'hace 5 min');
  assert.equal(formatTimeAgo(new Date(now.getTime() - 2 * 3600_000), now), 'hace 2 h');
  assert.equal(formatTimeAgo(local(2026, 12, 19), now), 'hace 3 días');
});

test('tamaños como en el diseño', () => {
  assert.equal(formatBytes(1.4 * 1024 ** 3), '1.4 GB');
  assert.equal(formatBytes(120 * 1024 ** 2), '120 MB');
  assert.equal(formatBytes(2 * 1024 ** 2), '2.0 MB');
  assert.equal(formatBytes(1023.4 * 1024 ** 2), '1023 MB');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(NaN), '—');
  assert.equal(formatPercent(40), '40\u00a0%');
});

test('en otro idioma, las fechas y los decimales van como se escriben ahí', async (ctx) => {
  ctx.after(() => useLanguage('es'));
  const seen = async (language) => {
    await useLanguage(language);
    return [formatDate(local(2026, 12, 20)), formatBytes(1.4 * 1024 ** 3).replace(/[^\d.,]/g, '')];
  };
  assert.deepEqual(await seen('en'), ['Dec 20, 2026', '1.4']);
  assert.deepEqual(await seen('fr'), ['20 déc. 2026', '1,4']);
  assert.deepEqual(await seen('pt-BR'), ['20 de dez. de 2026', '1,4']);
  assert.deepEqual(await seen('es'), ['20 dic 2026', '1.4']);
});

test('contenido de un respaldo', () => {
  assert.equal(backupContents({ worlds: 3, markers: 41, marks: 9, snapshots: 0 }), '3 mundos · 41 marcadores');
  assert.equal(backupContents({ worlds: 1, markers: 1, marks: 0, snapshots: 1 }), '1 mundo · 1 marcador · 1 foto');
});

test('carpetas en corto', () => {
  assert.equal(friendlyFolder('C:\\Users\\Ana\\OneDrive\\Bedrock Atlas\\Respaldos'), 'OneDrive › Bedrock Atlas › Respaldos');
  assert.equal(friendlyFolder('C:\\Users\\Ana\\OneDrive - Casa\\Respaldos'), 'OneDrive - Casa › Respaldos');
  assert.equal(friendlyFolder('D:\\Respaldos'), 'D: › Respaldos');
  assert.equal(friendlyFolder('/home/ana/datos/atlas/respaldos'), '… › datos › atlas › respaldos');
  assert.equal(folderPlace('C:\\Users\\Ana\\OneDrive\\Bedrock Atlas\\Respaldos'), 'OneDrive');
  assert.equal(folderPlace('D:\\Copias\\Atlas'), 'Atlas');
});

test('si la carpeta está en la nube o solo en esta PC', () => {
  assert.equal(cloudService('C:\\Users\\Ana\\OneDrive - Casa\\Respaldos'), 'OneDrive');
  assert.equal(cloudService('G:\\Mi unidad\\Bedrock Atlas\\Respaldos'), 'Google Drive');
  assert.equal(folderPlace('G:\\My Drive\\Respaldos'), 'Google Drive');
  assert.equal(cloudService('C:\\Users\\Ana\\Documents\\Bedrock Atlas\\Respaldos'), null);
  assert.equal(isOnlyOnThisPc('C:\\Users\\Ana\\Documents\\Bedrock Atlas\\Respaldos'), true);
  assert.equal(isOnlyOnThisPc('C:\\Users\\Ana\\OneDrive\\Respaldos'), false);
  assert.equal(isOnlyOnThisPc('\\\\servidor\\copias'), false);
  assert.equal(isOnlyOnThisPc(''), false, 'todavía no se sabe la carpeta');
});

test('cada tipo de respaldo tiene su nombre, y se dice de qué PC es', () => {
  for (const kind of BACKUP_KINDS) assert.ok(BACKUP_KIND_LABELS()[kind], kind);
  assert.equal(backupOwner({ device: { name: 'PC', own: true } }), 'Esta PC');
  assert.equal(backupOwner({ device: { name: 'Laptop', own: false } }), 'Laptop');
  assert.equal(backupOwner({ device: null }), 'No se sabe');
});

test('progreso de revisión', () => {
  assert.deepEqual(reviewProgress({ marks: { unchecked: 8, found: 2, completed: 3, missing: 1, moved: 1 } }), { revised: 7, total: 15, percent: 47 });
  assert.deepEqual(reviewProgress({ marks: { unchecked: 1, found: 1, hidden: 5 } }), { revised: 1, total: 2, percent: 50 }, 'lo oculto no cuenta');
  assert.deepEqual(reviewProgress({ marks: {} }), { revised: 0, total: 0, percent: 0 });
  assert.deepEqual(reviewProgress(undefined), { revised: 0, total: 0, percent: 0 });
});
