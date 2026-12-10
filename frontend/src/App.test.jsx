import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { getUser, removeToken } from './services/storage';

vi.mock('./services/storage', () => ({
  getUser: vi.fn(),
  removeToken: vi.fn()
}));

vi.mock('./pages/Hotel/GestionHotel', () => ({
  default: () => <div data-testid="hotel-page" />
}));
vi.mock('./pages/Agencia/GestionAgencia', () => ({
  default: () => <div data-testid="agency-page" />
}));
vi.mock('./pages/Auth/Registro', () => ({
  default: () => <div data-testid="register-page" />
}));
vi.mock('./pages/Auth/Login', () => ({
  default: () => <div data-testid="login-page" />
}));
vi.mock('./pages/Favoritos/GestionFavoritos', () => ({
  default: () => <div data-testid="favorites-page" />
}));
vi.mock('./pages/Paquetes/CatalogoPaquetes', () => ({
  default: () => <div data-testid="catalog-page" />
}));
vi.mock('./pages/Compras/MisCompras', () => ({
  default: () => <div data-testid="purchases-page" />
}));
vi.mock('./pages/Agencia/VentasAgencia', () => ({
  default: () => <div data-testid="sales-page" />
}));
vi.mock('./pages/Admin/GestionAgencias', () => ({
  default: () => <div data-testid="admin-agencies-page" />
}));
vi.mock('./pages/Admin/GestionUsuarios', () => ({
  default: () => <div data-testid="users-page" />
}));
vi.mock('./pages/Admin/ResenasAdmin', () => ({
  default: () => <div data-testid="reviews-page" />
}));

const renderAt = (path, user = null) => {
  getUser.mockReturnValue(user);
  window.history.replaceState({}, '', path);
  return render(<App />);
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('App routing and navigation', () => {
  it.each([
    [null, '/paquetes', 'catalog-page'],
    [{ rol: 'comprador' }, '/paquetes', 'catalog-page'],
    [{ rol: 'admin' }, '/paquetes', 'catalog-page'],
    [{ rol: 'agencia' }, '/agencia', 'agency-page']
  ])('redirects from the root for user %o', async (user, path, page) => {
    renderAt('/', user);

    expect(await screen.findByTestId(page)).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(path));
  });

  it('sends unauthenticated users from protected routes to login', async () => {
    renderAt('/compras');

    expect(await screen.findByTestId('login-page')).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Salir' })).not.toBeInTheDocument();
  });

  it.each([
    ['/admin/agencias', { rol: 'comprador' }, '/paquetes', 'catalog-page'],
    ['/compras', { rol: 'agencia' }, '/agencia', 'agency-page'],
    ['/paquetes', { rol: 'agencia' }, '/agencia', 'agency-page']
  ])('redirects a user without the required role from %s', async (path, user, expectedPath, page) => {
    renderAt(path, user);

    expect(await screen.findByTestId(page)).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(expectedPath));
  });

  it('shows buyer navigation and allows buyer routes', () => {
    renderAt('/favoritos', { rol: 'comprador' });

    expect(screen.getByTestId('favorites-page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Paquetes' })).toHaveAttribute('href', '/paquetes');
    expect(screen.getByRole('link', { name: 'Favoritos' })).toHaveAttribute('href', '/favoritos');
    expect(screen.getByRole('link', { name: 'Mis compras' })).toHaveAttribute('href', '/compras');
    expect(screen.getByRole('button', { name: 'Salir' })).toBeInTheDocument();
  });

  it('shows agency navigation and allows agency routes', () => {
    renderAt('/agencia/ventas', { rol: 'agencia' });

    expect(screen.getByTestId('sales-page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Agencia' })).toHaveAttribute('href', '/agencia');
    expect(screen.getByRole('link', { name: 'Ventas' })).toHaveAttribute('href', '/agencia/ventas');
    expect(screen.queryByRole('link', { name: 'Paquetes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Favoritos' })).not.toBeInTheDocument();
  });

  it('shows admin navigation and allows admin routes', () => {
    renderAt('/admin/usuarios', { rol: 'admin' });

    expect(screen.getByTestId('users-page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hoteles' })).toHaveAttribute('href', '/hotel');
    expect(screen.getByRole('link', { name: 'Agencias' })).toHaveAttribute('href', '/admin/agencias');
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/admin/usuarios');
    expect(screen.getByRole('link', { name: 'Puntajes y observaciones' })).toHaveAttribute('href', '/admin/resenas');
    expect(screen.getByRole('link', { name: 'Ventas' })).toHaveAttribute('href', '/admin/reportes');
  });

  it('clears the session when logging out', () => {
    localStorage.setItem('user', JSON.stringify({ rol: 'comprador' }));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderAt('/login', { rol: 'comprador' });

    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));

    expect(removeToken).toHaveBeenCalledOnce();
    expect(localStorage.getItem('user')).toBeNull();
    consoleError.mockRestore();
  });
});
