import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createHttpMetrics } from '../../observability/httpMetrics.js';
import { renderTopFiveReportMetrics } from '../../observability/reportMetrics.js';

test('registra requests y expone conteos y latencia p95 para Prometheus', () => {
  const metrics = createHttpMetrics();
  const response = new EventEmitter();
  response.statusCode = 200;
  let continued = false;
  const request = {
    method: 'GET',
    path: '/api/hoteles',
    baseUrl: '/api/hoteles',
    route: { path: '/' }
  };

  metrics.middleware(request, response, () => {
    continued = true;
  });
  response.emit('finish');

  const exposition = metrics.render();
  assert.equal(continued, true);
  assert.match(exposition, /# HELP http_requests_total Cantidad total de solicitudes HTTP completadas\./);
  assert.match(exposition, /http_requests_total\{method="GET",route="\/api\/hoteles\/",status="200"\} 1/);
  assert.match(exposition, /# TYPE ctv_http_request_duration_p95_seconds gauge/);
  assert.match(exposition, /ctv_http_request_duration_p95_seconds [\d.]+/);
  assert.doesNotMatch(exposition, /http_request_duration_seconds_(?:bucket|count|sum)/);
});

test('no contabiliza el endpoint de métricas y limita rutas sin patrón a unmatched', () => {
  const metrics = createHttpMetrics();
  let continued = false;
  metrics.middleware(
    { method: 'GET', path: '/metrics' },
    new EventEmitter(),
    () => {
      continued = true;
    }
  );
  assert.equal(continued, true);
  assert.doesNotMatch(metrics.render(), /http_requests_total\{/);

  const response = new EventEmitter();
  response.statusCode = 404;
  metrics.middleware(
    { method: 'GET', path: '/usuarios/valor-irrepetible' },
    response,
    () => {}
  );
  response.emit('finish');

  assert.match(metrics.render(), /route="unmatched",status="404"/);
  assert.doesNotMatch(metrics.render(), /valor-irrepetible/);
});

test('expone los reportes top cinco como métricas Prometheus', async () => {
  const database = {
    select(selection) {
      const query = {
        from() { return query; },
        innerJoin() { return query; },
        where() { return query; },
        groupBy() { return query; },
        orderBy() { return query; },
        limit(value) {
          if (selection.puntajePromedio !== undefined) {
            assert.equal(value, 5);
          }
          return query;
        },
        then(resolve) {
          const rows = selection.total !== undefined
            ? [{ total: 12 }]
            : selection.usuario !== undefined
            ? [
                { user_id: 7, usuario: 'Ana "Sur"', totalCompras: 5 },
                { user_id: 8, usuario: 'Lucia Fernandez', totalCompras: 4 },
                { user_id: 9, usuario: 'Martin Rojas', totalCompras: 3 },
                { user_id: 10, usuario: 'Sofia Alvarez', totalCompras: 2 },
                { user_id: 11, usuario: 'Valentina Torres', totalCompras: 1 }
              ]
            : selection.totalCompras !== undefined
              ? [
                  { paquete: 'Bariloche de ensueño', destino: 'Bariloche', totalCompras: 5 },
                  { paquete: 'Patagonia Premium', destino: 'Bariloche', totalCompras: 4 },
                  { paquete: 'Mendoza y sus vinos', destino: 'Mendoza', totalCompras: 3 },
                  { paquete: 'Mendoza Deluxe', destino: 'Mendoza', totalCompras: 2 },
                  { paquete: 'Aventura Ushuaia', destino: 'Ushuaia', totalCompras: 1 }
                ]
              : selection.totalFavoritos !== undefined
                ? [
                    { paquete: 'Bariloche de ensueño', destino: 'Bariloche', totalFavoritos: 5 },
                    { paquete: 'Patagonia Premium', destino: 'Bariloche', totalFavoritos: 4 },
                    { paquete: 'Mendoza y sus vinos', destino: 'Mendoza', totalFavoritos: 3 },
                    { paquete: 'Mendoza Deluxe', destino: 'Mendoza', totalFavoritos: 2 },
                    { paquete: 'Aventura Ushuaia', destino: 'Ushuaia', totalFavoritos: 1 }
                  ]
                : selection.totalVentas !== undefined
                  ? [
                    { destino: 'Bariloche', totalVentas: 6 },
                    { destino: 'Mendoza', totalVentas: 4 },
                    { destino: 'Córdoba', totalVentas: 3 },
                    { destino: 'Ushuaia', totalVentas: 2 },
                    { destino: 'Salta', totalVentas: 1 }
                    ]
                  : [
                    { destino: 'Bariloche', puntajePromedio: '9.5', totalResenas: 2 },
                    { destino: 'Mendoza', puntajePromedio: '9.0', totalResenas: 2 },
                    { destino: 'Patagonia', puntajePromedio: '8.5', totalResenas: 2 },
                    { destino: 'Córdoba', puntajePromedio: '8.0', totalResenas: 2 },
                    { destino: 'Ushuaia', puntajePromedio: '7.5', totalResenas: 2 }
                  ];
          return resolve(rows);
        }
      };
      return query;
    }
  };

  const exposition = await renderTopFiveReportMetrics(database);

  assert.match(exposition, /ctv_users_total 12/);
  assert.match(exposition, /ctv_active_purchases_total 12/);
  assert.match(exposition, /ctv_packages_total 12/);
  assert.match(exposition, /ctv_favorites_total 12/);
  assert.match(exposition, /ctv_top_user_purchases\{usuario="Ana \\"Sur\\""\} 5/);
  assert.match(exposition, /ctv_top_package_purchases\{paquete="Bariloche de ensueño"\} 5/);
  assert.match(exposition, /ctv_top_package_favorites\{paquete="Bariloche de ensueño"\} 5/);
  assert.match(exposition, /ctv_top_package_purchases\{paquete="Aventura Ushuaia"\} 1/);
  assert.match(exposition, /ctv_top_package_favorites\{paquete="Aventura Ushuaia"\} 1/);
  assert.match(exposition, /ctv_top_destination_review_average\{destino="Bariloche",resenas="2"\} 9\.5/);
  assert.match(exposition, /ctv_top_destination_review_count\{destino="Bariloche"\} 2/);
  assert.match(exposition, /ctv_top_destination_sales\{destino="Bariloche"\} 6/);
  assert.match(exposition, /ctv_top_destination_sales\{destino="Ushuaia"\} 3/);
  assert.doesNotMatch(exposition, /email|comentario/i);
});
