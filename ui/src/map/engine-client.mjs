// Cliente del motor en el hilo principal: un grupo pequeño de Web Workers con
// una cola por prioridad.
//
// - Cada worker atiende un pedido a la vez; así la cola se puede reordenar o
//   recortar mientras el usuario arrastra el mapa.
// - Un pedido con `key` no se repite: si ya está en cola o calculándose, se
//   devuelve la misma promesa.
// - retain() saca de la cola lo que ya no se ve. Esos pedidos se resuelven con
//   null; los que ya se están calculando terminan y su resultado se guarda igual.
// - Con `load`, lo que falta para el pedido (los bytes de un cuadro del mapa real) se
//   trae hasta que le toca su turno: si antes sale de la cola, no se leyó nada.

import { compileEngine } from '../../../engine/index.mjs';
import { t } from '../../../core/i18n/index.mjs';

export class EngineClient {
  /**
   * @param {{ createWorker: () => Worker, size?: number }} opts
   */
  constructor({ createWorker, size = defaultPoolSize() }) {
    this.slots = [];
    this.queue = [];
    this.byKey = new Map();
    this.nextId = 1;
    this.seq = 0;
    /** @type {Error|null} */
    this.failure = null;
    this.listeners = new Set();
    for (let i = 0; i < Math.max(1, size); i++) this.addWorker(createWorker);
  }

  addWorker(createWorker) {
    const slot = { worker: createWorker(), job: null, dead: false };
    slot.worker.onmessage = (e) => this.onMessage(slot, e.data);
    slot.worker.onerror = (e) => {
      e?.preventDefault?.();
      this.onWorkerError(slot, e);
    };
    this.slots.push(slot);
  }

  /** Pedidos en cola más los que se están calculando. */
  get pending() {
    return this.queue.length + this.slots.filter((s) => s.job).length;
  }

  /**
   * @param {string} op
   * @param {object} args
   * @param {{ priority?: number, key?: string|null, load?: () => Promise<object|null> }} [opts]
   *   menor prioridad = antes. load: trae los argumentos que faltan; con null no hay nada que hacer
   *   y el pedido se resuelve con null
   * @returns {Promise<any>}
   */
  call(op, args, { priority = 0, key = null, load } = {}) {
    if (this.failure) return Promise.reject(this.failure);
    if (key && this.byKey.has(key)) {
      const job = this.byKey.get(key);
      if (job.queued && priority < job.priority) job.priority = priority;
      return job.promise;
    }
    const job = { id: this.nextId++, op, args, load, priority, key, seq: this.seq++, queued: true };
    job.promise = new Promise((resolve, reject) => {
      job.resolve = resolve;
      job.reject = reject;
    });
    if (key) this.byKey.set(key, job);
    this.queue.push(job);
    this.pump();
    return job.promise;
  }

  /** ¿Hay un pedido con esta llave en cola o calculándose? */
  has(key) {
    return this.byKey.has(key);
  }

  /**
   * Quita de la cola los pedidos cuya llave empieza con `prefix` y no está en `keep`.
   * @param {string} prefix
   * @param {Set<string>} keep
   * @returns {number} cuántos se quitaron
   */
  retain(prefix, keep) {
    let dropped = 0;
    this.queue = this.queue.filter((job) => {
      if (!job.key || !job.key.startsWith(prefix) || keep.has(job.key)) return true;
      this.byKey.delete(job.key);
      job.resolve(null);
      dropped++;
      return false;
    });
    return dropped;
  }

  /** Cambia la prioridad de un pedido en cola (p. ej. al acercarse al centro de la vista). */
  reprioritize(key, priority) {
    const job = this.byKey.get(key);
    if (job?.queued) job.priority = priority;
  }

  pump() {
    for (const slot of this.slots) {
      if (slot.dead || slot.job) continue;
      const job = this.takeNext();
      if (!job) return;
      job.queued = false;
      slot.job = job;
      if (job.load) this.loadThenSend(slot, job);
      else slot.worker.postMessage({ id: job.id, op: job.op, args: job.args });
    }
  }

