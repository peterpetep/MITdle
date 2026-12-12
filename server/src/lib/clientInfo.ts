// Who is calling: client IP and user agent, for rate limits and hashed session metadata.
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';
import { proxiedClientIp } from './proxy';

const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|::ffff:(127|10|192\.168)\.)/i;

/**
 * The caller's IP. When the TCP peer is a private address (Caddy or another proxy on the
 * Docker network), trust the right-most X-Forwarded-For entry, which that proxy appended.
 * A directly exposed port can't be spoofed this way because the peer is public.
 * Behind the Cloudflare Worker, the peer is Cloudflare, so its forwarded IP wins.
 */
export function clientIp(c: Context): string {
  const proxied = proxiedClientIp(c);
  if (proxied) return proxied;
  let peer: string | undefined;
  try {
    peer = getConnInfo(c).remote.address;
  } catch {
    peer = undefined; // app.request() in tests has no socket
  }
  if (!peer || PRIVATE.test(peer)) {
    const xff = c.req.header('x-forwarded-for');
    const last = xff?.split(',').map((s) => s.trim()).filter(Boolean).pop();
    if (last) return last;
  }
  return peer ?? 'unknown';
}

export function userAgent(c: Context): string {
  return (c.req.header('user-agent') ?? '').slice(0, 512);
}
