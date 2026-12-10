import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import {
  registerService,
  loginService,
  listarUsuariosService,
  obtenerUsuarioService,
  crearUsuarioService,
  modificarUsuarioService,
  desactivarUsuarioService,
  obtenerMiPerfilService,
  modificarMiPerfilService
} from './authService';
import {
  obtenerMisPaquetesService,
  altaPaqueteService,
  modificarPaqueteService,
  bajaPaqueteService,
  listarAgenciasService,
  obtenerAgenciaService,
  obtenerMiAgenciaService,
  listarUsuariosAgenciaService,
  crearAgenciaService,
  modificarAgenciaService,
  modificarMiAgenciaService,
  eliminarAgenciaService
} from './agenciaService';
import {
  comprarPaqueteService,
  obtenerMisComprasService,
  obtenerCompraService,
  modificarCompraService,
  cancelarCompraService,
  obtenerVentasAgenciaService
} from './comprasService';
import {
  obtenerMisFavoritosService,
  obtenerPaquetesService as obtenerPaquetesFavoritosService,
  guardarFavoritosService,
  modificarFavoritosService,
  quitarFavoritoService
} from './favoritosService';
import { obtenerPaquetesService } from './paquetesService';
import { obtenerHotelesService, crearHotelService } from './hotelService';
import { obtenerReportesAdminService, obtenerResenasAdminService } from './adminReportsService';
import { obtenerVuelosService } from './vuelosService';
import { handleError } from './handleError';
import { getToken, getUser, removeToken, setToken, setUser } from './storage';

vi.mock('./api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    interceptors: { request: { use: vi.fn() } }
  }
}));

const response = { data: { ok: true } };
const failure = { response: { data: { error: 'Request failed' } } };

const serviceCases = [
  ['register', registerService, 'post', '/auth/register', [{ nombre: 'A' }]],
  ['login', loginService, 'post', '/auth/login', [{ email: 'a@b.c' }]],
  ['list users', listarUsuariosService, 'get', '/auth/users'],
  ['get user', obtenerUsuarioService, 'get', '/auth/users/7', [7]],
  ['create user', crearUsuarioService, 'post', '/auth/users', [{ nombre: 'A' }]],
  ['update user', modificarUsuarioService, 'put', '/auth/users/7', [7, { nombre: 'A' }]],
  ['deactivate user', desactivarUsuarioService, 'delete', '/auth/users/7', [7]],
  ['get own profile', obtenerMiPerfilService, 'get', '/auth/me'],
  ['update own profile', modificarMiPerfilService, 'put', '/auth/me', [{ nombre: 'A' }]],
  ['get agency packages', obtenerMisPaquetesService, 'get', '/agencia/paquetes'],
  ['create package', altaPaqueteService, 'post', '/agencia/paquetes', [{ nombre: 'P' }]],
  ['update package', modificarPaqueteService, 'put', '/agencia/paquetes/3', [{ nombre: 'P' }, 3]],
  ['delete package', bajaPaqueteService, 'delete', '/agencia/paquetes/3', [null, 3]],
  ['list agencies', listarAgenciasService, 'get', '/agencia/lista'],
  ['get agency', obtenerAgenciaService, 'get', '/agencia/4', [4]],
  ['get own agency', obtenerMiAgenciaService, 'get', '/agencia/mia'],
  ['list agency users', listarUsuariosAgenciaService, 'get', '/agencia/usuarios'],
  ['create agency', crearAgenciaService, 'post', '/agencia', [{ nombre: 'A' }]],
  ['update agency', modificarAgenciaService, 'put', '/agencia/4', [4, { nombre: 'A' }]],
  ['update own agency', modificarMiAgenciaService, 'put', '/agencia/mia', [{ nombre: 'A' }]],
  ['delete agency', eliminarAgenciaService, 'delete', '/agencia/4', [4]],
  ['buy package', comprarPaqueteService, 'post', '/compras', [5, 'Pasajero']],
  ['get own purchases', obtenerMisComprasService, 'get', '/compras/mias'],
  ['get purchase', obtenerCompraService, 'get', '/compras/6', [6]],
  ['update purchase', modificarCompraService, 'put', '/compras/6', [6, 'Pasajero']],
  ['cancel purchase', cancelarCompraService, 'delete', '/compras/6', [6]],
  ['get agency sales', obtenerVentasAgenciaService, 'get', '/agencia/compras'],
  ['get favorites', obtenerMisFavoritosService, 'get', '/favoritos'],
  ['get favorite packages', obtenerPaquetesFavoritosService, 'get', '/favoritos/paquetes'],
  ['save favorite', guardarFavoritosService, 'post', '/favoritos', [{ paquete_id: 1 }]],
  ['update favorite', modificarFavoritosService, 'put', '/favoritos/2', [{ puntaje: 8 }, 2]],
  ['delete favorite', quitarFavoritoService, 'delete', '/favoritos/2', [2]],
  ['list packages', obtenerPaquetesService, 'get', '/paquetes'],
  ['list hotels', obtenerHotelesService, 'get', '/hoteles'],
  ['create hotel', crearHotelService, 'post', '/hoteles', [{ nombre: 'H' }]],
  ['get admin reports', obtenerReportesAdminService, 'get', '/admin/reportes'],
  ['get admin reviews', obtenerResenasAdminService, 'get', '/favoritos/resenas']
];

