export const getToken = (): string | null => localStorage.getItem('logistics_token');

const inflightGets = new Map<string, Promise<unknown>>();

async function apiFetchRaw<T>(path: string, options: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${getToken() ?? ''}`,
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  const response = await fetch(path, { ...options, headers });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}) as Record<string, string>);
    throw new Error(data.error ?? `Request failed with status ${response.status}`);
  }

  return response.json() as Promise<T>;
}

/**
 * Thin JSON client. Identical concurrent GETs share one in-flight request,
 * which avoids duplicate work from React StrictMode and burst re-renders.
 */
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();

  if (method === 'GET' && !options.signal) {
    const key = `${method} ${path}`;
    const existing = inflightGets.get(key);
    if (existing) return existing as Promise<T>;

    const promise = apiFetchRaw<T>(path, options).finally(() => {
      inflightGets.delete(key);
    });
    inflightGets.set(key, promise);
    return promise;
  }

  return apiFetchRaw<T>(path, options);
}

export const formatDate = (value?: string | null): string => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTime = (value?: string | null): string => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const toDateInput = (date: Date = new Date()): string => date.toISOString().slice(0, 10);

export const csvCell = (value: unknown): string => `"${String(value ?? '').replace(/"/g, '""')}"`;

export const downloadCsv = (filename: string, rows: (string | number)[][]): void => {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
