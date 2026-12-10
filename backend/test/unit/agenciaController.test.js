import {createAgenciaController} from '../../controllers/agenciaController.js';
import test, {describe, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import { agencia, hoteles, paquete, usuarios } from '../../db/schema.js';

const createResponse = () => ({
    statusCode:200,
    body: undefined,
    status(code){
        this.statusCode = code;
        return this;
    },
    json(payload) {
        this.body = payload;
        return this;
    }
});

const createDatabase = ({
  agencias = [],
  hoteles: hotelesResult = [],
  paquetes = [],
  insertResult = [],
  deleteResult = []
} = {}) => {
    let consultas = 0;
    return {
        select() {
            const filas = consultas++ == 0 ? agencias : paquetes;
            return {
                from(table) {
                    const query = {
                        innerJoin() {
                            return query;
                        },
                        where: async () => table === agencia
                          ? agencias
                          : table === hoteles
                            ? hotelesResult
                            : paquetes
                    };
                    return query;
                }
            };
        },
        insert() {
            return {
                values: () => ({
                    returning: async () => insertResult
                })
            };
        },
        delete(){
            return {
                where: () => ({
                    returning: async () => deleteResult
                })
            };
        },
    };
};

const createMockDatabase = ({
  selects = [],
  selectErrors = [],
  inserts = [],
  insertErrors = [],
  updates = [],
  updateErrors = [],
  deletes = [],
  deleteErrors = []
} = {}) => {
  let selectIndex = 0;
  let insertIndex = 0;
  let updateIndex = 0;
  let deleteIndex = 0;
  const resultOrError = (results, errors, index) => {
    if (errors[index]) throw errors[index];
    return results[index] ?? [];
  };

  return {
    select() {
      return {
        from() {
          const index = selectIndex++;
          const query = {
            innerJoin() {
              return query;
            },
            where() {
              return query;
            },
            orderBy() {
              return query;
            },
            then(resolve, reject) {
              try {
                resolve(resultOrError(selects, selectErrors, index));
              } catch (error) {
                reject(error);
              }
            }
          };
          return query;
        }
      };
    },
    insert() {
      const index = insertIndex++;
      return {
        values() {
          return {
            returning: async () => resultOrError(inserts, insertErrors, index)
          };
        }
      };
    },
    update() {
      const index = updateIndex++;
      return {
        set() {
          return {
            where() {
              return {
                returning: async () => resultOrError(updates, updateErrors, index)
              };
            }
          };
        }
      };
    },
    delete() {
      const index = deleteIndex++;
      return {
        where() {
          return {
            returning: async () => resultOrError(deletes, deleteErrors, index)
          };
        }
      };
    }
  };
};

const agenciaValida = { agencia_id: 1, user_id: 123 };
const bodyPaqueteValido = {
  idUsuario: 123,
  nombre: 'Bariloche',
  destino: 'Bariloche',
  origen: 'Buenos Aires',
  descripcion: 'demo',
  precio: 1000,
  hotel_id: 1,
  vuelo_ida_id: 10,
  vuelo_vuelta_id: 11,
  fecha_ida: '2027-01-15',
  fecha_vuelta: '2027-01-22'
};

const flightApiClientValido = {
  getFlight: async (id) => id === 10 ? {
    id: 10,
    origen: 'Buenos Aires',
    destino: 'Bariloche',
    fecha: '2027-01-15',
    disponibilidad: 100
  } : {
    id: 11,
    origen: 'Bariloche',
    destino: 'Buenos Aires',
    fecha: '2027-01-22',
    disponibilidad: 100
  }
};

describe('Obtener mis paquetes', () =>{
    test('Devuelve 200 si devuelve los paquetes de la agencia del usuario', async () => {
        const paquetes = [
            { id: 1, nombre: 'Paquete 1', agencia_id: 1 },
            { id: 2, nombre: 'Paquete 2', agencia_id: 1 }
        ];

        const agencias = [{ agencia_id: 1, user_id: 123 }];
        const controller = createAgenciaController(createDatabase({ agencias, paquetes }));
        const req = { query: { idUsuario: 123 }, user: { id: 123 } };
        const res = createResponse();

        await controller.obtenerMisPaquetes(req, res);

        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { paquetes });   
    });

    test('Devuelve 403 si el usuario no tiene agencia', async () => {
        const controller = createAgenciaController(createDatabase({ agencias: [], paquetes: [] }));
        const req = { query: { idUsuario: 999 }, user: { id: 999 } };
        const res = createResponse();

        await controller.obtenerMisPaquetes(req, res);

        assert.equal(res.statusCode, 403);
    });

    test('Devuelve 500 si la base de datos falla', async () => {
        const database = {
            select() {
                return {
                    from() {
                        return {
                            where: async () => { throw new Error('Conexión perdida'); }
                        };
                    }
                };
            }
        };
        const controller = createAgenciaController(database);
        const req = { query: { idUsuario: 1 }, user: { id: 1 } };
        const res = createResponse();

        await controller.obtenerMisPaquetes(req, res);

        assert.equal(res.statusCode, 500);
    });
})

