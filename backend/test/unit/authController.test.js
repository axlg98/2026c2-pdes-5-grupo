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
  updateError = null,
  onUpdate = () => {}
} = {}) => ({
  select() {
    return {
      from(table) {
        assert.ok(table === usuarios || table === agencia);
        return {
          where: async () => {
            if (selectError) throw selectError;
            return selectResult;
          },
          orderBy: async () => {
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
        onUpdate(values);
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

  test('rechaza una contraseña incorrecta para un hash bcrypt', async () => {
    const usuario = {
      id: 8,
      nombre: 'Ana',
      email: 'ana@test.com',
      rol: 'comprador',
      activo: true,
      password: await bcrypt.hash('clave-correcta', 4)
    };
    const controller = createAuthController(createDatabase({ selectResult: [usuario] }));

    await controller.login({
      body: { email: usuario.email, password: 'clave-incorrecta' }
    }, res);

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, 'Credenciales inválidas.');
  });

  test('migra una contraseña legada a bcrypt al iniciar sesión', async () => {
    const usuario = {
      id: 8,
      nombre: 'Ana',
      email: 'ana@test.com',
      rol: 'comprador',
      activo: true,
      password: 'clave-legada'
    };
    let passwordActualizada;
    const controller = createAuthController(createDatabase({
      selectResult: [usuario],
      onUpdate: (values) => {
        passwordActualizada = values.password;
      }
    }));

    await controller.login({
      body: { email: usuario.email, password: usuario.password }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.notEqual(passwordActualizada, usuario.password);
    assert.equal(await bcrypt.compare(usuario.password, passwordActualizada), true);
  });

  test('rechaza contraseña legada incorrecta sin migrarla', async () => {
    const usuario = {
      id: 8,
      nombre: 'Ana',
      email: 'ana@test.com',
      rol: 'comprador',
      activo: true,
      password: 'clave-legada'
    };
    let cantidadActualizaciones = 0;
    const controller = createAuthController(createDatabase({
      selectResult: [usuario],
      onUpdate: () => {
        cantidadActualizaciones += 1;
      }
    }));

    await controller.login({
      body: { email: usuario.email, password: 'incorrecta' }
    }, res);

    assert.equal(res.statusCode, 401);
    assert.equal(cantidadActualizaciones, 0);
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
  test('lista usuarios correctamente', async () => {
    const usuariosEncontrados = [{ id: 8, nombre: 'Ana', email: 'ana@test.com' }];
    const controller = createAuthController(createDatabase({
      selectResult: usuariosEncontrados
    }));
    const res = createResponse();

    await controller.listarUsuarios({}, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.usuarios, usuariosEncontrados);
  });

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

  test('hashea la contraseña al modificar un usuario', async () => {
    const usuario = { id: 2, rol: 'comprador' };
    let passwordActualizada;
    const controller = createAuthController(createDatabase({
      selectResult: [usuario],
      onUpdate: (values) => {
        passwordActualizada = values.password;
      }
    }));
    const res = createResponse();

    await controller.modificarUsuario({
      params: { usuario_id: '2' },
      user: { id: 1, rol: 'admin' },
      body: {
        nombre: 'Comprador',
        email: 'comprador@test.com',
        password: 'nueva-clave'
      }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.notEqual(passwordActualizada, 'nueva-clave');
    assert.equal(await bcrypt.compare('nueva-clave', passwordActualizada), true);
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

  test('consulta usuario por id y devuelve los errores correspondientes', async () => {
    const res = createResponse();
    const controller = createAuthController(createDatabase({
      selectResult: [{ id: 5, nombre: 'Comprador' }]
    }));

    await controller.obtenerUsuario({ params: { usuario_id: '0' } }, res);
    assert.equal(res.statusCode, 400);

    const encontrado = createResponse();
    await controller.obtenerUsuario({ params: { usuario_id: '5' } }, encontrado);
    assert.equal(encontrado.statusCode, 200);
    assert.equal(encontrado.body.usuario.id, 5);

    const inexistente = createResponse();
    await createAuthController(createDatabase()).obtenerUsuario(
      { params: { usuario_id: '5' } },
      inexistente
    );
    assert.equal(inexistente.statusCode, 404);

    const error = createResponse();
    await createAuthController(createDatabase({
      selectError: new Error('base caída')
    })).obtenerUsuario({ params: { usuario_id: '5' } }, error);
    assert.equal(error.statusCode, 500);
  });

  test('asegura el administrador según la configuración y su existencia', async () => {
    const envAnterior = {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
      nombre: process.env.ADMIN_NAME
    };

    try {
      delete process.env.ADMIN_EMAIL;
      delete process.env.ADMIN_PASSWORD;
      assert.equal(await createAuthController(createDatabase()).ensureAdmin(), null);

      process.env.ADMIN_EMAIL = 'admin@test.com';
      process.env.ADMIN_PASSWORD = 'admin-password';
      process.env.ADMIN_NAME = 'Admin de prueba';

      const creado = { id: 1, email: 'admin@test.com', rol: 'admin' };
      const crearAdmin = createAuthController(createDatabase({
        selectResult: [],
        insertResult: [creado]
      }));
      assert.deepEqual(await crearAdmin.ensureAdmin(), creado);

      const actualizado = { id: 2, email: 'admin@test.com', rol: 'admin' };
      const actualizarAdmin = createAuthController(createDatabase({
        selectResult: [{ id: 2 }],
        updateResult: [actualizado]
      }));
      assert.deepEqual(await actualizarAdmin.ensureAdmin(), actualizado);
    } finally {
      if (envAnterior.email === undefined) delete process.env.ADMIN_EMAIL;
      else process.env.ADMIN_EMAIL = envAnterior.email;
      if (envAnterior.password === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = envAnterior.password;
      if (envAnterior.nombre === undefined) delete process.env.ADMIN_NAME;
      else process.env.ADMIN_NAME = envAnterior.nombre;
    }
  });

  test('maneja errores de creación de usuarios no duplicados y campos faltantes', async () => {
    const res = createResponse();
    const controller = createAuthController(createDatabase({
      insertError: new Error('base caída')
    }));

    await controller.createUser({ body: { nombre: 'Ana' } }, res);
    assert.equal(res.statusCode, 400);

    const error = createResponse();
    await controller.createUser({
      body: { nombre: 'Ana', email: 'ana@test.com', password: 'clave123', rol: 'comprador' }
    }, error);
    assert.equal(error.statusCode, 500);
  });

  test('maneja restricciones y errores al modificar usuarios', async () => {
    const actor = { id: 1, rol: 'admin' };
    const body = { nombre: 'Editado', email: 'editado@test.com' };

    const noEncontrado = createResponse();
    await createAuthController(createDatabase()).modificarUsuario({
      params: { usuario_id: '2' },
      user: actor,
      body
    }, noEncontrado);
    assert.equal(noEncontrado.statusCode, 404);

    const propio = createResponse();
    await createAuthController(createDatabase({ selectResult: [{ id: 1, rol: 'admin' }] }))
      .modificarUsuario({
        params: { usuario_id: '1' },
        user: actor,
        body: { ...body, activo: false }
      }, propio);
    assert.equal(propio.statusCode, 409);

    const otroAdmin = createResponse();
    await createAuthController(createDatabase({ selectResult: [{ id: 2, rol: 'admin' }] }))
      .modificarUsuario({
        params: { usuario_id: '2' },
        user: actor,
        body
      }, otroAdmin);
    assert.equal(otroAdmin.statusCode, 409);

    const duplicado = createResponse();
    const duplicateError = Object.assign(new Error('duplicado'), { code: '23505' });
    await createAuthController(createDatabase({
      selectResult: [{ id: 2, rol: 'comprador' }],
      updateError: duplicateError
    })).modificarUsuario({
      params: { usuario_id: '2' },
      user: actor,
      body
    }, duplicado);
    assert.equal(duplicado.statusCode, 409);

    const error = createResponse();
    await createAuthController(createDatabase({
      selectResult: [{ id: 2, rol: 'comprador' }],
      updateError: new Error('base caída')
    })).modificarUsuario({
      params: { usuario_id: '2' },
      user: actor,
      body
    }, error);
    assert.equal(error.statusCode, 500);
  });

  test('maneja ausencia y errores al consultar el perfil', async () => {
    const request = { user: { id: 5 } };
    const inexistente = createResponse();
    await createAuthController(createDatabase()).obtenerMiPerfil(request, inexistente);
    assert.equal(inexistente.statusCode, 404);

    const error = createResponse();
    await createAuthController(createDatabase({
      selectError: new Error('base caída')
    })).obtenerMiPerfil(request, error);
    assert.equal(error.statusCode, 500);
  });

  test('valida y maneja conflictos al modificar el perfil', async () => {
    const request = { user: { id: 5 } };
    const datosValidos = { nombre: 'Comprador', email: 'comprador@test.com' };
    const invalido = createResponse();
    await createAuthController(createDatabase()).modificarMiPerfil({
      ...request,
      body: { ...datosValidos, password: '123' }
    }, invalido);
    assert.equal(invalido.statusCode, 400);

    const duplicado = createResponse();
    await createAuthController(createDatabase({
      updateError: Object.assign(new Error('duplicado'), { code: '23505' })
    })).modificarMiPerfil({ ...request, body: datosValidos }, duplicado);
    assert.equal(duplicado.statusCode, 409);

    const error = createResponse();
    await createAuthController(createDatabase({
      updateError: new Error('base caída')
    })).modificarMiPerfil({ ...request, body: datosValidos }, error);
    assert.equal(error.statusCode, 500);
  });

  test('devuelve 400 ante un id inválido al desactivar un usuario', async () => {
    const res = createResponse();
    await createAuthController(createDatabase()).eliminarUsuario({
      params: { usuario_id: 'no-es-un-id' },
      user: { id: 1 }
    }, res);
    assert.equal(res.statusCode, 400);
  });
});