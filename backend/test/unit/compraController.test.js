import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { createCompraController } from '../../controllers/compraController.js';
import { FlightApiError } from '../../services/flightApiClient.js';
import { compra, paquete } from '../../db/schema.js';

const createResponse = () => ({
  statusCode: 200,
  body: undefined,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
});

const paqueteDemo = {
  paquete_id: 1,
  agencia_id: 7,
  hotel_id: 3,
  vuelo_ida_id: 10,
  vuelo_vuelta_id: 11,
  fecha_ida: '2027-01-15',
  fecha_vuelta: '2027-01-22',
  precio: '285000'
};

const createDatabase = ({
  persistError = null,
  selectError = null,
  updateError = null,
  packageRecord = paqueteDemo,
  purchases = [],
  purchaseRecord = null
} = {}) => ({
  select() {
    return {
      from(table) {
        const query = {
          where() {
            return query;
          },
          orderBy() {
            return query;
          },
          then(resolve, reject) {
            try {
              if (selectError) throw selectError;
              const results = table === paquete
                ? packageRecord ? [packageRecord] : []
                : purchaseRecord ? [purchaseRecord] : purchases;
              resolve(results);
            } catch (error) {
              reject(error);
            }
          }
        };
        return query;
      }
    };
  },
  transaction: async (callback) => {
    if (persistError) throw persistError;
    return callback({
      insert(table) {
        assert.equal(table, compra);
        return {
          values(values) {
            return {
              returning: async () => [{
                compra_id: 44,
                ...values
              }]
            };
          }
        };
      }
    });
  },
  update(table) {
    return {
      set(values) {
        return {
          where() {
            return {
              returning: async () => {
                if (updateError) throw updateError;
                return [{
                  compra_id: purchaseRecord?.compra_id ?? 44,
                  user_id: 5,
                  estado: 'activa',
                  ...values
                }];
              }
            };
          }
        };
      }
    };
  }
});

