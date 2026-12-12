// In-memory fixed-window rate limits (§5, v1: per process). Swap the store for Postgres
// if we ever run more than one app replica.
import type { Context, MiddlewareHandler } from 'hono';
import { rateLimited } from './errors';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/** Limits from §5. */
export const RATE_LIMITS = {
  authPerIp: { limit: 5, windowMs: 60_000 },
  authPerEmail: { limit: 5, windowMs: 3_600_000 },
  userSearch: { limit: 30, windowMs: 60_000 },
  hearts: { limit: 60, windowMs: 60_000 },
  rolls: { limit: 10, windowMs: 60_000 },
} as const;

/**
 * Count one hit against `key`; throws a 429 HttpError when over the limit.
 * Namespace keys by feature, e.g. `auth:ip:${ipHashHex}`.
 */
export function hit(key: string, limit: number, windowMs: number, now = Date.now()): void {
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  if (b.count > limit) throw rateLimited(Math.ceil((b.resetAt - now) / 1000));
}

/** Middleware form. `key` returns null to skip limiting for this request. */
export function rateLimit(
  name: string,
  opts: { limit: number; windowMs: number },
  key: (c: Context) => string | null,
): MiddlewareHandler {
  return async (c, next) => {
    const k = key(c);
    if (k !== null) hit(`${name}:${k}`, opts.limit, opts.windowMs);
    await next();
  };
}

/** Test helper. */
export function resetRateLimits(): void {
  buckets.clear();
}

// Drop expired buckets so the map can't grow without bound.
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}, 60_000).unref();
