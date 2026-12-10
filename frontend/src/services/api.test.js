import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

describe('api request configuration', () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(() => {
    localStorage.clear();
    api.defaults.adapter = vi.fn(async (config) => ({
      data: { ok: true },
      status: 200,
      statusText: 'OK',
      headers: {},
      config
    }));
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  it('uses the default API base URL and sends requests without a token', async () => {
    await api.get('/health');
    const config = api.defaults.adapter.mock.calls[0][0];
    expect(config.baseURL).toBe('http://localhost:3000/api');
    expect(config.headers.Authorization).toBeUndefined();
  });

  it('adds a bearer prefix to stored tokens', async () => {
    localStorage.setItem('authorization', 'token');
    await api.get('/profile');
    expect(api.defaults.adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer token');
  });

  it('keeps an existing bearer prefix', async () => {
    localStorage.setItem('authorization', 'Bearer token');
    await api.get('/profile');
    expect(api.defaults.adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer token');
  });
});
