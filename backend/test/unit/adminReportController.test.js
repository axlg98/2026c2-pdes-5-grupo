import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdminReportController } from '../../controllers/adminReportController.js';
import { agencia, compra, favorito, paquete, usuarios } from '../../db/schema.js';

const createResponse = () => ({
  statusCode: 200,
  body: undefined,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; }
});

const createDatabase = ({ fail = false } = {}) => ({
  select(selection) {
    let table;
    const query = {
      from(value) { table = value; return query; },
      innerJoin() { return query; },
      where() { return query; },
      groupBy() { return query; },
      orderBy() { return query; },
      limit() { return query; },
      then(resolve, reject) {
        if (fail) return reject(new Error('database unavailable'));
        const rows = selection.total !== undefined
          ? [{ total: table === usuarios ? 12 : table === compra ? 7 : table === paquete ? 5 : 20 }]
          : selection.totalCompras !== undefined
            ? [{ user_id: 4, usuario: 'Ana', email: 'ana@example.com', totalCompras: 6 }]
            : selection.puntajePromedio !== undefined
              ? [{ destino: 'Bariloche', puntajePromedio: '9.5', totalResenas: 4 }]
              : selection.destino !== undefined
                ? [{ destino: 'Mendoza', totalVentas: 5 }]
                : [{ agencia_id: 2, agencia: 'Viajes Sur', totalVentas: 5 }];
        return resolve(rows);
      }
    };
    return query;
  }
});

test('reportes de admin incluyen resumen y los cuatro tops', async () => {
  const controller = createAdminReportController(createDatabase());
  const res = createResponse();

  await controller.obtenerReportes({}, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.resumen, {
    usuarios: 12,
    comprasActivas: 7,
    paquetes: 5,
    favoritos: 20
  });
  assert.equal(res.body.usuariosMasCompras[0].usuario, 'Ana');
  assert.equal(res.body.destinosMejorRankeados[0].destino, 'Bariloche');
  assert.equal(res.body.agenciasMasVentas[0].agencia, 'Viajes Sur');
  assert.equal(res.body.destinosMasVendidos[0].destino, 'Mendoza');
});

test('reportes responden con error explícito ante fallo de base de datos', async (t) => {
  t.mock.method(console, 'error', () => {});
  const controller = createAdminReportController(createDatabase({ fail: true }));
  const res = createResponse();

  await controller.obtenerReportes({}, res);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { error: 'No se pudieron consultar los reportes.' });
});
