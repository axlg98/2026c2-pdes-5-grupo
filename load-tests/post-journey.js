import http from 'k6/http';
import { check, fail, sleep } from 'k6';

const removeTrailingSlash = (value) => value.replace(/\/+$/, '');
const backendUrl = removeTrailingSlash(__ENV.BACKEND_URL || 'http://localhost:3000');
const flightApiUrl = removeTrailingSlash(__ENV.FLIGHT_API_URL || 'http://localhost:3001');
const apiUrl = `${backendUrl}/api`;
const flightApiBase = `${flightApiUrl}/api`;
const thinkTimeSeconds = Number(__ENV.POST_STRESS_THINK_TIME_SECONDS || '0.1');
if (!Number.isFinite(thinkTimeSeconds) || thinkTimeSeconds < 0) {
  throw new Error('POST_STRESS_THINK_TIME_SECONDS debe ser un número mayor o igual que 0.');
}

const parseJson = (response) => {
  try {
    return response.json();
  } catch {
    return null;
  }
};

const postJson = (name, url, token, body, expectedStatus = 201) => {
  const response = http.post(url, JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    tags: { name }
  });
  const parsed = parseJson(response);
  const valid = response.status === expectedStatus && parsed !== null;

  const checks = {};
  checks[`${name}: HTTP ${expectedStatus}`] = (result) => result.status === expectedStatus;
  checks[`${name}: JSON válido`] = () => parsed !== null;
  check(response, checks);

  return valid ? parsed : null;
};

const putFavoriteReview = (favoriteId, token, puntaje, comentario) => {
  const response = http.put(
    `${apiUrl}/favoritos/${favoriteId}`,
    JSON.stringify({ puntaje, comentario }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token
      },
      tags: { name: 'PUT /api/favoritos/:favorito_id (reseña)' }
    }
  );
  const body = parseJson(response);
  const saved = Number(body?.favorito?.puntaje) === puntaje &&
    body?.favorito?.comentario === comentario;
  const valid = response.status === 200 && body !== null && saved;
  check(response, {
    'PUT /api/favoritos/:favorito_id (reseña): HTTP 200': (result) => result.status === 200,
    'PUT /api/favoritos/:favorito_id (reseña): JSON válido': () => body !== null,
    'PUT /api/favoritos/:favorito_id (reseña): puntaje y comentario guardados': () => saved
  });
  return valid ? body : null;
};

const requireValue = (value, label) => {
  if (!value) fail(`Se detiene la iteración: falló ${label}; revisá los checks HTTP anteriores.`);
  return value;
};

const login = (email, password, expectedRole) => {
  const body = requireValue(
    postJson('POST /api/auth/login', `${apiUrl}/auth/login`, null, { email, password }, 200),
    `login ${expectedRole}`
  );
  const checks = {};
  checks[`login ${expectedRole}: token y rol esperados`] = (result) =>
    typeof result.token === 'string' && result.usuario?.rol === expectedRole;
  check(body, checks);
  return requireValue(body.token, `token de ${expectedRole}`);
};

const uniqueSuffix = () => `${__VU}-${__ITER}-${Date.now()}`;
const randomItem = (items) => items[Math.floor(Math.random() * items.length)];
const buyerNames = [
  'Comprador Demo',
  'Lucia Fernandez',
  'Martin Rojas',
  'Sofia Alvarez',
  'Valentina Torres'
];
const buyerNameForVu = (vu) => buyerNames[(vu - 1) % buyerNames.length];
const dateAfterDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);

const createFlight = (name, airlineId, codigo, fecha, origen, destino, token) => {
  const body = requireValue(postJson(
    'POST Flight API /api/vuelos',
    `${flightApiBase}/vuelos`,
    token,
    {
      aerolineaId: airlineId,
      codigo,
      fecha,
      hora: '10:00',
      origen,
      destino,
      capacidad: 100
    }
  ), `crear vuelo ${name}`);

  const checks = {};
  checks[`vuelo ${name}: id válido`] = (result) =>
    Number.isInteger(result.vuelo?.id) && result.vuelo.id > 0;
  check(body, checks);
  return requireValue(body.vuelo, `id de vuelo ${name}`);
};

