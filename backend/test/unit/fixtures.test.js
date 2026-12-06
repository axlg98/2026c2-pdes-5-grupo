import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureHotels, fixtureUsers, getFixtureUsers } from '../../fixtures.js';

test('fixtures incluyen varios compradores y agencias', () => {
  const buyers = fixtureUsers.filter((user) => user.rol === 'comprador');
  const agencies = fixtureUsers.filter((user) => user.rol === 'agencia');

  assert.ok(buyers.length >= 4);
  assert.ok(agencies.length >= 3);
  assert.ok(fixtureUsers.every((user) => user.passwordEnv && !Object.hasOwn(user, 'password')));
});

test('fixture passwords come from environment values, not source defaults', () => {
  assert.throws(() => getFixtureUsers({}), /Falta configurar DEMO_BUYER_PASSWORD/);

  const environment = Object.fromEntries(
    fixtureUsers.map(({ passwordEnv }, index) => [passwordEnv, `demo-password-${index}`])
  );
  const configuredUsers = getFixtureUsers(environment);

  assert.equal(configuredUsers.length, fixtureUsers.length);
  assert.ok(configuredUsers.every((user) => user.password.length > 0));
  assert.ok(configuredUsers.every((user) => !Object.hasOwn(user, 'passwordEnv')));
});

test('fixtures incluyen hoteles reutilizables', () => {
  assert.ok(fixtureHotels.length >= 3);
  assert.ok(fixtureHotels.every((hotel) => hotel.nombre && hotel.destino));
});
