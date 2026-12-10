import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GestionFavoritos from './Favoritos/GestionFavoritos';
import CatalogoPaquetes from './Paquetes/CatalogoPaquetes';
import {
  obtenerMisFavoritosService,
  obtenerPaquetesService as obtenerPaquetesFavoritosService,
  guardarFavoritosService,
  modificarFavoritosService,
  quitarFavoritoService
} from '../services/favoritosService';
import { comprarPaqueteService } from '../services/comprasService';
import { obtenerPaquetesService } from '../services/paquetesService';
import { getUser } from '../services/storage';

vi.mock('../services/favoritosService', () => ({
  obtenerMisFavoritosService: vi.fn(),
  obtenerPaquetesService: vi.fn(),
  guardarFavoritosService: vi.fn(),
  modificarFavoritosService: vi.fn(),
  quitarFavoritoService: vi.fn()
}));

vi.mock('../services/comprasService', () => ({ comprarPaqueteService: vi.fn() }));
vi.mock('../services/paquetesService', () => ({ obtenerPaquetesService: vi.fn() }));
vi.mock('../services/storage', () => ({ getUser: vi.fn() }));

const favorito = {
  favorito_id: 1,
  paquete_id: 10,
  nombre: 'Escapada a Mendoza',
  origen: 'Buenos Aires',
  destino: 'Mendoza',
  precio: 125000,
  puntaje: 8,
  comentario: 'Muy bueno'
};
const paquete = {
  paquete_id: 10,
  nombre: 'Escapada a Mendoza',
  origen: 'Buenos Aires',
  destino: 'Mendoza',
  descripcion: 'Una aventura',
  hotel: 'Hotel Centro',
  hotelFoto: 'https://example.com/hotel.jpg',
  fecha_ida: '2026-10-10',
  fecha_vuelta: '2026-10-15',
  vuelo_ida_id: 1,
  vuelo_vuelta_id: 2,
  precio: 125000
};
const renderWithRouter = (component) => render(<MemoryRouter>{component}</MemoryRouter>);

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockReturnValue({ rol: 'comprador' });
  obtenerMisFavoritosService.mockResolvedValue({ favoritos: [favorito] });
  obtenerPaquetesFavoritosService.mockResolvedValue({ paquetes: [favorito, { ...favorito, paquete_id: 11, nombre: 'Viaje nuevo' }] });
  guardarFavoritosService.mockResolvedValue({});
  modificarFavoritosService.mockResolvedValue({});
  quitarFavoritoService.mockResolvedValue({});
  comprarPaqueteService.mockResolvedValue({});
  obtenerPaquetesService.mockResolvedValue({ paquetes: [paquete] });
});

