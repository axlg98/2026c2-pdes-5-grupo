import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightApiClient, FlightApiError } from '../../services/flightApiClient.js';

const secretAnterior = process.env.JWT_SECRET;
process.env.JWT_SECRET ||= 'secreto-de-test';

test.after(() => {
  if (secretAnterior === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = secretAnterior;
});

const response = ({ ok = true, status = 200, json = async () => ({}) } = {}) => ({
  ok,
  status,
  json
});

test('envía JWT y obtiene un vuelo desde la API', async () => {
  let authorization;
  const client = createFlightApiClient({
    baseUrl: 'http://flights-api:3001/',
    fetchImpl: async (url, options) => {
      assert.equal(url, 'http://flights-api:3001/api/vuelos/10');
      assert.equal(options.method, 'GET');
      authorization = options.headers.Authorization;
      return response({ json: async () => ({ vuelo: { id: 10, disponibilidad: 100 } }) });
    }
  });

  const flight = await client.getFlight(10);

  assert.equal(flight.id, 10);
  assert.match(authorization, /^Bearer /);
});

test('vende y reembolsa vuelos con los datos esperados', async () => {
  const calls = [];
  const client = createFlightApiClient({
    baseUrl: 'http://flights-api:3001',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return response({
        json: async () => url.endsWith('/venta')
          ? { venta: { id: 34 } }
          : { mensaje: 'Reembolso registrado.' }
      });
    }
  });

  assert.deepEqual(await client.sellFlight(10, 'Ana'), { id: 34 });
  assert.deepEqual(await client.refundFlight(10, 34), { mensaje: 'Reembolso registrado.' });
  assert.equal(calls[0].url, 'http://flights-api:3001/api/vuelos/10/venta');
  assert.deepEqual(JSON.parse(calls[0].options.body), { nombrePasajero: 'Ana' });
  assert.equal(calls[1].url, 'http://flights-api:3001/api/vuelos/10/reembolso');
  assert.deepEqual(JSON.parse(calls[1].options.body), { ventaId: 34 });
});

test('convierte respuestas HTTP fallidas y mensajes de error', async () => {
  const client = createFlightApiClient({
    fetchImpl: async () => response({
      ok: false,
      status: 409,
      json: async () => ({ error: 'Sin disponibilidad.' })
    })
  });

  await assert.rejects(client.getFlight(10), (error) => {
    assert.ok(error instanceof FlightApiError);
    assert.equal(error.status, 409);
    assert.equal(error.message, 'Sin disponibilidad.');
    return true;
  });
});

test('usa el error genérico cuando la respuesta no trae JSON válido', async () => {
  const client = createFlightApiClient({
    fetchImpl: async () => response({
      ok: false,
      status: 503,
      json: async () => { throw new Error('respuesta vacía'); }
    })
  });

  await assert.rejects(client.getFlight(10), (error) => {
    assert.equal(error.status, 503);
    assert.equal(error.message, 'La API de vuelos no esta disponible.');
    return true;
  });
});

test('rechaza payloads exitosos sin vuelo ni confirmación de venta', async () => {
  const client = createFlightApiClient({
    fetchImpl: async () => response()
  });

  await assert.rejects(client.getFlight(10), /datos invalidos/);
  await assert.rejects(client.sellFlight(10, 'Ana'), /no confirmo la venta/);
});

test('informa la falta de JWT_SECRET sin intentar la llamada HTTP', async () => {
  const anterior = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  let requested = false;
  const client = createFlightApiClient({
    fetchImpl: async () => {
      requested = true;
      return response();
    }
  });

  try {
    await assert.rejects(client.getFlight(10), (error) => {
      assert.equal(error.message, 'JWT_SECRET no esta configurado.');
      return true;
    });
    assert.equal(requested, false);
  } finally {
    if (anterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = anterior;
  }
});

test('traduce timeout y errores de conexión', async () => {
  const clientFor = (fetchImpl) => createFlightApiClient({ fetchImpl });
  const abortError = Object.assign(new Error('aborted'), { name: 'AbortError' });

  await assert.rejects(clientFor(async () => { throw abortError; }).getFlight(10), (error) => {
    assert.equal(error.message, 'La API de vuelos excedio el tiempo de espera.');
    return true;
  });

  await assert.rejects(clientFor(async () => { throw new Error('offline'); }).getFlight(10), (error) => {
    assert.equal(error.message, 'No se pudo conectar con la API de vuelos.');
    return true;
  });
});
