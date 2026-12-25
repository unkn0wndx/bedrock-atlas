import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';
import { createUpdater, updateErrorMessage } from './updater.mjs';

const quiet = { log() {}, warn() {}, error() {} };
const NOW = new Date('2026-12-22T12:00:00.000Z');

function httpError(status) {
  return Object.assign(new Error(`HttpError: ${status}`), { code: `HTTP_ERROR_${status}`, statusCode: status });
}

/** Imita a autoUpdater de electron-updater: emite los mismos eventos en el mismo orden. */
class FakeAutoUpdater extends EventEmitter {
  constructor(scenario) {
    super();
    this.scenario = scenario;
    this.checks = 0;
    this.installCalls = [];
  }

  async checkForUpdates() {
    this.checks++;
    this.emit('checking-for-update');
    const s = this.scenario;
    if (s.checkError) {
      this.emit('error', s.checkError);
      throw s.checkError;
    }
    if (!s.version) {
      this.emit('update-not-available', { version: '0.1.0' });
      return { isUpdateAvailable: false };
    }
    this.emit('update-available', { version: s.version });
    const downloadPromise = (async () => {
      for (const percent of s.progress ?? [40.7]) this.emit('download-progress', { percent });
      if (s.downloadError) {
        this.emit('error', s.downloadError);
        throw s.downloadError;
      }
      this.emit('update-downloaded', { version: s.version });
      return ['C:/temp/setup.exe'];
    })();
    return { isUpdateAvailable: true, downloadPromise };
  }

  quitAndInstall(isSilent, isForceRunAfter) {
    this.installCalls.push([isSilent, isForceRunAfter]);
    if (this.scenario.installError) this.emit('error', this.scenario.installError);
  }
}

/** Una conexión colgada: no responde ni da error. `hang` dice en qué paso. */
class HungAutoUpdater extends FakeAutoUpdater {
  checkForUpdatesPromise = null;
  cancelled = 0;

  checkForUpdates() {
    if (this.scenario.hang === 'check') {
      if (this.checkForUpdatesPromise) return this.checkForUpdatesPromise; // como el de verdad
      this.checks++;
      this.emit('checking-for-update');
      return (this.checkForUpdatesPromise = new Promise((resolve) => (this.answer = resolve)));
    }
    if (this.scenario.hang !== 'download') return super.checkForUpdates();
    this.checks++;
    this.emit('checking-for-update');
    this.emit('update-available', { version: '0.2.0' });
    let stop;
    const downloadPromise = new Promise((_, reject) => (stop = reject));
    return Promise.resolve({
      isUpdateAvailable: true,
      downloadPromise,
      cancellationToken: { cancel: () => (this.cancelled++, stop(new Error('cancelled'))) },
    });
  }
}

function setup(scenario = {}, overrides = {}) {
  const fake = overrides.fake ?? new FakeAutoUpdater(scenario);
  const calls = { load: 0, prepareQuit: 0, cancelQuit: 0, order: [] };
  let autoCheck = overrides.autoCheck ?? true;
  const updater = createUpdater({
    currentVersion: '0.1.0',
    supported: overrides.supported ?? true,
    autoCheckEnabled: () => autoCheck,
    prepareQuit: async () => {
      calls.prepareQuit++;
      calls.order.push('prepareQuit');
    },
    cancelQuit: () => calls.cancelQuit++,
    loadAutoUpdater: async () => {
      calls.load++;
      const original = fake.quitAndInstall.bind(fake);
      fake.quitAndInstall = (...args) => {
        calls.order.push('quitAndInstall');
        return original(...args);
      };
      return fake;
    },
    log: quiet,
    now: () => NOW,
    stallLimits: overrides.stallLimits,
  });
  return { updater, fake, calls, setAutoCheck: (v) => (autoCheck = v) };
}

const tick = () => new Promise((done) => setImmediate(done));

describe('actualizaciones fuera de la app instalada', () => {
  it('responden "unsupported" y nunca cargan electron-updater', async () => {
    const { updater, calls } = setup({ version: '0.2.0' }, { supported: false });
    assert.equal((await updater.status()).state, 'unsupported');
    assert.equal((await updater.check()).state, 'unsupported');
    await assert.rejects(updater.install(), /app instalada/);
    updater.scheduleStartupCheck(0);
    await tick();
    assert.equal(calls.load, 0);
  });
});

