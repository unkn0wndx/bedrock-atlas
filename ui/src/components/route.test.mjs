import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_STEPS, NO_ROUTE, routeBack, routeTo } from './route.mjs';

test('se regresa por el mismo camino: Inicio, una guía, otra y el mapa', () => {
  const params = { trip: 'end' };
  const adventure = routeTo(NO_ROUTE, { page: 'adventure', params, returnTo: { screen: 'home', label: 'Inicio' } });
  const potions = routeTo(adventure, { page: 'potions', params: { effect: 'healing' }, returnTo: { screen: 'guide', page: 'adventure', params, label: 'La dragona' } });
  const map = routeTo(potions, { intent: { type: 'tool' }, returnTo: { screen: 'guide', page: 'potions', params: potions.params, label: 'Mesa de pociones' } });

  const first = routeBack(map);
  assert.equal(first.screen, 'guide');
  assert.deepEqual(first.route, { ...potions, intent: null });
  const second = routeBack(first.route);
  assert.equal(second.route.page, 'adventure');
  assert.equal(second.route.params, params, 'el mismo objeto con el que se abrió');
  const third = routeBack(second.route);
  assert.equal(third.screen, 'home');
  assert.equal(routeBack(third.route), null);
});

test('ir desde la barra lateral olvida el camino', () => {
  const there = routeTo(NO_ROUTE, { page: 'potions', returnTo: { screen: 'home', label: 'Inicio' } });
  assert.deepEqual(routeTo(there), NO_ROUTE);
  assert.equal(routeTo(there, { page: 'mining' }).returnTo, null);
});

test('un camino muy largo no crece sin fin', () => {
  let route = NO_ROUTE;
  for (let i = 0; i < MAX_STEPS * 3; i++) route = routeTo(route, { page: `p${i + 1}`, returnTo: { screen: 'guide', page: `p${i}`, label: `p${i}` } });
  let steps = 0;
  for (let back = routeBack(route); back; back = routeBack(back.route)) steps += 1;
  assert.equal(steps, MAX_STEPS);
});
