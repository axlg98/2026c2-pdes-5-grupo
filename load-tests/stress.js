import http from 'k6/http';
import { check } from 'k6';
import { runPostJourney } from './post-journey.js';

const maxVUs = Number(__ENV.MAX_VUS || '20');
if (!Number.isInteger(maxVUs) || maxVUs < 2) {
  throw new Error('MAX_VUS debe ser un entero igual o mayor que 2.');
}

export const options = {
  stages: [
    { duration: '30s', target: Math.ceil(maxVUs / 5) },
    { duration: '30s', target: Math.ceil(maxVUs / 2) },
    { duration: '1m', target: maxVUs },
    { duration: '1m', target: maxVUs },
    { duration: '1m', target: 0 }
  ],
  thresholds: {
    checks: ['rate>0.95'],
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<2000']
  }
};

export function setup() {
  if (__ENV.POST_STRESS_ISOLATED !== 'true') {
    throw new Error(
      'POST_STRESS_ISOLATED=true es obligatorio. Ejecutá esta prueba solo contra bases de datos descartables.'
    );
  }
  if (!__ENV.BACKEND_URL || !__ENV.FLIGHT_API_URL) {
    throw new Error(
      'Definí BACKEND_URL y FLIGHT_API_URL explícitamente para apuntar al entorno aislado.'
    );
  }

  const credentials = {
    email: __ENV.ADMIN_EMAIL || 'admin',
    password: __ENV.ADMIN_PASSWORD || '123456'
  };
  const response = httpPostLogin(credentials);
  const valid = response.status === 200 &&
    typeof response.body?.token === 'string' &&
    response.body.usuario?.rol === 'admin';

  check(response, {
    'Preparación stress POST: login admin válido': () => valid
  });
  if (!valid) {
    throw new Error('No se pudo iniciar sesión como administrador para preparar el stress test.');
  }

  return {
    adminToken: response.body.token,
    runId: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
  };
}

const httpPostLogin = ({ email, password }) => {
  const response = http.post(
    `${(__ENV.BACKEND_URL || 'http://localhost:3000').replace(/\/+$/, '')}/api/auth/login`,
    JSON.stringify({ email, password }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'POST /api/auth/login (setup stress)' }
    }
  );

  let body = null;
  try {
    body = response.json();
  } catch {
    body = null;
  }

  return { status: response.status, body };
};

export default function (data) {
  runPostJourney(data.adminToken, data.runId);
}
