import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import test, { after, before } from 'node:test';
import { createApp } from '../../app.js';

process.env.JWT_SECRET ||= 'secreto-de-test';

const crearToken = (id, rol) => jwt.sign({ id, rol }, process.env.JWT_SECRET);
const tokenAdmin = crearToken(9, 'admin');
const tokenComprador = crearToken(5, 'comprador');

const createDatabase = () => ({
  select() {
    const query = {
      from() { return query; },
      innerJoin() { return query; },
      where() { return query; },
      groupBy() { return query; },
      orderBy() { return query; },
      limit() { return query; },
      then(resolve) { return resolve([]); }
    };
    return query;
  }
});

const app = createApp({
  database: createDatabase(),
  healthCheck: async () => {}
});
let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

const get = (path, token) => fetch(`${baseUrl}${path}`, {
  headers: { Authorization: 'Bearer ' + token }
});

test('GET /api/admin/reportes es solo para admin y entrega los tops', async () => {
  const noAutorizado = await get('/api/admin/reportes', tokenComprador);
  assert.equal(noAutorizado.status, 403);

  const response = await get('/api/admin/reportes', tokenAdmin);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.resumen, {
    usuarios: 0,
    comprasActivas: 0,
    paquetes: 0,
    favoritos: 0
  });
  assert.deepEqual(body.usuariosMasCompras, []);
  assert.deepEqual(body.destinosMejorRankeados, []);
  assert.deepEqual(body.agenciasMasVentas, []);
  assert.deepEqual(body.destinosMasVendidos, []);
});

test('GET /metrics incluye métricas de los reportes top cinco', async () => {
  const response = await get('/metrics');
  const exposition = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/plain/);
  assert.match(exposition, /# TYPE ctv_top_user_purchases gauge/);
  assert.match(exposition, /# TYPE ctv_top_package_purchases gauge/);
  assert.match(exposition, /# TYPE ctv_top_package_favorites gauge/);
  assert.match(exposition, /# TYPE ctv_top_destination_review_average gauge/);
  assert.match(exposition, /# TYPE ctv_top_destination_sales gauge/);
});

test('GET /api/favoritos/resenas es solo para admin', async () => {
  const noAutorizado = await get('/api/favoritos/resenas', tokenComprador);
  assert.equal(noAutorizado.status, 403);

  const response = await get('/api/favoritos/resenas', tokenAdmin);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { resenas: [] });
});

test('GET /api/favoritos permite a admin consultar sus favoritos personales', async () => {
  const response = await get('/api/favoritos', tokenAdmin);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { favoritos: [] });
});
