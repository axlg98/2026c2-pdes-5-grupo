import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import Registro from './Auth/Registro';
import Login from './Auth/Login';
import { registerService, loginService } from '../services/authService';
import { setToken, setUser } from '../services/storage';

vi.mock('../services/authService', () => ({
  registerService: vi.fn(),
  loginService: vi.fn()
}));

vi.mock('../services/storage', () => ({
  setToken: vi.fn(),
  setUser: vi.fn()
}));

const CurrentPath = () => <span data-testid="current-path">{useLocation().pathname}</span>;
const renderWithRouter = (component) => render(
  <MemoryRouter>
    <CurrentPath />
    {component}
  </MemoryRouter>
);

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  registerService.mockResolvedValue({});
  loginService.mockResolvedValue({ token: 'token', usuario: { rol: 'comprador' } });
});

describe('Registro', () => {
  it('valida la longitud y coincidencia de contraseñas', async () => {
    renderWithRouter(<Registro />);
    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: ' Ana ' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText('Repetir contraseña'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear mi cuenta/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('al menos 6 caracteres');
    expect(registerService).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Repetir contraseña'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear mi cuenta/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no coinciden');
  });

  it('sends trimmed account data and shows confirmation', async () => {
    renderWithRouter(<Registro />);
    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: ' Ana ' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' ana@example.com ' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Repetir contraseña'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear mi cuenta/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('Cuenta creada correctamente');
    expect(registerService).toHaveBeenCalledWith({
      nombre: 'Ana',
      email: 'ana@example.com',
      password: '123456'
    });
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('');
  });

  it('shows registration errors and clears them as the form changes', async () => {
    registerService.mockRejectedValueOnce(new Error('Email duplicado'));
    renderWithRouter(<Registro />);
    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Repetir contraseña'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear mi cuenta/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email duplicado');
    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Ana M' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Login', () => {
  it.each([
    ['agencia', '/agencia'],
    ['comprador', '/paquetes'],
    ['admin', '/admin/agencias']
  ])('guarda la sesión y redirige el rol %s', async (rol, expectedPath) => {
    loginService.mockResolvedValueOnce({ token: 'jwt', usuario: { rol } });
    renderWithRouter(<Login />);
    fireEvent.change(screen.getByLabelText('Usuario o email'), { target: { value: ' ana@example.com ' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    await waitFor(() => expect(setToken).toHaveBeenCalledWith('jwt'));
    expect(setUser).toHaveBeenCalledWith({ rol });
    expect(loginService).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'secret' });
    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent(expectedPath);
    });
  });

  it('shows a login error and clears it after editing', async () => {
    loginService.mockRejectedValueOnce(new Error('Credenciales incorrectas'));
    renderWithRouter(<Login />);
    fireEvent.change(screen.getByLabelText('Usuario o email'), { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas');
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'correct' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
