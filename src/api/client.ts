// Typed fetch wrapper. Every request sends cookies and JSON; non-2xx throws ApiError.
import type { ApiErrorBody, ApiErrorCode } from '../../server/src/types';
import { apiEnabled, apiUrl } from './config';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string,
    /** The full error body, including extra fields (e.g. `roll` on already_rolled). */
    public body: ApiErrorBody & Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
}

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) p.set(k, String(v));
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (!apiEnabled) throw new Error(`API disabled (static mode): ${path}`);
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  const res = await fetch(apiUrl(withQuery(path, opts.query)), {
    method,
    credentials: 'include',
    signal: opts.signal,
    headers: { Accept: 'application/json', ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) },
    // The CSRF guard wants a JSON content type on every state-changing request, so send `{}` when there's no body.
    body: method === 'GET' ? undefined : JSON.stringify(opts.body ?? {}),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const body = (data ?? { error: { code: 'internal', message: res.statusText } }) as ApiErrorBody & Record<string, unknown>;
    throw new ApiError(res.status, body.error?.code ?? 'internal', body.error?.message ?? res.statusText, body);
  }
  return data as T;
}