describe('Compras', () => {
  test('compra ambos vuelos y registra el precio histórico', async () => {
    const sold = [];
    const refunded = [];
    const controller = createCompraController(createDatabase(), {
      flightApiClient: {
        sellFlight: async (id) => {
          sold.push(id);
          return { id: id === 10 ? 101 : 102 };
        },
        refundFlight: async (id, ventaId) => refunded.push({ id, ventaId })
      }
    });
    const res = createResponse();
    await controller.comprar({
      user: { id: 5, rol: 'comprador' },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.deepEqual(sold, [10, 11]);
    assert.deepEqual(refunded, []);
    assert.equal(res.body.compra.precio_pagado, '285000');
    assert.equal(res.body.compra.venta_vuelo_ida_id, 101);
    assert.equal(res.body.compra.venta_vuelo_vuelta_id, 102);
  });

  test('revierte la venta de ida si falla la venta de vuelta', async () => {
    const refunded = [];
    const controller = createCompraController(createDatabase(), {
      flightApiClient: {
        sellFlight: async (id) => {
          if (id === 11) {
            const error = new Error('Sin disponibilidad');
            error.status = 409;
            throw error;
          }
          return { id: 101 };
        },
        refundFlight: async (id, ventaId) => refunded.push({ id, ventaId })
      }
    });
    const res = createResponse();
    await controller.comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, res);

    assert.equal(res.statusCode, 500);
    assert.deepEqual(refunded, [{ id: 10, ventaId: 101 }]);
  });

  test('reembolsa ambos vuelos si falla la persistencia de la compra', async () => {
    const refunded = [];
    const controller = createCompraController(createDatabase({ persistError: new Error('DB') }), {
      flightApiClient: {
        sellFlight: async (id) => ({ id: id === 10 ? 101 : 102 }),
        refundFlight: async (id, ventaId) => refunded.push({ id, ventaId })
      }
    });
    const res = createResponse();
    await controller.comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, res);

    assert.equal(res.statusCode, 500);
    assert.deepEqual(refunded, [
      { id: 10, ventaId: 101 },
      { id: 11, ventaId: 102 }
    ]);
  });

  test('rechaza una compra sin pasajero', async () => {
    const controller = createCompraController(createDatabase());
    const res = createResponse();
    await controller.comprar({
      user: { id: 5 },
      body: { paquete_id: 1 }
    }, res);

    assert.equal(res.statusCode, 400);
  });

  test('devuelve el historial del comprador', async () => {
    const controller = createCompraController({
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  orderBy: async () => [{
                    compra_id: 44,
                    user_id: 5,
                    precio_pagado: '285000'
                  }]
                };
              },
              orderBy: async () => [{
                compra_id: 44,
                user_id: 5,
                precio_pagado: '285000'
              }]
            };
          }
        };
      }
    });
    const res = createResponse();
    await controller.listarMisCompras({
      user: { id: 5, rol: 'comprador' }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.compras.length, 1);
    assert.equal(res.body.compras[0].precio_pagado, '285000');
  });

  test('modifica el nombre del pasajero de una compra activa', async () => {
    const controller = createCompraController(createDatabase({
      purchaseRecord: {
        compra_id: 44,
        user_id: 5,
        estado: 'activa',
        nombre_pasajero: 'Juan Perez'
      }
    }));
    const res = createResponse();
    await controller.modificarCompra({
      user: { id: 5, rol: 'comprador' },
      params: { compra_id: '44' },
      body: { nombre_pasajero: 'Juan Carlos Perez' }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.compra.nombre_pasajero, 'Juan Carlos Perez');
  });

  test('impide modificar una compra cancelada', async () => {
    const controller = createCompraController(createDatabase({
      purchaseRecord: {
        compra_id: 44,
        user_id: 5,
        estado: 'cancelada'
      }
    }));
    const res = createResponse();
    await controller.modificarCompra({
      user: { id: 5, rol: 'comprador' },
      params: { compra_id: '44' },
      body: { nombre_pasajero: 'Juan Perez' }
    }, res);

    assert.equal(res.statusCode, 409);
  });

  test('cancela una compra y reembolsa ambos vuelos', async () => {
    const refunded = [];
    const controller = createCompraController(createDatabase({
      purchaseRecord: {
        compra_id: 44,
        user_id: 5,
        estado: 'activa',
        vuelo_ida_id: 10,
        vuelo_vuelta_id: 11,
        venta_vuelo_ida_id: 101,
        venta_vuelo_vuelta_id: 102
      }
    }), {
      flightApiClient: {
        refundFlight: async (flightId, saleId) => refunded.push({ flightId, saleId })
      }
    });
    const res = createResponse();
    await controller.cancelarCompra({
      user: { id: 5, rol: 'comprador' },
      params: { compra_id: '44' }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(refunded, [
      { flightId: 10, saleId: 101 },
      { flightId: 11, saleId: 102 }
    ]);
  });

  test('valida identificador y nombre del pasajero al comprar', async () => {
    const controller = createCompraController(createDatabase());
    const invalidId = createResponse();
    await controller.comprar({
      user: { id: 5 },
      body: { paquete_id: 0, nombre_pasajero: 'Juan Perez' }
    }, invalidId);
    assert.equal(invalidId.statusCode, 400);

    const invalidPassenger = createResponse();
    await controller.comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: '   ' }
    }, invalidPassenger);
    assert.equal(invalidPassenger.statusCode, 400);
  });

  test('maneja errores de consulta y paquetes inexistentes al comprar', async (context) => {
    context.mock.method(console, 'error', () => {});

    const dbError = createResponse();
    await createCompraController(createDatabase({
      selectError: new Error('base caída')
    })).comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, dbError);
    assert.equal(dbError.statusCode, 500);

    const missing = createResponse();
    await createCompraController(createDatabase({ packageRecord: null })).comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, missing);
    assert.equal(missing.statusCode, 404);
  });

  test('devuelve errores tipados y genéricos al vender el vuelo de ida', async (context) => {
    context.mock.method(console, 'error', () => {});
    const request = {
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    };

    const typedError = createResponse();
    await createCompraController(createDatabase(), {
      flightApiClient: {
        sellFlight: async () => { throw new FlightApiError('Sin disponibilidad.', 409); }
      }
    }).comprar(request, typedError);
    assert.equal(typedError.statusCode, 409);

    const unexpectedError = createResponse();
    await createCompraController(createDatabase(), {
      flightApiClient: {
        sellFlight: async () => { throw new Error('conexión perdida'); }
      }
    }).comprar(request, unexpectedError);
    assert.equal(unexpectedError.statusCode, 500);
  });

  test('devuelve errores tipados al vender el vuelo de vuelta y revierte ida', async () => {
    const refunds = [];
    const res = createResponse();
    await createCompraController(createDatabase(), {
      flightApiClient: {
        sellFlight: async (id) => {
          if (id === 11) throw new FlightApiError('Vuelo de vuelta lleno.', 409);
          return { id: 101 };
        },
        refundFlight: async (flightId, saleId) => refunds.push({ flightId, saleId })
      }
    }).comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, res);

    assert.equal(res.statusCode, 409);
    assert.deepEqual(refunds, [{ flightId: 10, saleId: 101 }]);
  });

  test('continúa el manejo del error si falla la compensación de la venta', async (context) => {
    context.mock.method(console, 'error', () => {});
    const res = createResponse();
    await createCompraController(createDatabase(), {
      flightApiClient: {
        sellFlight: async (id) => {
          if (id === 11) throw new Error('falló vuelta');
          return { id: 101 };
        },
        refundFlight: async () => { throw new Error('falló reembolso'); }
      }
    }).comprar({
      user: { id: 5 },
      body: { paquete_id: 1, nombre_pasajero: 'Juan Perez' }
    }, res);

    assert.equal(res.statusCode, 500);
  });

  test('valida, busca y maneja errores al modificar compras', async (context) => {
    context.mock.method(console, 'error', () => {});
    const user = { id: 5, rol: 'comprador' };

    const invalidId = createResponse();
    await createCompraController(createDatabase()).modificarCompra({
      user, params: { compra_id: '0' }, body: { nombre_pasajero: 'Juan Perez' }
    }, invalidId);
    assert.equal(invalidId.statusCode, 400);

    const invalidPassenger = createResponse();
    await createCompraController(createDatabase()).modificarCompra({
      user, params: { compra_id: '44' }, body: { nombre_pasajero: ' ' }
    }, invalidPassenger);
    assert.equal(invalidPassenger.statusCode, 400);

    const missing = createResponse();
    await createCompraController(createDatabase()).modificarCompra({
      user, params: { compra_id: '44' }, body: { nombre_pasajero: 'Juan Perez' }
    }, missing);
    assert.equal(missing.statusCode, 404);

    const dbError = createResponse();
    await createCompraController(createDatabase({
      selectError: new Error('base caída')
    })).modificarCompra({
      user, params: { compra_id: '44' }, body: { nombre_pasajero: 'Juan Perez' }
    }, dbError);
    assert.equal(dbError.statusCode, 500);
  });

  test('maneja errores y restricciones al cancelar compras', async (context) => {
    context.mock.method(console, 'error', () => {});
    const request = { user: { id: 5, rol: 'comprador' }, params: { compra_id: '44' } };

    const invalidId = createResponse();
    await createCompraController(createDatabase()).cancelarCompra({
      ...request, params: { compra_id: 'x' }
    }, invalidId);
    assert.equal(invalidId.statusCode, 400);

    const missing = createResponse();
    await createCompraController(createDatabase()).cancelarCompra(request, missing);
    assert.equal(missing.statusCode, 404);

    const alreadyCancelled = createResponse();
    await createCompraController(createDatabase({
      purchaseRecord: { estado: 'cancelada' }
    })).cancelarCompra(request, alreadyCancelled);
    assert.equal(alreadyCancelled.statusCode, 409);

    const refundFailure = createResponse();
    await createCompraController(createDatabase({
      purchaseRecord: {
        estado: 'activa',
        vuelo_ida_id: 10,
        vuelo_vuelta_id: 11,
        venta_vuelo_ida_id: 101,
        venta_vuelo_vuelta_id: 102
      }
    }), {
      flightApiClient: {
        refundFlight: async (id) => {
          if (id === 11) throw new Error('reembolso rechazado');
        }
      }
    }).cancelarCompra(request, refundFailure);
    assert.equal(refundFailure.statusCode, 502);

    const updateFailure = createResponse();
    await createCompraController(createDatabase({
      purchaseRecord: {
        estado: 'activa',
        vuelo_ida_id: 10,
        vuelo_vuelta_id: 11,
        venta_vuelo_ida_id: 101,
        venta_vuelo_vuelta_id: 102
      },
      updateError: new Error('base caída')
    }), {
      flightApiClient: { refundFlight: async () => {} }
    }).cancelarCompra(request, updateFailure);
    assert.equal(updateFailure.statusCode, 500);
  });

  test('lista compras de administración y maneja errores de consulta', async (context) => {
    context.mock.method(console, 'error', () => {});
    const adminList = createResponse();
    await createCompraController(createDatabase({
      purchases: [{ compra_id: 44 }]
    })).listarMisCompras({ user: { id: 1, rol: 'admin' } }, adminList);
    assert.equal(adminList.statusCode, 200);
    assert.equal(adminList.body.compras.length, 1);

    const failure = createResponse();
    await createCompraController(createDatabase({
      selectError: new Error('base caída')
    })).listarMisCompras({ user: { id: 1, rol: 'admin' } }, failure);
    assert.equal(failure.statusCode, 500);
  });

  test('lista compras del usuario y consulta por id según rol', async (context) => {
    context.mock.method(console, 'error', () => {});
    const record = { compra_id: 44, user_id: 5, estado: 'activa' };
    const controller = createCompraController(createDatabase({
      purchases: [record],
      purchaseRecord: record
    }));

    const userList = createResponse();
    await controller.listarComprasUsuario({ user: { id: 5 } }, userList);
    assert.equal(userList.statusCode, 200);

    const adminRead = createResponse();
    await controller.obtenerCompra({
      user: { id: 1, rol: 'admin' }, params: { compra_id: '44' }
    }, adminRead);
    assert.equal(adminRead.statusCode, 200);

    const invalidId = createResponse();
    await controller.obtenerCompra({
      user: { id: 5, rol: 'comprador' }, params: { compra_id: '0' }
    }, invalidId);
    assert.equal(invalidId.statusCode, 400);

    const missing = createResponse();
    await createCompraController(createDatabase()).obtenerCompra({
      user: { id: 5, rol: 'comprador' }, params: { compra_id: '44' }
    }, missing);
    assert.equal(missing.statusCode, 404);
  });

  test('lista ventas de agencia y maneja falta de asociación y errores', async (context) => {
    context.mock.method(console, 'error', () => {});
    const user = { id: 7 };

    const noAgency = createResponse();
    await createCompraController(createDatabase()).listarComprasAgencia({ user }, noAgency);
    assert.equal(noAgency.statusCode, 403);

    const success = createResponse();
    await createCompraController(createDatabase({
      purchases: [{ compra_id: 44 }],
      purchaseRecord: { agencia_id: 3 }
    })).listarComprasAgencia({ user }, success);
    assert.equal(success.statusCode, 200);

    const dbError = createResponse();
    await createCompraController(createDatabase({
      selectError: new Error('base caída')
    })).listarComprasAgencia({ user }, dbError);
    assert.equal(dbError.statusCode, 500);
  });
});
