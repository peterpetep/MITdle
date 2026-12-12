// Running behind the Cloudflare Worker on the custom domain (deploy/cloudflare/).
//
// The Worker fetches https://mitdle.sipb.cloud, so every request reaches the app with
// Host: mitdle.sipb.cloud and a Cloudflare egress address as the caller. It proves itself
// with PROXY_SECRET in `x-mitdle-proxy` and passes the visitor's real IP in
// `x-mitdle-client-ip`. Requests without the secret came straight to mitdle.sipb.cloud and
// get redirected to APP_URL, so cookies, CSRF and magic links all live on one origin.
import { timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { env } from '../env';

export const PROXY_SECRET_HEADER = 'x-mitdle-proxy';
export const PROXY_CLIENT_IP_HEADER = 'x-mitdle-client-ip';

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when the request carries the Worker's shared secret. */
export function viaTrustedProxy(c: Context, secret: string | undefined = env.PROXY_SECRET): boolean {
  if (!secret) return false;
  const given = c.req.header(PROXY_SECRET_HEADER);
  return !!given && sameSecret(given, secret);
}

/** The visitor IP the Worker forwarded, or null when the request didn't come through it. */
export function proxiedClientIp(c: Context, secret: string | undefined = env.PROXY_SECRET): string | null {
  if (!viaTrustedProxy(c, secret)) return null;
  const ip = c.req.header(PROXY_CLIENT_IP_HEADER)?.trim();
  return ip ? ip.slice(0, 64) : null;
}

export interface CanonicalOptions {
  secret?: string;
  appUrl?: string;
}

/**
 * With PROXY_SECRET set, send anything that didn't come through the Worker to APP_URL
 * (308 keeps the method and body). A no-op without PROXY_SECRET, and for requests whose
 * Host already is APP_URL's (e.g. a later direct custom domain on Hyades).
 */
export function canonicalHost(opts: CanonicalOptions = {}): MiddlewareHandler {
  const secret = opts.secret ?? env.PROXY_SECRET;
  const app = new URL(opts.appUrl ?? env.APP_URL);
  return async (c, next) => {
    if (!secret || viaTrustedProxy(c, secret)) return next();
    const url = new URL(c.req.url); // node-server builds this from the Host header
    if (url.host === app.host) return next();
    return c.redirect(new URL(url.pathname + url.search, app.origin).href, 308);
  };
}