beforeEach(() => {
  vi.clearAllMocks();
  for (const method of ['get', 'post', 'put', 'delete']) {
    api[method].mockResolvedValue(response);
  }
});

describe.each(serviceCases)('%s', (_name, service, method, url, args = []) => {
  it('sends the request and returns its response body', async () => {
    await expect(service(...args)).resolves.toEqual(response.data);
    expect(api[method]).toHaveBeenCalledWith(url, ...requestData(method, args, url));
  });

  it('rejects with the server or fallback message', async () => {
    api[method].mockRejectedValueOnce(failure);
    await expect(service(...args)).rejects.toThrow('Request failed');
  });
});

function requestData(method, args, url) {
  if (method === 'get') return url === '/paquetes' ? [{ params: {} }] : [];
  if (method === 'delete') return [];
  if (method === 'post') {
    if (args[0] === 5 && args[1] === 'Pasajero') {
      return [{ paquete_id: 5, nombre_pasajero: 'Pasajero' }];
    }
    return [args[0]];
  }
  if (method === 'put') {
    if (args[0] === 6 && args[1] === 'Pasajero') return [{ nombre_pasajero: 'Pasajero' }];
    return [args.find((value) => typeof value === 'object' && value !== null)];
  }
  return [];
}

describe('paquete query parameters', () => {
  it('only sends populated filters', async () => {
    await obtenerPaquetesService({
      palabraClave: 'playa',
      destino: 'Mendoza',
      origen: 'Buenos Aires',
      precioMin: '10',
      precioMax: '20'
    });
    expect(api.get).toHaveBeenCalledWith('/paquetes', {
      params: {
        palabraClave: 'playa',
        destino: 'Mendoza',
        origen: 'Buenos Aires',
        precioMin: '10',
        precioMax: '20'
      }
    });
  });
});

describe('user ID request paths', () => {
  it.each([
    ['get', obtenerUsuarioService, ['1/../../admin']],
    ['get', obtenerUsuarioService, ['1\n']],
    ['put', modificarUsuarioService, ['1?redirect=/admin', {}]],
    ['put', modificarUsuarioService, ['9007199254740992', {}]],
    ['delete', desactivarUsuarioService, ['%2Fadmin']]
  ])('rejects unsafe IDs before making a %s request', async (method, service, args) => {
    await expect(service(...args)).rejects.toThrow('ID de usuario no válido.');
    expect(api[method]).not.toHaveBeenCalled();
  });

  it('accepts a positive safe integer represented as a number or string', async () => {
    await obtenerUsuarioService(7);
    await obtenerUsuarioService('8');
    expect(api.get).toHaveBeenNthCalledWith(1, '/auth/users/7');
    expect(api.get).toHaveBeenNthCalledWith(2, '/auth/users/8');
  });
});

describe('storage and errors', () => {
  beforeEach(() => localStorage.clear());

  it('stores, reads, and removes tokens and users', () => {
    expect(getToken()).toBeNull();
    expect(getUser()).toBeNull();
    setToken('token');
    setUser({ nombre: 'Ana' });
    expect(getToken()).toBe('token');
    expect(getUser()).toEqual({ nombre: 'Ana' });
    setToken('');
    setUser(null);
    expect(getToken()).toBe('token');
    expect(getUser()).toEqual({ nombre: 'Ana' });
    removeToken();
    expect(getToken()).toBeNull();
  });

  it('uses the API error or fallback message', () => {
    expect(handleError(failure, 'Fallback').message).toBe('Request failed');
    expect(handleError({}, 'Fallback').message).toBe('Fallback');
    expect(handleError({}).message).toBe(' Error desconocido');
  });
});

describe('flight service', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_FLIGHT_API_URL', 'https://flights.example/');
    globalThis.fetch = vi.fn();
    localStorage.clear();
  });

  it('loads flights without authorization and removes a trailing slash', async () => {
    fetch.mockResolvedValue({ ok: true, json: async () => ({ vuelos: [{ id: 1 }] }) });
    await expect(obtenerVuelosService()).resolves.toEqual([{ id: 1 }]);
    expect(fetch).toHaveBeenCalledWith('https://flights.example/api/vuelos', { headers: {} });
  });

  it('adds a bearer prefix and accepts an empty flight list', async () => {
    localStorage.setItem('authorization', 'token');
    fetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    await expect(obtenerVuelosService()).resolves.toEqual([]);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token');
  });

  it('does not duplicate a bearer prefix and reports HTTP errors', async () => {
    localStorage.setItem('authorization', 'Bearer token');
    fetch.mockResolvedValue({ ok: false });
    await expect(obtenerVuelosService()).rejects.toThrow('No se pudieron cargar los vuelos disponibles.');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token');
  });
});