describe('GestionFavoritos', () => {
  it('busca paquetes, evita duplicar favoritos y agrega uno nuevo', async () => {
    renderWithRouter(<GestionFavoritos />);
    expect(await screen.findByRole('heading', { name: 'Escapada a Mendoza' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nombre del paquete'), { target: { value: 'Mendoza' } });
    expect(await screen.findByRole('button', { name: 'Ya está en favoritos' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nombre del paquete'), { target: { value: 'nuevo' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar a favoritos' }));
    await waitFor(() => expect(guardarFavoritosService).toHaveBeenCalledWith({ paquete_id: 11 }));
    expect(await screen.findByText('¡Paquete guardado!')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('edita una reseña y valida los cambios antes de guardarlos', async () => {
    renderWithRouter(<GestionFavoritos />);
    await screen.findByRole('heading', { name: 'Escapada a Mendoza' });
    fireEvent.click(screen.getByRole('button', { name: 'Editar reseña' }));
    fireEvent.change(screen.getByLabelText('Puntaje (0 a 10)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Comentario (opcional)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ingresá un puntaje o un comentario');
    fireEvent.change(screen.getByLabelText('Puntaje (0 a 10)'), { target: { value: '11' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar cambios' }).closest('form'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('entre 0 y 10'));
    fireEvent.change(screen.getByLabelText('Puntaje (0 a 10)'), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText('Comentario (opcional)'), { target: { value: 'Excelente' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(modificarFavoritosService).toHaveBeenCalledWith({
      puntaje: 9,
      comentario: 'Excelente'
    }, 1));
  });

  it('permite cancelar la edición, quitar el favorito y comprarlo', async () => {
    renderWithRouter(<GestionFavoritos />);
    await screen.findByRole('heading', { name: 'Escapada a Mendoza' });
    fireEvent.click(screen.getByRole('button', { name: 'Editar reseña' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Escapada a Mendoza de favoritos' }));
    await waitFor(() => expect(quitarFavoritoService).toHaveBeenCalledWith(1));
    fireEvent.click(screen.getByRole('button', { name: 'Comprar paquete' }));
    fireEvent.change(screen.getByLabelText('Nombre del pasajero'), { target: { value: 'Ana Perez' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar compra' }));
    await waitFor(() => expect(comprarPaqueteService).toHaveBeenCalledWith(10, 'Ana Perez'));
    expect(await screen.findByText('¡Paquete comprado con éxito!')).toBeInTheDocument();
  });

  it('muestra la búsqueda vacía y errores al cargar o modificar', async () => {
    obtenerPaquetesFavoritosService.mockRejectedValueOnce(new Error('Error paquetes'));
    obtenerMisFavoritosService.mockRejectedValueOnce(new Error('Error favoritos'));
    renderWithRouter(<GestionFavoritos />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Error (favoritos|paquetes)/);
    fireEvent.change(screen.getByLabelText('Nombre del paquete'), { target: { value: 'sin resultados' } });
    expect(await screen.findByText('No se encontraron paquetes con ese nombre.')).toBeInTheDocument();
  });
});

describe('CatalogoPaquetes', () => {
  it('filtra resultados, agrega favoritos y confirma una compra', async () => {
    renderWithRouter(<CatalogoPaquetes />);
    expect(await screen.findByRole('heading', { name: 'Escapada a Mendoza' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Palabra clave'), { target: { value: 'Mendoza' } });
    fireEvent.change(screen.getByLabelText('Destino'), { target: { value: 'Mendoza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => expect(obtenerPaquetesService).toHaveBeenLastCalledWith({
      palabraClave: 'Mendoza',
      destino: 'Mendoza',
      origen: '',
      precioMin: '',
      precioMax: ''
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardarFavoritosService).toHaveBeenCalledWith({ paquete_id: 10 }));
    fireEvent.click(screen.getByRole('button', { name: 'Comprar' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nombre del pasajero'), { target: { value: 'Ana Perez' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar compra' }));
    await waitFor(() => expect(comprarPaqueteService).toHaveBeenCalledWith(10, 'Ana Perez'));
    expect(await screen.findByText('¡Paquete comprado con éxito!')).toBeInTheDocument();
  });

  it('permite cancelar una compra, cerrar avisos y muestra errores', async () => {
    guardarFavoritosService.mockRejectedValueOnce(new Error('No se pudo guardar'));
    comprarPaqueteService.mockRejectedValueOnce(new Error('No se pudo comprar'));
    renderWithRouter(<CatalogoPaquetes />);
    await screen.findByRole('heading', { name: 'Escapada a Mendoza' });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
    fireEvent.click(screen.getByRole('button', { name: 'Comprar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Comprar' }));
    fireEvent.change(screen.getByLabelText('Nombre del pasajero'), { target: { value: 'Ana Perez' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar compra' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo comprar');
  });

  it('informa si el visitante no inició sesión y ofrece iniciar sesión', async () => {
    getUser.mockReturnValue(null);
    renderWithRouter(<CatalogoPaquetes />);
    await screen.findByRole('heading', { name: 'Escapada a Mendoza' });
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });
});
