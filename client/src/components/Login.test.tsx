import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Login } from './Login';

const user = {
  id: 'u1',
  fullName: 'Admin User',
  email: 'admin@logistics.com',
  role: 'ADMIN',
  warehouseId: 'w1',
};

describe('Login', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('stores the session and reports the authenticated user', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ token: 'token-123', user }),
    } as Response);
    const onLogin = vi.fn();

    render(<Login onLogin={onLogin} />);
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@logistics.com', password: 'password123' }),
    });
    expect(localStorage.getItem('logistics_token')).toBe('token-123');
    expect(JSON.parse(localStorage.getItem('logistics_user') ?? '{}')).toEqual(user);
    expect(onLogin).toHaveBeenCalledWith(user, 'token-123');
  });

  it('shows backend authentication errors', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Invalid email or password' }),
    } as Response);

    render(<Login onLogin={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(localStorage.getItem('logistics_token')).toBeNull();
  });
});