  /** El worker queda apartado mientras llega lo que falta. */
  async loadThenSend(slot, job) {
    let more = null;
    let error = null;
    try {
      more = await job.load();
    } catch (err) {
      error = err;
    }
    if (slot.job !== job) return; // se cerró, o ese worker murió y el pedido volvió a la cola
    if (more) {
      slot.worker.postMessage({ id: job.id, op: job.op, args: { ...job.args, ...more } });
      return;
    }
    this.settle(slot, () => (error ? job.reject(error) : job.resolve(null)));
  }

  /** Termina el pedido de un worker y le da el que sigue. */
  settle(slot, finish) {
    const { job } = slot;
    slot.job = null;
    if (job.key) this.byKey.delete(job.key);
    finish();
    this.pump();
  }

  takeNext() {
    if (!this.queue.length) return null;
    let best = 0;
    for (let i = 1; i < this.queue.length; i++) {
      const a = this.queue[i];
      const b = this.queue[best];
      if (a.priority < b.priority || (a.priority === b.priority && a.seq < b.seq)) best = i;
    }
    return this.queue.splice(best, 1)[0];
  }

  onMessage(slot, msg) {
    const job = slot.job;
    if (!job || msg?.id !== job.id) return;
    this.settle(slot, () => (msg.ok ? job.resolve(msg.result) : job.reject(new Error(msg.error))));
  }

  onWorkerError(slot, e) {
    if (slot.dead) return;
    slot.dead = true;
    const job = slot.job;
    slot.job = null;
    try {
      slot.worker.terminate();
    } catch {
      // ya estaba cerrado
    }
    if (this.slots.every((s) => s.dead)) {
      const text = e?.message ? t('No se pudo iniciar el motor del mapa: {error}', { error: e.message }) : t('No se pudo iniciar el motor del mapa');
      this.fail(new Error(text), job);
      return;
    }
    if (job) {
      // Otro worker sigue vivo: el pedido vuelve a la cola.
      job.queued = true;
      this.queue.push(job);
    }
    this.pump();
  }

  fail(error, extraJob) {
    this.failure = error;
    const jobs = [...this.queue];
    if (extraJob) jobs.push(extraJob);
    this.queue = [];
    this.byKey.clear();
    for (const job of jobs) job.reject(error);
    for (const fn of this.listeners) fn(error);
  }

  /** Avisa si el motor no pudo arrancar en ningún worker. */
  onFailure(fn) {
    this.listeners.add(fn);
    if (this.failure) fn(this.failure);
    return () => this.listeners.delete(fn);
  }

  dispose() {
    for (const job of this.queue) job.resolve(null);
    this.queue = [];
    for (const slot of this.slots) {
      if (slot.job) slot.job.resolve(null);
      slot.job = null;
      slot.dead = true;
      slot.worker.terminate();
    }
    this.byKey.clear();
  }
}

/**
 * Cuántos workers usar: uno por núcleo libre, hasta 6 en la PC y 4 en el teléfono (Android o iPhone). En la PC, 6
 * llenan el mapa visible un poco antes que 4 (ADR 0017); en el teléfono no se ha medido, y cada
 * worker carga su propio motor en memoria.
 * @param {{ hardwareConcurrency?: number, userAgent?: string }} [device]
 */
export function defaultPoolSize(device = typeof navigator === 'undefined' ? {} : navigator) {
  const cores = device.hardwareConcurrency || 2;
  const most = /Android|iPhone|iPad/i.test(device.userAgent ?? '') ? 4 : 6;
  return Math.max(1, Math.min(most, cores - 1));
}

/** Cliente con workers reales (solo en el navegador o Electron). */
export function createEngineClient(size) {
  const web = document.documentElement.dataset.platform === 'web';
  return new EngineClient({
    createWorker: () => {
      if (!web) return new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module' });
      const worker = new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module', name: 'atlas-mapa-web' });
      sharedEngine().then((engine) => worker.postMessage({ engine }));
      return worker;
    },
    size,
  });
}

/** @type {Promise<WebAssembly.Module|undefined>|null} */
let compiled = null;

/**
 * El motor para los workers de la web. En WebKit, con varios workers del mismo archivo, el service worker solo
 * atiende a uno: los demás salen a la red y sin internet no arrancan (ADR 0028). La ventana sí lo recibe siempre.
 * Si no se pudo, cada worker intenta cargar el suyo.
 */
function sharedEngine() {
  compiled ??= compileEngine().catch(() => {
    compiled = null;
    return undefined;
  });
  return compiled;
}
