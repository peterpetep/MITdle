// JSON error envelope: every non-2xx /api response is `ApiErrorBody` (server/src/types.ts).
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import type { ApiErrorBody, ApiErrorCode } from '../types';

export class HttpError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: ApiErrorCode,
    message: string,
    /** Extra top-level fields merged into the body, e.g. `{ roll }` for already_rolled. */
    public extra?: Record<string, unknown>,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const badRequest = (message = 'Bad request', details?: unknown) =>
  new HttpError(400, 'bad_request', message, undefined, details);
export const unauthorized = (message = 'Sign in required') => new HttpError(401, 'unauthorized', message);
export const forbidden = (message = 'Forbidden') => new HttpError(403, 'forbidden', message);
export const notFound = (message = 'Not found') => new HttpError(404, 'not_found', message);
export const conflict = (message = 'Conflict', extra?: Record<string, unknown>) =>
  new HttpError(409, 'conflict', message, extra);
export const rateLimited = (retryAfterSec: number) =>
  new HttpError(429, 'rate_limited', 'Too many requests, slow down', { retryAfter: retryAfterSec });

export function errorBody(code: ApiErrorCode, message: string, details?: unknown): ApiErrorBody {
  return { error: { code, message, ...(details === undefined ? {} : { details }) } };
}

/** app.onError handler. */
export function handleError(err: Error, c: Context) {
  if (err instanceof HttpError) {
    if (err.status === 429 && err.extra?.retryAfter) c.header('Retry-After', String(err.extra.retryAfter));
    return c.json({ ...errorBody(err.code, err.message, err.details), ...err.extra }, err.status);
  }
  console.error(`[${c.req.method} ${c.req.path}]`, err);
  return c.json(errorBody('internal', 'Something went wrong'), 500);
}

/** Parse and validate a JSON body; throws a 400 `validation` error. */
export async function readJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, 'validation', 'Body must be JSON');
  }
  return parseOr400(schema, raw);
}

/** Validate query params (`c.req.query()`); throws a 400 `validation` error. */
export function readQuery<S extends z.ZodType>(c: Context, schema: S): z.infer<S> {
  return parseOr400(schema, c.req.query());
}

function parseOr400<S extends z.ZodType>(schema: S, raw: unknown): z.infer<S> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(400, 'validation', z.prettifyError(r.error), undefined, r.error.issues);
  return r.data;
}
