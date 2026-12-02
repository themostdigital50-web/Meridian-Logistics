import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from './api';

const jsonResponse = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

describe('apiFetch', () => {
  beforeEach(() => {
    localStorage.setItem('logistics_token', 'jwt-token');
    vi.stubGlobal('fetch', vi.fn());
  });

  it('adds JSON and bearer-token headers', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    await expect(apiFetch('/api/test')).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledWith('/api/test', {
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-token',
      },
    });
  });

  it('shares identical in-flight GET requests', async () => {
    const fetchMock = vi.mocked(fetch);
    let resolveFetch!: (value: Response) => void;
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const first = apiFetch('/api/shipments');
    const second = apiFetch('/api/shipments');

    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch(jsonResponse([]));
    await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
  });

  it('does not share in-flight GETs for different paths or non-GET requests', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    await Promise.all([
      apiFetch('/api/a'),
      apiFetch('/api/b'),
      apiFetch('/api/a', { method: 'POST', body: '{}' }),
      apiFetch('/api/a', { method: 'POST', body: '{}' }),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('throws backend error messages', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Invalid email or password' }, 401));

    await expect(apiFetch('/api/auth/login', { method: 'POST' })).rejects.toThrow(
      'Invalid email or password',
    );
  });
});
