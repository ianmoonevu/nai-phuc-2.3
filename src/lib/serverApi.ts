/**
 * Thin fetch helper for communicating with the self-hosted Node.js Express backend.
 */

export class ApiError extends Error {
  status: number;
  conflict?: boolean;
  constructor(message: string, status: number, conflict?: boolean) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.conflict = conflict;
  }
}

export async function apiRequest<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (!isFormData && init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers
  });

  const text = await response.text();
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const message = json?.error || json?.message || `Server request failed (HTTP ${response.status})`;
    throw new ApiError(message, response.status, Boolean(json?.conflict));
  }

  return (json ?? {}) as T;
}

export interface ServerHealth {
  ok: boolean;
  database: boolean;
  driver: 'mysql' | 'file' | 'unknown';
  authenticated: boolean;
}

export async function fetchServerHealth(): Promise<ServerHealth> {
  try {
    const res = await fetch('/api/health', { credentials: 'include' });
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      database: Boolean(data?.database),
      driver: data?.driver === 'mysql' || data?.driver === 'file' ? data.driver : 'unknown',
      authenticated: Boolean(data?.authenticated)
    };
  } catch {
    return { ok: false, database: false, driver: 'unknown', authenticated: false };
  }
}
