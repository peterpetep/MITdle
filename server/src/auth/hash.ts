// Hashing helpers (§5). Raw email addresses are never stored or logged: only these
// keyed digests reach the database.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../env';

const hmac = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest();

/** lowercase(trim(email)). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** HMAC-SHA256(EMAIL_HASH_SECRET, normalized email). Rotating the secret orphans every account. */
export function emailHash(email: string): Buffer {
  return hmac(env.EMAIL_HASH_SECRET, normalizeEmail(email));
}

/** HMAC-SHA256(IP_HASH_SECRET, ip). Used for rate limits and the session row. */
export function ipHash(ip: string): Buffer {
  return hmac(env.IP_HASH_SECRET, `ip:${ip}`);
}

/** HMAC-SHA256(IP_HASH_SECRET, user agent). */
export function uaHash(ua: string): Buffer {
  return hmac(env.IP_HASH_SECRET, `ua:${ua}`);
}

/** A fresh 32-byte random token, base64url (43 chars). Goes in cookies and magic links. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Digest stored for session and magic-link tokens. Keyed with SESSION_SECRET, so a
 * database dump alone can't be used to mint or check tokens.
 */
export function tokenHash(token: string): Buffer {
  return hmac(env.SESSION_SECRET, `token:${token}`);
}

/** Tokens we hand out are exactly 43 base64url chars; reject anything else before hashing. */
export function looksLikeToken(t: unknown): t is string {
  return typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);
}

export function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}
