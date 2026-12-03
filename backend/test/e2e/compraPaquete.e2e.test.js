import { expect, test } from '@playwright/test';

test.use({
  baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
  launchOptions: { slowMo: 400 }
});

const pausarParaInspeccion = async (page) => {
  if (process.env.PWDEBUG === '1') {
    await page.pause();
  }
};

test('un comprador inicia sesión y compra un paquete paso a paso', async ({ page }) => {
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
  let compra;

  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'token-de-prueba',
        usuario: {
          usuario_id: 7,
          email: 'comprador@ctv.com',
          rol: 'comprador'
        }
      })
    })
  );

  await page.route('**/api/paquetes', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ paquetes: [paquete] })
    })
  );

  await page.route('**/api/compras/mias', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ compras: compra ? [compra] : [] })
    })
  );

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

  await page.goto('/login');
  await pausarParaInspeccion(page);

  await page.getByLabel('Usuario o email').fill('comprador@ctv.com');
  await page.getByLabel('Contraseña').fill('clave-de-prueba');
  await pausarParaInspeccion(page);
  await page.getByRole('button', { name: 'Ingresar' }).click();

  await expect(page).toHaveURL(/\/paquetes$/);
  const tarjetaPaquete = page.locator('.package-card').filter({
    has: page.getByRole('heading', { name: paquete.nombre })
  });
  await expect(tarjetaPaquete).toBeVisible();
  await pausarParaInspeccion(page);

  await tarjetaPaquete.getByRole('button', { name: 'Comprar' }).click();
  const dialogoCompra = page.getByRole('dialog');
  await expect(dialogoCompra.getByRole('heading', { name: 'Confirmar compra' })).toBeVisible();
  await pausarParaInspeccion(page);

  await dialogoCompra.getByLabel('Nombre del pasajero').fill('Lucía Pérez');
  await pausarParaInspeccion(page);

  const solicitudCompra = page.waitForRequest((request) =>
    request.url().endsWith('/api/compras') && request.method() === 'POST'
  );
  await dialogoCompra.getByRole('button', { name: 'Confirmar compra' }).click();
  const request = await solicitudCompra;

  expect(request.postDataJSON()).toEqual({
    paquete_id: paquete.paquete_id,
    nombre_pasajero: 'Lucía Pérez'
  });
  expect(request.headers().authorization).toBe('Bearer token-de-prueba');
  await expect(page.getByRole('status')).toContainText('¡Paquete comprado con éxito!');
  await pausarParaInspeccion(page);

  await page.getByRole('link', { name: 'Mis compras' }).click();
  await expect(page).toHaveURL(/\/compras$/);
  const tarjetaCompra = page.locator('.purchase-card');
  await expect(tarjetaCompra).toContainText('Lucía Pérez');
  await expect(tarjetaCompra).toContainText('Compra #9001');
  await expect(tarjetaCompra).toContainText('285.000');
  await pausarParaInspeccion(page);
});
