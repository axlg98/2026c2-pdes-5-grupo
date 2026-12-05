import assert from 'node:assert/strict';
import test, { describe, beforeEach, after } from 'node:test';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { createAuthController } from '../../controllers/authController.js';
import { agencia, usuarios } from '../../db/schema.js';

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

const createDatabase = ({
  selectResult = [],
  insertResult = [],
  updateResult = [],
  selectError = null,
  insertError = null,
  updateError = null
} = {}) => ({
  select() {
    return {
      from(table) {
        assert.ok(table === usuarios || table === agencia);
        return {
          where: async () => {
            if (selectError) throw selectError;
            return selectResult;
          }
        };
      }
    };
  },
  insert() {
    return {
      values: (values) => {
        assert.ok(values);
        return {
          returning: async () => {
            if (insertError) throw insertError;
            return insertResult;
          }
        };
      }
    };
  },
  update() {
    return {
      set(values) {
        return {
          where: () => ({
            returning: async () => {
              if (updateError) throw updateError;
              return updateResult.length
                ? updateResult
                : [{ id: 8, ...values, activo: values.activo ?? true }];
            }
          })
        };
      }
    };
  }
});

describe('register', () => {
  let res;

  beforeEach(() => {
    res = createResponse();
  });

  test('400 si faltan campos requeridos', async () => {
    const controller = createAuthController(createDatabase());

    await controller.register({ body: { nombre: 'Ana' } }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'Faltan campos requeridos.');
  });

  test('400 si la contraseña tiene menos de 6 caracteres', async () => {
    const controller = createAuthController(createDatabase());

    await controller.register({
      body: { nombre: 'Ana', email: 'ana@test.com', password: '123' }
    }, res);

    assert.equal(res.statusCode, 400);
  });

  test('201 y devuelve el usuario registrado', async () => {
    const nuevo = {
      id: 8,
      nombre: 'Ana',
      email: 'ana@test.com',
      rol: 'comprador'
    };
    const controller = createAuthController(createDatabase({ insertResult: [nuevo] }));

    await controller.register({
      body: { nombre: 'Ana', email: 'ana@test.com', password: 'clave123' }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body.usuario, nuevo);
  });

  test('409 si el email ya existe', async () => {
    const error = Object.assign(new Error('email duplicado'), { code: '23505' });
    const controller = createAuthController(createDatabase({ insertError: error }));

    await controller.register({
      body: { nombre: 'Ana', email: 'ana@test.com', password: 'clave123' }
    }, res);

    assert.equal(res.statusCode, 409);
  });

  test('500 si falla la base de datos', async () => {
    const controller = createAuthController(createDatabase({
      insertError: new Error('base caída')
    }));

    await controller.register({
      body: { nombre: 'Ana', email: 'ana@test.com', password: 'clave123' }
    }, res);

    assert.equal(res.statusCode, 500);
  });
});

describe('login', () => {
  let res;
  let secretAnterior;

  beforeEach(() => {
    res = createResponse();
    secretAnterior = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'secreto-de-test';
  });

  after(() => {
    if (secretAnterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secretAnterior;
  });

  test('400 si faltan email o password', async () => {
    const controller = createAuthController(createDatabase());

    await controller.login({ body: { email: 'ana@test.com' } }, res);

    assert.equal(res.statusCode, 400);
  });

  test('500 si JWT_SECRET no está configurado', async () => {
    delete process.env.JWT_SECRET;
    const controller = createAuthController(createDatabase());

    await controller.login({
      body: { email: 'ana@test.com', password: 'clave123' }
    }, res);

    assert.equal(res.statusCode, 500);
  });

  test('401 si las credenciales son inválidas', async () => {
    const controller = createAuthController(createDatabase({ selectResult: [] }));

    await controller.login({
      body: { email: 'ana@test.com', password: 'incorrecta' }
    }, res);

    assert.equal(res.statusCode, 401);
  });

  test('200 y devuelve token y usuario válido', async () => {
    const usuario = {
      id: 8,
      nombre: 'Ana',
      email: 'ana@test.com',
      rol: 'comprador',
      activo: true,
      password: await bcrypt.hash('clave123', 4)
    };
    const controller = createAuthController(createDatabase({ selectResult: [usuario] }));

    await controller.login({
      body: { email: 'ana@test.com', password: 'clave123' }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.usuario.id, usuario.id);
    assert.equal(res.body.usuario.email, usuario.email);
    assert.equal(res.body.usuario.rol, usuario.rol);
    assert.ok(res.body.token);

    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET);
    assert.equal(payload.id, usuario.id);
  });

  test('500 si falla la base de datos', async () => {
    const controller = createAuthController(createDatabase({
      selectError: new Error('base caída')
    }));

    await controller.login({
      body: { email: 'ana@test.com', password: 'clave123' }
    }, res);

    assert.equal(res.statusCode, 500);
  });
});

describe('gestión de usuarios', () => {
  test('lista usuarios y devuelve 500 ante errores de consulta', async () => {
    const database = {
      select() {
        return {
          from() {
            return {
              orderBy: async () => { throw new Error('base caída'); }
            };
          }
        };
      }
    };
    const controller = createAuthController(database);
    const res = createResponse();

    await controller.listarUsuarios({}, res);
    assert.equal(res.statusCode, 500);
  });

  test('crea un usuario validando campos y rol', async () => {
    const res = createResponse();
    const controller = createAuthController(createDatabase({
      insertResult: [{ id: 9, nombre: 'Agencia', email: 'a@test.com', rol: 'agencia' }]
    }));

    await controller.createUser({
      body: { nombre: 'Agencia', email: 'a@test.com', password: '123', rol: 'agencia' }
    }, res);
    assert.equal(res.statusCode, 400);

    await controller.createUser({
      body: { nombre: 'Agencia', email: 'a@test.com', password: 'clave123', rol: 'otro' }
    }, res);
    assert.equal(res.statusCode, 400);

    await controller.createUser({
      body: { nombre: 'Agencia', email: 'a@test.com', password: 'clave123', rol: 'agencia' }
    }, res);
    assert.equal(res.statusCode, 201);
  });

  test('crea un usuario y maneja email duplicado', async () => {
    const duplicate = Object.assign(new Error('duplicado'), { code: '23505' });
    const controller = createAuthController(createDatabase({ insertError: duplicate }));
    const res = createResponse();

    await controller.createUser({
      body: { nombre: 'Agencia', email: 'a@test.com', password: 'clave123', rol: 'agencia' }
    }, res);

    assert.equal(res.statusCode, 409);
  });

  test('obtiene, modifica y consulta el perfil', async () => {
    const usuario = {
      id: 5,
      nombre: 'Comprador',
      email: 'comprador@test.com',
      rol: 'comprador',
      activo: true
    };
    const controller = createAuthController(createDatabase({
      selectResult: [usuario],
      updateResult: [{ ...usuario, nombre: 'Editado' }]
    }));

    const obtener = createResponse();
    await controller.obtenerUsuario({ params: { usuario_id: '5' } }, obtener);
    assert.equal(obtener.statusCode, 200);

    const perfil = createResponse();
    await controller.obtenerMiPerfil({ user: { id: 5 } }, perfil);
    assert.equal(perfil.statusCode, 200);

    const modificar = createResponse();
    await controller.modificarMiPerfil({
      user: { id: 5 },
      body: { nombre: ' Editado ', email: 'comprador@test.com', password: 'clave123' }
    }, modificar);
    assert.equal(modificar.statusCode, 200);
  });

  test('valida identificadores y datos al modificar usuarios', async () => {
    const controller = createAuthController(createDatabase());
    const res = createResponse();

    await controller.modificarUsuario({
      params: { usuario_id: 'abc' },
      user: { id: 1, rol: 'admin' },
      body: {}
    }, res);
    assert.equal(res.statusCode, 400);

    await controller.modificarUsuario({
      params: { usuario_id: '5' },
      user: { id: 1, rol: 'admin' },
      body: { nombre: '', email: '' }
    }, res);
    assert.equal(res.statusCode, 400);

    await controller.modificarUsuario({
      params: { usuario_id: '5' },
      user: { id: 1, rol: 'admin' },
      body: { nombre: 'Comprador', email: 'c@test.com', rol: 'rol-invalido' }
    }, res);
    assert.equal(res.statusCode, 400);
  });

  test('modifica un usuario y rechaza su propio rol', async () => {
    const usuario = { id: 1, rol: 'comprador' };
    const controller = createAuthController(createDatabase({
      selectResult: [usuario],
      updateResult: [{ id: 1, nombre: 'Admin', rol: 'comprador', activo: true }]
    }));
    const res = createResponse();

    await controller.modificarUsuario({
      params: { usuario_id: '1' },
      user: { id: 1, rol: 'admin' },
      body: { nombre: 'Admin', email: 'admin@test.com', rol: 'comprador' }
    }, res);
    assert.equal(res.statusCode, 409);

    await controller.modificarUsuario({
      params: { usuario_id: '5' },
      user: { id: 1, rol: 'admin' },
      body: { nombre: 'Comprador', email: 'c@test.com', password: '123' }
    }, res);
    assert.equal(res.statusCode, 400);
  });

  test('desactiva un usuario y aplica restricciones', async () => {
    let userLookups = 0;
    const database = {
      select() {
        return {
          from(table) {
            return {
              where: async () => {
                userLookups++;
                if (table === usuarios) return [{ id: 5, rol: 'comprador' }];
                return [];
              }
            };
          }
        };
      },
      update() {
        return {
          set(values) {
            return {
              where() {
                return {
                  returning: async () => [{
                    id: 5,
                    nombre: 'Comprador',
                    email: 'c@test.com',
                    activo: values.activo
                  }]
                };
              }
            };
          }
        };
      }
    };
    const controller = createAuthController(database);

    const propio = createResponse();
    await controller.eliminarUsuario({ params: { usuario_id: '1' }, user: { id: 1 } }, propio);
    assert.equal(propio.statusCode, 409);

    const desactivado = createResponse();
    await controller.eliminarUsuario({ params: { usuario_id: '5' }, user: { id: 1 } }, desactivado);
    assert.equal(desactivado.statusCode, 200);
    assert.equal(userLookups >= 2, true);
  });
});