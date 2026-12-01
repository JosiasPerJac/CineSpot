import test from 'node:test';
import assert from 'node:assert/strict';
import { animationState, CONNECTIONS } from './animation.mjs';

test('consulta simultánea: los tres observan A1 libre sin confirmaciones', () => {
  const state = animationState(2);
  assert.equal(state.phase, 'read');
  assert.equal(state.seat, 'free');
  assert.ok(state.people.every(p => p.result === 'reading'));
});
test('sin bloqueo los tres reciben confirmación para el mismo asiento', () => {
  const state = animationState(6);
  assert.equal(state.seat, 'duplicate');
  assert.equal(state.people.filter(p => p.result === 'confirmed').length, 3);
});
test('el loop reinicia inventario antes del escenario con bloqueo', () => {
  const state = animationState(7.8);
  assert.equal(state.phase, 'reset');
  assert.equal(state.seat, 'free');
  assert.equal(animationState(8.8).people.filter(p => p.result === 'waiting').length, 2);
});
test('con bloqueo una reserva confirma y dos solicitudes encuentran ocupado', () => {
  const state = animationState(13);
  assert.equal(state.lock, true);
  assert.equal(state.seat, 'reserved');
  assert.equal(state.people.filter(p => p.result === 'confirmed').length, 1);
  assert.equal(state.people.filter(p => p.result === 'occupied').length, 2);
});
test('una solicitud protegida nunca lee libre después de reservar A1', () => {
  const state = animationState(10);
  assert.equal(state.seat, 'reserved');
  assert.ok(state.people.every(person => person.result !== 'reading'));
  assert.equal(state.people[1].result, 'occupied');
});
test('cada persona tiene exactamente una conexión propia hacia A1 en todos los estados', () => {
  assert.deepEqual(CONNECTIONS.map(c => c.person), ['mateo', 'lucia', 'bruno']);
  assert.ok(CONNECTIONS.every(c => c.target === 'A1'));
  for (const time of [0, 2, 6, 7.8, 9, 10, 13, 16, 34]) {
    assert.deepEqual(animationState(time).people.map(p => p.id), CONNECTIONS.map(c => c.person));
  }
});
test('el tiempo se normaliza al repetir y rechaza valores no finitos', () => {
  assert.equal(animationState(18).phase, animationState(2).phase);
  assert.equal(animationState(-1).phase, animationState(0).phase);
  assert.equal(animationState(NaN).phase, animationState(0).phase);
});
