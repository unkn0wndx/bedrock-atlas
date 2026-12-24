import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createKeeper } from './keeper.mjs';

function setup(extra = {}) {
  const log = [];
  const timers = new Map();
  let next = 1;
  const keeper = createKeeper({
    create: () => {
      const value = { n: log.filter((l) => l.startsWith('crea')).length + 1, bad: false };
      log.push(`crea ${value.n}`);
      return value;
    },
    dispose: (value) => log.push(`cierra ${value.n}`),
    idleMs: 60_000,
    setTimer: (fn, ms) => {
      timers.set(next, { fn, ms });
      return next++;
    },
    clearTimer: (id) => timers.delete(id),
    ...extra,
  });
  const pass = () => {
    for (const [id, timer] of [...timers]) {
      timers.delete(id);
      timer.fn();
    }
  };
  return { keeper, log, timers, pass };
}

test('volver antes de que pase el tiempo encuentra lo mismo', () => {
  const { keeper, log, timers, pass } = setup();
  const a = keeper.acquire();
  a.release();
  assert.deepEqual([...timers.values()].map((timer) => timer.ms), [60_000]);
  const b = keeper.acquire();
  assert.equal(b.value, a.value);
  pass();
  assert.deepEqual(log, ['crea 1'], 'en uso no se cierra');
  b.release();
  pass();
  assert.deepEqual(log, ['crea 1', 'cierra 1']);
  assert.notEqual(keeper.acquire().value, a.value);
});

test('mientras alguien lo use no se cierra, aunque la app se vaya al fondo', () => {
  const { keeper, log } = setup();
  const a = keeper.acquire();
  const b = keeper.acquire();
  a.release();
  a.release(); // soltarlo dos veces no cuenta dos veces
  keeper.drop();
  assert.deepEqual(log, ['crea 1']);
  b.release();
  keeper.drop();
  assert.deepEqual(log, ['crea 1', 'cierra 1']);
});

test('si ya no sirve, el que sigue recibe uno nuevo', () => {
  const { keeper, log } = setup({ broken: (value) => value.bad });
  const a = keeper.acquire();
  a.value.bad = true;
  a.release();
  assert.equal(keeper.acquire().value.n, 2);
  assert.deepEqual(log, ['crea 1', 'cierra 1', 'crea 2']);
});
