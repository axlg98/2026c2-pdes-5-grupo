import assert from "node:assert/strict";
import test, { after } from "node:test";
import jwt from "jsonwebtoken";
import { auth } from "../middleware/auth.js";
import { createFlightController } from "../controllers/flightController.js";
import { createInitializationController } from "../controllers/initializationController.js";

const createResponse = () => ({
  statusCode: 200,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  }
});

const emptyDatabase = () => ({
  execute: async () => [],
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        where: async () => [],
        orderBy: async () => []
      }),
      where: async () => [],
      orderBy: async () => []
    })
  }),
  insert: () => ({
    values: () => ({
      returning: async () => [],
      onConflictDoNothing: () => ({
        returning: async () => []
      })
    })
  }),
  update: () => ({
    set: () => ({
      where: () => ({
        returning: async () => []
      })
    })
  }),
  transaction: async (callback) => callback({}),
  transactionFailure: null
});

const secretAnterior = process.env.JWT_SECRET;

after(() => {
  if (secretAnterior === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = secretAnterior;
});

test("auth rechaza credenciales faltantes, secret ausente y roles inválidos", () => {
  const res = createResponse();
  assert.equal(auth({ headers: {} }, res, () => {}), res);
  assert.equal(res.statusCode, 401);

  process.env.JWT_SECRET = "coverage-secret";
  const wrongRole = createResponse();
  const tokenComprador = jwt.sign({ id: 1, rol: "comprador" }, process.env.JWT_SECRET);
  auth({ headers: { authorization: `Bearer ${tokenComprador}` } }, wrongRole, () => {});
  assert.equal(wrongRole.statusCode, 403);

  const invalidToken = createResponse();
  auth({ headers: { authorization: "Bearer invalido" } }, invalidToken, () => {});
  assert.equal(invalidToken.statusCode, 401);

  delete process.env.JWT_SECRET;
  const noSecret = createResponse();
  auth({ headers: { authorization: "Bearer cualquiera" } }, noSecret, () => {});
  assert.equal(noSecret.statusCode, 500);

  process.env.JWT_SECRET = "coverage-secret";
  const valid = createResponse();
  let nextCalled = false;
  const token = jwt.sign({ id: 1, rol: "admin" }, process.env.JWT_SECRET);
  auth({ headers: { authorization: `Bearer ${token}` } }, valid, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test("health informa conexión exitosa y fallida", async () => {
  const controller = createFlightController({
    execute: async () => []
  });
  const ok = createResponse();
  await controller.health({}, ok);
  assert.equal(ok.statusCode, 200);

  const controllerError = createFlightController({
    execute: async () => { throw new Error("db"); }
  });
  const error = createResponse();
  await controllerError.health({}, error);
  assert.equal(error.statusCode, 503);
});

test("lista aerolineas y valida la creación", async () => {
  const database = emptyDatabase();
  database.select = () => ({
    from: () => ({
      orderBy: async () => [{ id: 1, nombre: "A", pais: "AR" }]
    })
  });
  const controller = createFlightController(database);
  const listed = createResponse();
  await controller.listAirlines({}, listed);
  assert.equal(listed.statusCode, 200);

  for (const body of [null, {}, { nombre: "A" }, { nombre: " ", pais: "AR" }]) {
    const res = createResponse();
    await controller.createAirline({ body }, res);
    assert.equal(res.statusCode, 400);
  }

  database.insert = () => ({
    values: () => ({ returning: async () => [{ id: 1, nombre: "A", pais: "AR" }] })
  });
  const created = createResponse();
  await controller.createAirline({ body: { nombre: " A ", pais: " AR " } }, created);
  assert.equal(created.statusCode, 201);

  database.insert = () => ({
    values: () => ({
      returning: async () => { throw Object.assign(new Error("duplicada"), { code: "23505" }); }
    })
  });
  const duplicate = createResponse();
  await controller.createAirline({ body: { nombre: "A", pais: "AR" } }, duplicate);
  assert.equal(duplicate.statusCode, 409);

  database.insert = () => ({
    values: () => ({ returning: async () => { throw new Error("db"); } })
  });
  const failed = createResponse();
  await controller.createAirline({ body: { nombre: "A", pais: "AR" } }, failed);
  assert.equal(failed.statusCode, 500);
});

test("lista y obtiene vuelos con filtros y validaciones", async () => {
  const database = emptyDatabase();
  const result = [{ id: 1, codigo: "AR100" }];
  database.select = () => ({
    from: () => ({
      innerJoin: () => ({
        where: () => ({
          orderBy: async () => result
        })
      })
    })
  });
  const controller = createFlightController(database);

  const listed = createResponse();
  await controller.listFlights({
    query: {
      origen: "Buenos",
      destino: "Mendoza",
      fechaDesde: "2026-01-01",
      fechaHasta: "2026-12-31",
      soloDisponibles: "true",
      aerolineaId: "2",
      invalida: "ignorada"
    }
  }, listed);
  assert.equal(listed.statusCode, 200);

  database.select = () => ({
    from: () => ({
      innerJoin: () => ({
        where: async () => []
      })
    })
  });
  const invalidId = createResponse();
  await controller.getFlight({ params: { id: "abc" } }, invalidId);
  assert.equal(invalidId.statusCode, 400);

  const notFound = createResponse();
  await controller.getFlight({ params: { id: "9" } }, notFound);
  assert.equal(notFound.statusCode, 404);

  database.select = () => ({
    from: () => ({
      innerJoin: () => ({
        where: async () => [{ id: 9, codigo: "AR900" }]
      })
    })
  });
  const found = createResponse();
  await controller.getFlight({ params: { id: "9" } }, found);
  assert.equal(found.statusCode, 200);
});

test("crea vuelos y gestiona validaciones y errores", async () => {
  const database = emptyDatabase();
  const controller = createFlightController(database);

  const invalid = createResponse();
  await controller.createFlight({ body: { origen: "A" } }, invalid);
  assert.equal(invalid.statusCode, 400);

  database.insert = () => ({
    values: () => ({ returning: async () => [{ id: 1, codigo: "AR100" }] })
  });
  const created = createResponse();
  await controller.createFlight({
    body: { aerolineaId: 1, codigo: " AR100 ", fecha: "2026-01-01", hora: "10:00", origen: " Buenos Aires ", destino: " Mendoza ", capacidad: 100 }
  }, created);
  assert.equal(created.statusCode, 201);

  for (const [code, status] of [["23505", 409], ["23503", 404], ["DB", 500]]) {
    database.insert = () => ({
      values: () => ({
        returning: async () => { throw Object.assign(new Error(code), code === "DB" ? {} : { code }); }
      })
    });
    const res = createResponse();
    await controller.createFlight({
      body: { aerolineaId: 1, codigo: "AR100", fecha: "2026-01-01", hora: "10:00", origen: "A", destino: "B", capacidad: 10 }
    }, res);
    assert.equal(res.statusCode, status);
  }
});

test("vende vuelos cubriendo éxito y ramas de error", async () => {
  const database = emptyDatabase();
  const controller = createFlightController(database);

  const invalid = createResponse();
  await controller.sellFlight({ params: { id: "x" }, body: {} }, invalid);
  assert.equal(invalid.statusCode, 400);

  database.transaction = async (callback) => callback({
    update: () => ({
      set: () => ({
        where: () => ({ returning: async () => [{ id: 1, disponibilidad: 9 }] })
      })
    }),
    insert: () => ({
      values: () => ({ returning: async () => [{ id: 3, nombrePasajero: "Ana" }] })
    })
  });
  const sold = createResponse();
  await controller.sellFlight({ params: { id: "1" }, body: { nombrePasajero: " Ana " } }, sold);
  assert.equal(sold.statusCode, 201);

  database.transaction = async () => null;
  database.select = () => ({
    from: () => ({ where: async () => [{ id: 1 }] })
  });
  const unavailable = createResponse();
  await controller.sellFlight({ params: { id: "1" }, body: { nombrePasajero: "Ana" } }, unavailable);
  assert.equal(unavailable.statusCode, 409);

  database.select = () => ({
    from: () => ({ where: async () => [] })
  });
  const missing = createResponse();
  await controller.sellFlight({ params: { id: "1" }, body: { nombrePasajero: "Ana" } }, missing);
  assert.equal(missing.statusCode, 404);

  database.transaction = async () => { throw Object.assign(new Error("fk"), { code: "23503" }); };
  const missingFk = createResponse();
  await controller.sellFlight({ params: { id: "1" }, body: { nombrePasajero: "Ana" } }, missingFk);
  assert.equal(missingFk.statusCode, 404);

  database.transaction = async () => { throw new Error("db"); };
  const failed = createResponse();
  await controller.sellFlight({ params: { id: "1" }, body: { nombrePasajero: "Ana" } }, failed);
  assert.equal(failed.statusCode, 500);
});

test("reembolsa ventas y lista ventas", async () => {
  const database = emptyDatabase();
  const controller = createFlightController(database);

  const invalid = createResponse();
  await controller.refundFlight({ params: { id: "x" }, body: {} }, invalid);
  assert.equal(invalid.statusCode, 400);

  let refundedSale = false;
  database.transaction = async (callback) => callback({
    select: () => ({
      from: () => ({ where: async () => [{ id: 3 }] })
    }),
    update: () => {
      const updateNumber = refundedSale ? 1 : 0;
      refundedSale = true;
      return {
        set: () => ({
          where: () => ({
            returning: async () => updateNumber ? [{ id: 3, reembolsado: true }] : [{ id: 1, disponibilidad: 10 }]
          })
        })
      };
    }
  });
  const refunded = createResponse();
  await controller.refundFlight({ params: { id: "1" }, body: { ventaId: "3" } }, refunded);
  assert.equal(refunded.statusCode, 200);

  database.transaction = async () => null;
  const missing = createResponse();
  await controller.refundFlight({ params: { id: "1" }, body: { ventaId: "3" } }, missing);
  assert.equal(missing.statusCode, 404);

  database.transaction = async () => { throw new Error("db"); };
  const failed = createResponse();
  await controller.refundFlight({ params: { id: "1" }, body: { ventaId: "3" } }, failed);
  assert.equal(failed.statusCode, 500);

  database.select = () => ({
    from: () => ({
      innerJoin: () => ({
        where: () => ({
          orderBy: async () => [{ id: 3 }]
        }),
        orderBy: async () => [{ id: 3 }]
      })
    })
  });
  const listNoFilter = createResponse();
  await controller.listSales({ query: {} }, listNoFilter);
  assert.equal(listNoFilter.statusCode, 200);
  const listFilter = createResponse();
  await controller.listSales({ query: { vueloId: "1" } }, listFilter);
  assert.equal(listFilter.statusCode, 200);
});

test("inicialización cubre éxito y error", async () => {
  let insertCount = 0;
  const database = {
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            insertCount++;
            return insertCount === 1 ? [{ id: 1, nombre: "A" }] : [{ id: 10, codigo: "AR100" }];
          }
        })
      })
    }),
    select: () => ({
      from: async () => [{ id: 1, nombre: "A" }]
    })
  };
  const controller = createInitializationController(database);
  const success = createResponse();
  await controller.initialize({}, success);
  assert.equal(success.statusCode, 200);

  const failedController = createInitializationController({
    insert: () => { throw new Error("db"); }
  });
  const failed = createResponse();
  await failedController.initialize({}, failed);
  assert.equal(failed.statusCode, 500);
});
