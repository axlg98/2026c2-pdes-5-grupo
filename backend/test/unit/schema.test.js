import assert from 'node:assert/strict';
import test from 'node:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { favorito } from '../../db/schema.js';

test('favoritos declara unicidad por usuario-paquete y rango del puntaje', () => {
  const config = getTableConfig(favorito);

  assert.equal(config.uniqueConstraints.length, 1);
  assert.equal(config.uniqueConstraints[0].name, 'favoritos_user_id_paquete_id_unique');
  assert.equal(config.checks.length, 1);
  assert.equal(config.checks[0].name, 'puntaje_0_a_10');
});