describe('cómo se usa electron-updater', () => {
  it('descarga sola, instala al cerrar y nunca toma versiones de prueba ni más viejas', async () => {
    const { updater, fake } = setup();
    await updater.check();
    const { autoDownload, autoInstallOnAppQuit, allowPrerelease, allowDowngrade } = fake;
    assert.deepEqual(
      { autoDownload, autoInstallOnAppQuit, allowPrerelease, allowDowngrade },
      { autoDownload: true, autoInstallOnAppQuit: true, allowPrerelease: false, allowDowngrade: false },
    );
  });
});

describe('estado según el ajuste', () => {
  it('es "idle" con checkUpdates prendido y "disabled" apagado', async () => {
    const { updater, setAutoCheck } = setup();
    assert.deepEqual(await updater.status(), {
      state: 'idle',
      currentVersion: '0.1.0',
      version: null,
      progress: null,
      checkedAt: null,
      error: null,
    });
    setAutoCheck(false);
    assert.equal((await updater.status()).state, 'disabled');
    setAutoCheck(true);
    assert.equal((await updater.status()).state, 'idle');
  });
});

describe('buscar ahora', () => {
  it('sin versión nueva queda en "none" con la fecha de la revisión', async () => {
    const { updater } = setup();
    const status = await updater.check();
    assert.equal(status.state, 'none');
    assert.equal(status.checkedAt, NOW.toISOString());
    assert.equal(status.version, null);
  });

  it('busca aunque checkUpdates esté apagado (lo pidió el usuario)', async () => {
    const { updater, fake } = setup({}, { autoCheck: false });
    assert.equal((await updater.check()).state, 'none');
    assert.equal(fake.checks, 1);
  });

  it('con versión nueva la descarga y queda lista para instalar', async () => {
    const { updater } = setup({ version: '0.2.0', progress: [12.3, 40.7] });
    const first = await updater.check();
    assert.ok(['available', 'downloading', 'ready'].includes(first.state));
    assert.equal(first.version, '0.2.0');
    await tick();
    const ready = await updater.status();
    assert.equal(ready.state, 'ready');
    assert.equal(ready.version, '0.2.0');
    assert.equal(ready.progress, 100);
  });

  it('informa el avance de la descarga como entero de 0 a 100', async () => {
    const { updater, fake } = setup({ version: '0.2.0' });
    await updater.check();
    fake.emit('checking-for-update');
    fake.emit('update-available', { version: '0.3.0' });
    fake.emit('download-progress', { percent: 40.7 });
    assert.deepEqual(
      { state: (await updater.status()).state, progress: (await updater.status()).progress },
      { state: 'downloading', progress: 40 },
    );
  });

  it('no vuelve a buscar mientras descarga o si ya está lista', async () => {
    const { updater, fake } = setup({ version: '0.2.0' });
    await updater.check();
    await tick();
    assert.equal((await updater.check()).state, 'ready');
    assert.equal(fake.checks, 1);
  });

  it('un repositorio privado o sin versiones da un error claro, sin lanzar', async () => {
    const { updater } = setup({ checkError: httpError(404) });
    const status = await updater.check();
    assert.equal(status.state, 'error');
    assert.match(status.error, /^No se pudo revisar si hay versiones nuevas/);
    assert.match(status.error, /no sea pública/);
  });

  it('sin internet lo dice', async () => {
    const offline = Object.assign(new Error('net::ERR_INTERNET_DISCONNECTED'), {});
    const { updater } = setup({ checkError: offline });
    assert.match((await updater.check()).error, /conexión a internet/);
  });

  it('un error al descargar no deja promesas sin atender', async () => {
    const { updater } = setup({ version: '0.2.0', downloadError: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }) });
    await updater.check();
    await tick();
    const status = await updater.status();
    assert.equal(status.state, 'error');
    assert.match(status.error, /descarga/);
  });

  it('después de un error se puede volver a buscar', async () => {
    const { updater, fake } = setup({ checkError: httpError(404) });
    await updater.check();
    fake.scenario = {};
    assert.equal((await updater.check()).state, 'none');
    assert.equal(fake.checks, 2);
  });
});