describe('Alta de paquete', () => {

    let res;

    beforeEach(() => {
        res = createResponse();
    });

    test('Devuelve 201 y crea un paquete correctamente', async () => {
        const nuevoPaquete = { id: 1, nombre: 'Bariloche', agencia_id: 1 };
        

        const controller = createAgenciaController(
          createDatabase({
            agencias: [agenciaValida],
            hoteles: [{ id: 1, nombre: 'Hotel Demo', destino: 'Bariloche' }],
            insertResult: [nuevoPaquete]
          }),
          { flightApiClient: flightApiClientValido }
        );

        await controller.altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, res);

        assert.equal(res.statusCode, 201);
        assert.equal(res.body.paquete.nombre, 'Bariloche')
    })

    test('rechaza cuando el hotel no pertenece al destino', async () => {
      const controller = createAgenciaController(
        createDatabase({
          agencias: [agenciaValida],
          hoteles: [{ id: 1, nombre: 'Hotel Demo', destino: 'Mendoza' }]
        }),
        { flightApiClient: flightApiClientValido }
      );

      await controller.altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, res);

      assert.equal(res.statusCode, 400);
      assert.equal(res.body.error, 'El hotel debe pertenecer al destino del paquete.');
    });

    test('rechaza cuando el vuelo de ida no coincide con el paquete', async () => {
      const controller = createAgenciaController(
        createDatabase({
          agencias: [agenciaValida],
          hoteles: [{ id: 1, nombre: 'Hotel Demo', destino: 'Bariloche' }]
        }),
        {
          flightApiClient: {
            getFlight: async (id) => id === 10 ? {
              id: 10,
              origen: 'Cordoba',
              destino: 'Bariloche',
              fecha: '2027-01-15',
              disponibilidad: 100
            } : flightApiClientValido.getFlight(id)
          }
        }
      );

      await controller.altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, res);

      assert.equal(res.statusCode, 400);
      assert.match(res.body.error, /vuelo de ida/);
    });

    test('rechaza vuelos sin disponibilidad', async () => {
      const controller = createAgenciaController(
        createDatabase({
          agencias: [agenciaValida],
          hoteles: [{ id: 1, nombre: 'Hotel Demo', destino: 'Bariloche' }]
        }),
        {
          flightApiClient: {
            getFlight: async (id) => ({
              id,
              origen: id === 10 ? 'Buenos Aires' : 'Bariloche',
              destino: id === 10 ? 'Bariloche' : 'Buenos Aires',
              fecha: id === 10 ? '2027-01-15' : '2027-01-22',
              disponibilidad: 0
            })
          }
        }
      );

      await controller.altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, res);

      assert.equal(res.statusCode, 409);
      assert.match(res.body.error, /disponibilidad/);
    });
})

