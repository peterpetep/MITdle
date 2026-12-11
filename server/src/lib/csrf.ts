// CSRF guard for state-changing /api requests (§5): JSON content type + same-origin check.
import type { MiddlewareHandler } from 'hono';
import { env } from '../env';
import { HttpError } from './errors';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function allowed(origin: string): boolean {
  if (origin === env.appOrigin) return true;
  // Local dev: Vite on :5173 proxies to the API on :8080.
  if (env.isLocal) {
    const h = new URL(origin).hostname;
    return h === 'localhost' || h === '127.0.0.1';
  }
  return false;
}

export function csrf(): MiddlewareHandler {
  return async (c, next) => {
    if (!SAFE.has(c.req.method)) {
      const ct = c.req.header('content-type') ?? '';
      if (!ct.toLowerCase().startsWith('application/json')) {
        throw new HttpError(415, 'bad_request', 'Content-Type must be application/json');
      }
      const origin = originOf(c.req.header('origin')) ?? originOf(c.req.header('referer'));
      if (!origin || !allowed(origin)) throw new HttpError(403, 'forbidden', 'Cross-origin request refused');
    }
    await next();
  };
}
