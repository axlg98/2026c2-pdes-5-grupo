import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createHttpMetrics } from '../../observability/httpMetrics.js';

test('registra requests por ruta y expone counters e histogramas Prometheus', () => {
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
  assert.match(exposition, /http_requests_total\{method="GET",route="\/api\/hoteles\/",status="200"\} 1/);
  assert.match(exposition, /http_request_duration_seconds_bucket\{.*le="\+Inf"\} 1/);
  assert.match(exposition, /http_request_duration_seconds_count\{.*\} 1/);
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
