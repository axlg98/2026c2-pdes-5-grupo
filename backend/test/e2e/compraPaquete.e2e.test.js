import { expect, test } from '@playwright/test';

test.use({
  baseURL: 'http://localhost:5173',
  launchOptions: { slowMo: 400 }
});

const pausarParaInspeccion = async (page) => {
  if (process.env.PWDEBUG === '1') {
    await page.pause();
  }
};

test('un comprador se registra, reseña y compra un paquete favorito', async ({ page }) => {
  const usuario = {
    nombre: 'Comprador E2E',
    email: 'comprador.e2e@ctv.com',
    password: 'clave-de-prueba'
  };
  const paquete = {
    paquete_id: 12,
    nombre: 'Escapada E2E a Mendoza',
    descripcion: 'Paquete de prueba para Playwright.',
    origen: 'Buenos Aires',
    destino: 'Mendoza',
    precio: '285000',
    hotel_id: 34,
    hotel: 'Hotel E2E',
    vuelo_ida_id: 56,
    vuelo_vuelta_id: 57,
    fecha_ida: '2027-03-10',
    fecha_vuelta: '2027-03-15',
    agencia: 'Agencia E2E'
  };
  let favorito;
  let compra;

  await page.route('**/api/auth/register', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        mensaje: 'Usuario registrado exitosamente.',
        usuario: {
          usuario_id: 7,
          nombre: usuario.nombre,
          email: usuario.email,
          rol: 'comprador'
        }
      })
    });
  });

  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'token-de-prueba',
        usuario: {
          usuario_id: 7,
          nombre: usuario.nombre,
          email: usuario.email,
          rol: 'comprador'
        }
      })
    });
  });

  await page.route('**/api/paquetes**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ paquetes: [paquete] })
    });
  });

  await page.route('**/api/favoritos/paquetes', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ paquetes: [paquete] })
    });
  });

  await page.route('**/api/favoritos', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      favorito = {
        favorito_id: 501,
        paquete_id: body.paquete_id,
        puntaje: null,
        comentario: null,
        nombre: paquete.nombre,
        origen: paquete.origen,
        destino: paquete.destino,
        precio: paquete.precio
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ mensaje: 'Paquete guardado en favoritos.', favorito })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ favoritos: favorito ? [favorito] : [] })
    });
  });

  await page.route('**/api/favoritos/501', async (route) => {
    const cambios = route.request().postDataJSON();
    favorito = { ...favorito, ...cambios };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ mensaje: 'Favorito modificado con éxito.', favorito })
    });
  });

  await page.route('**/api/compras', async (route) => {
    const body = route.request().postDataJSON();
    compra = {
      compra_id: 9001,
      nombre_pasajero: body.nombre_pasajero,
      paquete_id: body.paquete_id,
      hotel_id: paquete.hotel_id,
      fecha_ida: paquete.fecha_ida,
      fecha_vuelta: paquete.fecha_vuelta,
      precio_pagado: paquete.precio,
      fecha_compra: '2026-12-03T19:00:00.000Z',
      vuelo_ida_id: paquete.vuelo_ida_id,
      vuelo_vuelta_id: paquete.vuelo_vuelta_id,
      estado: 'activa'
    };

    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        mensaje: 'Compra registrada correctamente.',
        compra
      })
    });
  });

  await page.goto('/registro');
  await page.getByLabel('Nombre completo').fill(usuario.nombre);
  await page.getByLabel('Email').fill(usuario.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(usuario.password);
  await page.getByLabel('Repetir contraseña').fill(usuario.password);

  const solicitudRegistro = page.waitForRequest((request) =>
    request.url().endsWith('/api/auth/register') && request.method() === 'POST'
  );
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  const requestRegistro = await solicitudRegistro;
  expect(requestRegistro.postDataJSON()).toEqual(usuario);
  await expect(page.getByRole('status')).toContainText('Cuenta creada correctamente');
  await pausarParaInspeccion(page);

  await page.getByRole('link', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Usuario o email').fill(usuario.email);
  await page.getByLabel('Contraseña').fill(usuario.password);

  const solicitudLogin = page.waitForRequest((request) =>
    request.url().endsWith('/api/auth/login') && request.method() === 'POST'
  );
  await page.getByRole('button', { name: 'Ingresar' }).click();
  const requestLogin = await solicitudLogin;
  expect(requestLogin.postDataJSON()).toEqual({
    email: usuario.email,
    password: usuario.password
  });
  await expect(page).toHaveURL(/\/paquetes$/);
  await pausarParaInspeccion(page);

  await page.getByLabel('Palabra clave').fill(paquete.nombre);
  const solicitudBusqueda = page.waitForRequest((request) =>
    request.url().includes('/api/paquetes') &&
    new URL(request.url()).searchParams.get('palabraClave') === paquete.nombre
  );
  await page.getByRole('button', { name: 'Buscar' }).click();
  await solicitudBusqueda;

  const tarjetaPaquete = page.locator('.package-card').filter({
    has: page.getByRole('heading', { name: paquete.nombre })
  });
  await expect(tarjetaPaquete).toBeVisible();
  await pausarParaInspeccion(page);

  const solicitudFavorito = page.waitForRequest((request) =>
    request.url().endsWith('/api/favoritos') && request.method() === 'POST'
  );
  await tarjetaPaquete.getByRole('button', { name: 'Guardar' }).click();
  const requestFavorito = await solicitudFavorito;
  expect(requestFavorito.postDataJSON()).toEqual({ paquete_id: paquete.paquete_id });
  await expect(page.getByRole('status')).toContainText('¡Paquete guardado!');
  await pausarParaInspeccion(page);

  await page.getByRole('link', { name: 'Favoritos' }).click();
  await expect(page).toHaveURL(/\/favoritos$/);
  const tarjetaFavorito = page.locator('.favorite-card').filter({
    has: page.getByRole('heading', { name: paquete.nombre })
  });
  await expect(tarjetaFavorito).toBeVisible();
  await tarjetaFavorito.getByRole('button', { name: 'Agregar reseña' }).click();

  await tarjetaFavorito.getByLabel('Puntaje (0 a 10)').fill('9');
  await tarjetaFavorito.getByLabel('Comentario (opcional)').fill(
    'Excelente experiencia; el hotel y los vuelos estuvieron muy bien.'
  );
  const solicitudResena = page.waitForRequest((request) =>
    request.url().endsWith('/api/favoritos/501') && request.method() === 'PUT'
  );
  await tarjetaFavorito.getByRole('button', { name: 'Guardar cambios' }).click();
  const requestResena = await solicitudResena;
  expect(requestResena.postDataJSON()).toEqual({
    puntaje: 9,
    comentario: 'Excelente experiencia; el hotel y los vuelos estuvieron muy bien.'
  });
  await expect(tarjetaFavorito.locator('.favorite-rating')).toContainText('9/10');
  await expect(tarjetaFavorito).toContainText(
    'Excelente experiencia; el hotel y los vuelos estuvieron muy bien.'
  );
  await pausarParaInspeccion(page);

  await tarjetaFavorito.getByRole('button', { name: 'Comprar paquete' }).click();
  const dialogoCompra = page.getByRole('dialog');
  await expect(dialogoCompra.getByRole('heading', { name: 'Confirmar compra' })).toBeVisible();
  await dialogoCompra.getByLabel('Nombre del pasajero').fill(usuario.nombre);

  const solicitudCompra = page.waitForRequest((request) =>
    request.url().endsWith('/api/compras') && request.method() === 'POST'
  );
  await dialogoCompra.getByRole('button', { name: 'Confirmar compra' }).click();
  const requestCompra = await solicitudCompra;
  expect(requestCompra.postDataJSON()).toEqual({
    paquete_id: paquete.paquete_id,
    nombre_pasajero: usuario.nombre
  });
  expect(requestCompra.headers().authorization).toMatch(/^Bearer /);
  await expect(page.getByRole('status')).toContainText('¡Paquete comprado con éxito!');
  expect(compra.compra_id).toBe(9001);
  await pausarParaInspeccion(page);
});