const postRefund = (flight, saleId, token) => {
  const response = http.post(
    `${flightApiBase}/vuelos/${flight.id}/reembolso`,
    JSON.stringify({ ventaId: saleId }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token
      },
      tags: { name: 'POST Flight API /api/vuelos/:id/reembolso' }
    }
  );
  const body = parseJson(response);
  check(response, {
    'POST Flight API /api/vuelos/:id/reembolso: HTTP 200': (result) => result.status === 200,
    'POST Flight API /api/vuelos/:id/reembolso: JSON válido': () => body !== null
  });
};

export const runPostJourney = (adminToken, runId) => {
  const suffix = uniqueSuffix();
  const password = 'stress-password';
  const buyerEmail = `stress-buyer-${runId}-${__VU}@example.test`;
  const buyerName = buyerNameForVu(__VU);
  const agencyEmail = `stress-agency-${suffix}@example.test`;
  const agencyBusinessEmail = `stress-business-${suffix}@example.test`;
  const passenger = `Stress ${suffix}`;
  const destinations = [
    { nombre: 'Bariloche de ensueño', destino: 'Bariloche', precio: 100000 },
    { nombre: 'Mendoza y sus vinos', destino: 'Mendoza', precio: 120000 },
    { nombre: 'Patagonia Premium', destino: 'Patagonia', precio: 160000 },
    { nombre: 'Mendoza Deluxe', destino: 'Córdoba', precio: 180000 },
    { nombre: 'Aventura Ushuaia', destino: 'Ushuaia', precio: 140000 }
  ];

  requireValue(
    postJson('POST Flight API /api/inicializacion', `${flightApiUrl}/api/inicializacion`, adminToken, {}, 200),
    'inicialización de Flight API'
  );
  requireValue(
    postJson('POST Flight API /api/initialize', `${flightApiUrl}/api/initialize`, adminToken, {}, 200),
    'alias de inicialización de Flight API'
  );

  if (__ITER === 0) {
    requireValue(postJson('POST /api/auth/register', `${apiUrl}/auth/register`, null, {
      nombre: buyerName,
      email: buyerEmail,
      password
    }), 'registro de comprador');
  }

  const createdAgencyUser = requireValue(postJson('POST /api/auth/users', `${apiUrl}/auth/users`, adminToken, {
    nombre: `Agencia Stress ${suffix}`,
    email: agencyEmail,
    password,
    rol: 'agencia'
  }), 'creación de usuario agencia');
  const buyerToken = login(buyerEmail, password, 'comprador');
  const agencyToken = login(
    requireValue(createdAgencyUser.usuario?.email, 'email de usuario agencia'),
    password,
    'agencia'
  );

  const agency = requireValue(postJson('POST Flight API /api/aerolineas', `${flightApiBase}/aerolineas`, agencyToken, {
    nombre: `Aerolínea Stress ${suffix}`,
    pais: 'Argentina'
  }), 'creación de aerolínea');
  const airlineId = requireValue(agency.aerolinea?.id, 'id de aerolínea');

  const flightCodeSuffix = `${__VU}${__ITER}${Date.now() % 1e9}`;

  requireValue(postJson('POST /api/agencia', `${apiUrl}/agencia`, adminToken, {
    nombre: `Agencia Comercial Stress ${suffix}`,
    email: agencyBusinessEmail,
    telefono: '1111111111',
    user_id: createdAgencyUser.usuario.id
  }), 'creación de agencia');

  const packages = destinations.map((destination, index) => {
    const flightDateSuffix = `${index + 1}`;
    const fechaIda = dateAfterDays(30 + index * 14);
    const fechaVuelta = dateAfterDays(37 + index * 14);
    const outbound = createFlight(
      `ida ${destination.nombre}`,
      airlineId,
      `S${flightCodeSuffix}${flightDateSuffix}O`,
      fechaIda,
      'Buenos Aires',
      destination.destino,
      agencyToken
    );
    const inbound = createFlight(
      `vuelta ${destination.nombre}`,
      airlineId,
      `S${flightCodeSuffix}${flightDateSuffix}R`,
      fechaVuelta,
      destination.destino,
      'Buenos Aires',
      agencyToken
    );
    const hotelResponse = requireValue(postJson('POST /api/hoteles', `${apiUrl}/hoteles`, adminToken, {
      nombre: `Hotel Stress ${destination.nombre} ${suffix}`,
      destino: destination.destino,
      foto: 'https://example.test/hotel.jpg'
    }), `creación de hotel ${destination.nombre}`);
    const hotel = requireValue(hotelResponse.hotel, `hotel ${destination.nombre}`);
    const packageResponse = requireValue(postJson(
      'POST /api/agencia/paquetes',
      `${apiUrl}/agencia/paquetes`,
      agencyToken,
      {
        nombre: destination.nombre,
        descripcion: `Paquete para prueba de stress con destino ${destination.nombre}.`,
        origen: 'Buenos Aires',
        destino: destination.destino,
        precio: destination.precio,
        hotel_id: hotel.id,
        vuelo_ida_id: outbound.id,
        vuelo_vuelta_id: inbound.id,
        fecha_ida: fechaIda,
        fecha_vuelta: fechaVuelta
      }
    ), `creación de paquete ${destination.nombre}`);
    return {
      paqueteId: requireValue(
        packageResponse.paquete?.paquete_id,
        `id de paquete ${destination.nombre}`
      ),
      outbound,
      inbound,
      destino: destination.destino
    };
  });

  const selectedPackages = [...packages];
  const reviewComments = [
    'Excelente experiencia, muy recomendable.',
    'Buen paquete y organización.',
    'El destino superó mis expectativas.',
    'Una experiencia agradable para repetir.',
    'Muy buena relación entre precio y servicio.'
  ];

  const favoriteCount = 2 + Math.floor(Math.random() * (packages.length - 1));
  const favoritePackages = [...packages]
    .sort(() => Math.random() - 0.5)
    .slice(0, favoriteCount);

  selectedPackages.forEach((selectedPackage, index) => {
    const purchase = requireValue(postJson('POST /api/compras', `${apiUrl}/compras`, buyerToken, {
      paquete_id: selectedPackage.paqueteId,
      nombre_pasajero: `${passenger} ${index + 1}`
    }), `compra de paquete ${selectedPackage.destino}`);
    const purchaseIsActive = Number.isInteger(purchase.compra?.compra_id) &&
      purchase.compra.estado === 'activa';
    check(purchase.compra, {
      'POST /api/compras: compra creada con estado activo': () => purchaseIsActive
    });
    requireValue(purchaseIsActive, `compra activa ${selectedPackage.destino}`);
  });

  favoritePackages.forEach((favoritePackage) => {
    const favorite = requireValue(postJson('POST /api/favoritos', `${apiUrl}/favoritos`, buyerToken, {
      paquete_id: favoritePackage.paqueteId
    }), `guardar favorito ${favoritePackage.destino}`);
    const favoriteId = requireValue(
      favorite.favorito?.favorito_id,
      `id de favorito ${favoritePackage.destino}`
    );
    const rating = Math.floor(Math.random() * 11);
    const reviewComment = `${randomItem(reviewComments)} ${favoritePackage.destino} (${suffix})`;
    requireValue(
      putFavoriteReview(favoriteId, buyerToken, rating, reviewComment),
      `guardar reseña de ${favoritePackage.destino}`
    );
  });

  requireValue(postJson('POST /api/auth/login (comprador registrado)', `${apiUrl}/auth/login`, null, {
    email: buyerEmail,
    password
  }, 200), 'login de comprador registrado');

  const outbound = packages[0].outbound;
  const inbound = packages[0].inbound;

  const standaloneSale = requireValue(postJson(
    'POST Flight API /api/vuelos/:id/venta',
    `${flightApiBase}/vuelos/${outbound.id}/venta`,
    agencyToken,
    { nombrePasajero: passenger }
  ), 'venta de vuelo (ruta singular)');
  postRefund(outbound, requireValue(standaloneSale.venta?.id, 'id de venta singular'), agencyToken);

  const pluralSale = requireValue(postJson(
    'POST Flight API /api/vuelos/:id/ventas',
    `${flightApiBase}/vuelos/${inbound.id}/ventas`,
    agencyToken,
    { nombrePasajero: passenger }
  ), 'venta de vuelo (ruta plural)');
  postRefund(inbound, requireValue(pluralSale.venta?.id, 'id de venta plural'), agencyToken);

  sleep(thinkTimeSeconds);
};