describe('Gestión de agencias', () => {
  test('lista agencias y usuarios y consulta agencias por id/perfil', async () => {
    const agenciaResult = { agencia_id: 3, user_id: 9, nombre: 'Sur' };
    const usuarioAgencia = { id: 9, nombre: 'Agente', rol: 'agencia' };
    const controller = createAgenciaController(createMockDatabase({
      selects: [[agenciaResult], [agenciaResult], [agenciaResult], [usuarioAgencia]]
    }));

    const listadas = createResponse();
    await controller.listarAgencias({}, listadas);
    assert.deepEqual(listadas.body.agencias, [agenciaResult]);

    const porId = createResponse();
    await controller.obtenerAgencia({ params: { agencia_id: '3' } }, porId);
    assert.equal(porId.statusCode, 200);
    assert.deepEqual(porId.body.agencia, agenciaResult);

    const propias = createResponse();
    await controller.obtenerMiAgencia({ user: { id: 9 } }, propias);
    assert.deepEqual(propias.body.agencia, agenciaResult);

    const usuariosAgencia = createResponse();
    await controller.listarUsuariosAgencia({}, usuariosAgencia);
    assert.deepEqual(usuariosAgencia.body.usuarios, [usuarioAgencia]);
  });

  test('maneja errores y resultados vacíos en consultas de agencias', async () => {
    const error = new Error('base caída');
    const listError = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [error]
    })).listarAgencias({}, listError);
    assert.equal(listError.statusCode, 500);

    const invalidId = createResponse();
    await createAgenciaController(createMockDatabase())
      .obtenerAgencia({ params: { agencia_id: '0' } }, invalidId);
    assert.equal(invalidId.statusCode, 400);

    const missing = createResponse();
    await createAgenciaController(createMockDatabase())
      .obtenerAgencia({ params: { agencia_id: '3' } }, missing);
    assert.equal(missing.statusCode, 404);

    const lookupError = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [error]
    })).obtenerAgencia({ params: { agencia_id: '3' } }, lookupError);
    assert.equal(lookupError.statusCode, 500);

    const noOwnAgency = createResponse();
    await createAgenciaController(createMockDatabase())
      .obtenerMiAgencia({ user: { id: 9 } }, noOwnAgency);
    assert.equal(noOwnAgency.statusCode, 404);

    const ownAgencyError = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [error]
    })).obtenerMiAgencia({ user: { id: 9 } }, ownAgencyError);
    assert.equal(ownAgencyError.statusCode, 500);

    const usersError = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [error]
    })).listarUsuariosAgencia({}, usersError);
    assert.equal(usersError.statusCode, 500);
  });

  test('crea agencias validando datos, rol y duplicados', async () => {
    const req = (body) => ({ body });

    const faltanCampos = createResponse();
    await createAgenciaController(createMockDatabase())
      .altaAgencia(req({ nombre: ' ', email: 'a@test.com', user_id: 9 }), faltanCampos);
    assert.equal(faltanCampos.statusCode, 400);

    const idInvalido = createResponse();
    await createAgenciaController(createMockDatabase())
      .altaAgencia(req({ nombre: 'Sur', email: 'a@test.com', user_id: 'x' }), idInvalido);
    assert.equal(idInvalido.statusCode, 400);

    const noExisteUsuario = createResponse();
    await createAgenciaController(createMockDatabase())
      .altaAgencia(req({ nombre: 'Sur', email: 'a@test.com', user_id: 9 }), noExisteUsuario);
    assert.equal(noExisteUsuario.statusCode, 404);

    const rolIncorrecto = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ id: 9, rol: 'comprador' }]]
    })).altaAgencia(req({ nombre: 'Sur', email: 'a@test.com', user_id: 9 }), rolIncorrecto);
    assert.equal(rolIncorrecto.statusCode, 400);

    const creada = { agencia_id: 4, user_id: 9, nombre: 'Sur', telefono: null };
    const success = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ id: 9, rol: 'agencia' }]],
      inserts: [[creada]]
    })).altaAgencia(req({
      nombre: ' Sur ',
      email: ' sur@test.com ',
      telefono: ' ',
      user_id: '9'
    }), success);
    assert.equal(success.statusCode, 201);
    assert.deepEqual(success.body.agencia, creada);

    const duplicate = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ id: 9, rol: 'agencia' }]],
      insertErrors: [Object.assign(new Error('duplicado'), { cause: { code: '23505' } })]
    })).altaAgencia(req({ nombre: 'Sur', email: 'a@test.com', user_id: 9 }), duplicate);
    assert.equal(duplicate.statusCode, 409);

    const dbError = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ id: 9, rol: 'agencia' }]],
      insertErrors: [new Error('base caída')]
    })).altaAgencia(req({ nombre: 'Sur', email: 'a@test.com', user_id: 9 }), dbError);
    assert.equal(dbError.statusCode, 500);
  });

  test('modifica agencias con y sin reasignación y valida conflictos', async () => {
    const req = (agenciaId, body) => ({ params: { agencia_id: agenciaId }, body });

    const idInvalido = createResponse();
    await createAgenciaController(createMockDatabase())
      .modificarAgencia(req('0', {}), idInvalido);
    assert.equal(idInvalido.statusCode, 400);

    const bodyInvalido = createResponse();
    await createAgenciaController(createMockDatabase())
      .modificarAgencia(req('3', { nombre: '', email: 'a@test.com' }), bodyInvalido);
    assert.equal(bodyInvalido.statusCode, 400);

    const userIdInvalido = createResponse();
    await createAgenciaController(createMockDatabase())
      .modificarAgencia(req('3', {
        nombre: 'Sur', email: 'a@test.com', user_id: 'x'
      }), userIdInvalido);
    assert.equal(userIdInvalido.statusCode, 400);

    const userNoValido = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ id: 8, rol: 'comprador' }]]
    })).modificarAgencia(req('3', {
      nombre: 'Sur', email: 'a@test.com', user_id: 8
    }), userNoValido);
    assert.equal(userNoValido.statusCode, 400);

    const actualizada = { agencia_id: 3, nombre: 'Sur', email: 'sur@test.com' };
    const success = createResponse();
    await createAgenciaController(createMockDatabase({
      updates: [[actualizada]]
    })).modificarAgencia(req('3', {
      nombre: ' Sur ', email: ' sur@test.com ', telefono: ''
    }), success);
    assert.equal(success.statusCode, 200);

    const reasignada = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ id: 8, rol: 'agencia' }]],
      updates: [[{ ...actualizada, user_id: 8 }]]
    })).modificarAgencia(req('3', {
      nombre: 'Sur', email: 'sur@test.com', user_id: '8'
    }), reasignada);
    assert.equal(reasignada.statusCode, 200);

    const missing = createResponse();
    await createAgenciaController(createMockDatabase())
      .modificarAgencia(req('3', { nombre: 'Sur', email: 'sur@test.com' }), missing);
    assert.equal(missing.statusCode, 404);

    const duplicate = createResponse();
    await createAgenciaController(createMockDatabase({
      updateErrors: [Object.assign(new Error('duplicado'), { code: '23505' })]
    })).modificarAgencia(req('3', { nombre: 'Sur', email: 'sur@test.com' }), duplicate);
    assert.equal(duplicate.statusCode, 409);

    const failure = createResponse();
    await createAgenciaController(createMockDatabase({
      updateErrors: [new Error('base caída')]
    })).modificarAgencia(req('3', { nombre: 'Sur', email: 'sur@test.com' }), failure);
    assert.equal(failure.statusCode, 500);
  });

  test('modifica la agencia del usuario y maneja ausencias y errores', async () => {
    const request = (body) => ({ user: { id: 9 }, body });

    const noExiste = createResponse();
    await createAgenciaController(createMockDatabase())
      .modificarMiAgencia(request({ nombre: 'Sur', email: 'sur@test.com' }), noExiste);
    assert.equal(noExiste.statusCode, 404);

    const bodyInvalido = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]]
    })).modificarMiAgencia(request({ nombre: ' ', email: 'sur@test.com' }), bodyInvalido);
    assert.equal(bodyInvalido.statusCode, 400);

    const success = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]],
      updates: [[{ agencia_id: 1, nombre: 'Sur' }]]
    })).modificarMiAgencia(request({
      nombre: ' Sur ',
      email: ' sur@test.com ',
      telefono: ' '
    }), success);
    assert.equal(success.statusCode, 200);

    const duplicate = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]],
      updateErrors: [Object.assign(new Error('duplicado'), { code: '23505' })]
    })).modificarMiAgencia(request({ nombre: 'Sur', email: 'sur@test.com' }), duplicate);
    assert.equal(duplicate.statusCode, 409);

    const failure = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [new Error('base caída')]
    })).modificarMiAgencia(request({ nombre: 'Sur', email: 'sur@test.com' }), failure);
    assert.equal(failure.statusCode, 500);
  });

  test('elimina agencias vacías y rechaza las asociadas a paquetes', async () => {
    const invalid = createResponse();
    await createAgenciaController(createMockDatabase())
      .bajaAgencia({ params: { agencia_id: '0' } }, invalid);
    assert.equal(invalid.statusCode, 400);

    const withPackages = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[{ paquete_id: 1 }]]
    })).bajaAgencia({ params: { agencia_id: '1' } }, withPackages);
    assert.equal(withPackages.statusCode, 409);

    const missing = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[]]
    })).bajaAgencia({ params: { agencia_id: '1' } }, missing);
    assert.equal(missing.statusCode, 404);

    const removed = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[]],
      deletes: [[{ agencia_id: 1 }]]
    })).bajaAgencia({ params: { agencia_id: '1' } }, removed);
    assert.equal(removed.statusCode, 200);

    const failure = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [new Error('base caída')]
    })).bajaAgencia({ params: { agencia_id: '1' } }, failure);
    assert.equal(failure.statusCode, 500);
  });

  test('valida los datos obligatorios, identificadores, fechas y hoteles del paquete', async () => {
    const invalidPackages = [
      [{ ...bodyPaqueteValido, nombre: '' }, 400],
      [{ ...bodyPaqueteValido, precio: 'cero' }, 400],
      [{ ...bodyPaqueteValido, hotel_id: 0 }, 400],
      [{ ...bodyPaqueteValido, vuelo_vuelta_id: 10 }, 400],
      [{ ...bodyPaqueteValido, fecha_ida: '2027-02-30' }, 400],
      [{ ...bodyPaqueteValido, fecha_vuelta: '2027-01-01' }, 400]
    ];

    for (const [body, expectedStatus] of invalidPackages) {
      const res = createResponse();
      await createAgenciaController(createMockDatabase({
        selects: [[agenciaValida]]
      }), { flightApiClient: flightApiClientValido })
        .altaPaquete({ body, user: { id: 123 } }, res);
      assert.equal(res.statusCode, expectedStatus);
    }

    const noAgency = createResponse();
    await createAgenciaController(createMockDatabase())
      .altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, noAgency);
    assert.equal(noAgency.statusCode, 403);

    const missingHotel = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida], []]
    }), { flightApiClient: flightApiClientValido })
      .altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, missingHotel);
    assert.equal(missingHotel.statusCode, 404);

    const flightError = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida], [{ destino: 'Bariloche' }]]
    }), {
      flightApiClient: {
        getFlight: async () => { throw new Error('falló API'); }
      }
    }).altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, flightError);
    assert.equal(flightError.statusCode, 500);
  });

  test('valida rutas inversas y fechas de los vuelos', async () => {
    const hotel = { id: 1, destino: 'Bariloche' };
    const invalidFlightResponses = [
      {
        status: 400,
        flights: {
          10: { origen: 'Buenos Aires', destino: 'Bariloche', fecha: '2027-01-15', disponibilidad: 10 },
          11: { origen: 'Bariloche', destino: 'Mendoza', fecha: '2027-01-22', disponibilidad: 10 }
        }
      },
      {
        status: 400,
        flights: {
          10: { origen: 'Buenos Aires', destino: 'Bariloche', fecha: '2027-01-16', disponibilidad: 10 },
          11: { origen: 'Bariloche', destino: 'Buenos Aires', fecha: '2027-01-22', disponibilidad: 10 }
        }
      },
      {
        status: 409,
        flights: {
          10: { origen: 'Buenos Aires', destino: 'Bariloche', fecha: '2027-01-15', disponibilidad: 0 },
          11: { origen: 'Bariloche', destino: 'Buenos Aires', fecha: '2027-01-22', disponibilidad: 10 }
        }
      }
    ];

    for (const { status, flights } of invalidFlightResponses) {
      const res = createResponse();
      await createAgenciaController(createMockDatabase({
        selects: [[agenciaValida], [hotel]]
      }), {
        flightApiClient: {
          getFlight: async (id) => ({ id, ...flights[id] })
        }
      }).altaPaquete({ body: bodyPaqueteValido, user: { id: 123 } }, res);
      assert.equal(res.statusCode, status);
    }
  });

  test('modifica paquetes, valida la propiedad y devuelve errores de persistencia', async () => {
    const request = (paqueteId, body = bodyPaqueteValido) => ({
      user: { id: 123 },
      params: { paquete_id: paqueteId },
      body
    });

    const noAgency = createResponse();
    await createAgenciaController(createMockDatabase())
      .modificarPaquete(request('2'), noAgency);
    assert.equal(noAgency.statusCode, 403);

    const invalidId = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]]
    }), { flightApiClient: flightApiClientValido })
      .modificarPaquete(request('0'), invalidId);
    assert.equal(invalidId.statusCode, 400);

    const validationError = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]]
    }), { flightApiClient: flightApiClientValido })
      .modificarPaquete(request('2', { ...bodyPaqueteValido, precio: '-1' }), validationError);
    assert.equal(validationError.statusCode, 400);

    const notOwned = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida], [{ destino: 'Bariloche' }]]
    }), {
      flightApiClient: flightApiClientValido
    }).modificarPaquete(request('2'), notOwned);
    assert.equal(notOwned.statusCode, 404);

    const updated = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida], [{ destino: 'Bariloche' }]],
      updates: [[{ paquete_id: 2, nombre: 'Bariloche' }]]
    }), {
      flightApiClient: flightApiClientValido
    }).modificarPaquete(request('2'), updated);
    assert.equal(updated.statusCode, 200);

    const dbError = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [new Error('base caída')]
    }), {
      flightApiClient: flightApiClientValido
    }).modificarPaquete(request('2'), dbError);
    assert.equal(dbError.statusCode, 500);
  });

  test('elimina paquetes asociados y maneja ausencia y errores', async () => {
    const request = { user: { id: 123 }, params: { paquete_id: '2' } };

    const noAgency = createResponse();
    await createAgenciaController(createMockDatabase()).bajaPaquete(request, noAgency);
    assert.equal(noAgency.statusCode, 403);

    const missing = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]]
    })).bajaPaquete(request, missing);
    assert.equal(missing.statusCode, 404);

    const deleted = createResponse();
    await createAgenciaController(createMockDatabase({
      selects: [[agenciaValida]],
      deletes: [[{ paquete_id: 2 }]]
    })).bajaPaquete(request, deleted);
    assert.equal(deleted.statusCode, 200);

    const failure = createResponse();
    await createAgenciaController(createMockDatabase({
      selectErrors: [new Error('base caída')]
    })).bajaPaquete(request, failure);
    assert.equal(failure.statusCode, 500);
  });
});