describe('una conexión que se queda colgada', () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // Con margen: en una PC ocupada, una espera de 20 ms puede tardar varias veces más.
  const stallLimits = { check: 20, download: 400 };

  it('al buscar da un error y se puede volver a buscar', async () => {
    const { updater, fake } = setup({}, { fake: new HungAutoUpdater({ hang: 'check' }), stallLimits });
    const keepAlive = setInterval(() => {}, 5); // el límite no detiene el cierre de la app: Node no lo espera
    const status = await updater.check();
    clearInterval(keepAlive);
    assert.equal(status.state, 'error');
    assert.match(status.error, /conexión a internet/);
    fake.scenario = {};
    assert.equal((await updater.check()).state, 'none');
    assert.equal(fake.checks, 2);
  });

  it('al descargar la cancela, y mientras avance no la corta', async () => {
    const { updater, fake } = setup({}, { fake: new HungAutoUpdater({ hang: 'download' }), stallLimits });
    await updater.check();
    for (const percent of [10, 20, 30]) {
      await wait(20);
      fake.emit('download-progress', { percent });
    }
    assert.equal((await updater.status()).state, 'downloading');
    await wait(800);
    assert.equal((await updater.status()).state, 'error');
    assert.equal(fake.cancelled, 1);
    fake.scenario = { version: '0.2.0' };
    await updater.check();
    await tick();
    assert.equal((await updater.status()).state, 'ready');
    await wait(600);
    assert.equal((await updater.status()).state, 'ready', 'ya descargada, el límite no cuenta');
  });
});

it('no le manda a GitHub un identificador de esta instalación', async () => {
  const { updater, fake } = setup();
  await updater.check();
  assert.deepEqual(fake.requestHeaders, { 'x-user-staging-id': '0' });
});

describe('instalar', () => {
  it('primero corre el cierre de la app (respaldo) y luego el instalador, sin ventanas y reabriendo la app', async () => {
    const { updater, fake, calls } = setup({ version: '0.2.0' });
    await updater.check();
    await tick();
    await updater.install();
    assert.deepEqual(calls.order, ['prepareQuit', 'quitAndInstall']);
    assert.deepEqual(fake.installCalls, [[true, true]]);
  });

  it('sin versión descargada no hace nada', async () => {
    const { updater, calls } = setup();
    await updater.check();
    await assert.rejects(updater.install(), /lista para instalar/);
    assert.equal(calls.prepareQuit, 0);
  });

  it('si el instalador no arranca, la app sigue abierta y lo informa', async () => {
    const { updater, calls } = setup({ version: '0.2.0', installError: new Error('No update filepath provided') });
    await updater.check();
    await tick();
    await assert.rejects(updater.install(), /instalador/);
    assert.equal(calls.cancelQuit, 1);
    assert.equal((await updater.status()).state, 'error');
  });
});

describe('búsqueda al abrir', () => {
  it('revisa una vez si checkUpdates está prendido', async () => {
    const { updater, fake } = setup();
    updater.scheduleStartupCheck(0);
    await new Promise((done) => setTimeout(done, 10));
    assert.equal(fake.checks, 1);
    assert.equal((await updater.status()).state, 'none');
  });

  it('no revisa si checkUpdates está apagado', async () => {
    const { updater, calls } = setup({}, { autoCheck: false });
    updater.scheduleStartupCheck(0);
    await new Promise((done) => setTimeout(done, 10));
    assert.equal(calls.load, 0);
    assert.equal((await updater.status()).state, 'disabled');
  });

  it('se puede cancelar', async () => {
    const { updater, calls } = setup();
    const cancel = updater.scheduleStartupCheck(5);
    cancel();
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(calls.load, 0);
  });
});

describe('updateErrorMessage', () => {
  it('distingue sin internet, sin versiones publicadas, sin configuración, descarga e instalador', () => {
    assert.match(updateErrorMessage({ code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND github.com' }), /internet/);
    assert.match(updateErrorMessage({ code: 'ERR_UPDATER_NO_PUBLISHED_VERSIONS' }), /no se encontraron versiones publicadas/);
    assert.match(updateErrorMessage(httpError(403)), /no se encontraron versiones publicadas/);
    assert.match(updateErrorMessage(new Error('algo raro')), /^No se pudo revisar si hay versiones nuevas\. Vuelve/);
    const missingConfig = Object.assign(new Error("ENOENT: no such file or directory, open 'C:\\App\\resources\\app-update.yml'"), { code: 'ENOENT' });
    assert.match(updateErrorMessage(missingConfig), /instálala encima/);
    assert.match(updateErrorMessage(Object.assign(new Error('ENOENT: otro.txt'), { code: 'ENOENT' })), /^No se pudo revisar si hay versiones nuevas\. Vuelve/);
    assert.match(updateErrorMessage(new Error('sha512 checksum mismatch'), 'download'), /^No se pudo descargar/);
    assert.match(updateErrorMessage(new Error('spawn EACCES'), 'install'), /instalador/);
  });
});
