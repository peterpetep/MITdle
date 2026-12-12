// Sessions (§5): random token in an httpOnly cookie, keyed hash in `sessions`.
// 30-day rolling expiry. A session is full (user_id) or pending (no account yet).
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { and, eq, gt } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { sessions, users, type Session, type User } from '../db/schema';
import { env } from '../env';
import { LIMITS, SESSION_COOKIE } from '../types';
import { clientIp, userAgent } from '../lib/clientInfo';
import { ipHash, looksLikeToken, newToken, tokenHash, uaHash } from './hash';

/** Don't write last_seen_at/expires_at more than once per this interval per session. */
export const ROLL_EVERY_MS = 60 * 60_000;

const secureCookie = () => env.appOrigin.startsWith('https:');

export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookie(),
    sameSite: 'Lax',
    path: '/',
    maxAge: Math.floor(LIMITS.SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: secureCookie(), httpOnly: true, sameSite: 'Lax' });
}

export function readSessionToken(c: Context): string | null {
  const t = getCookie(c, SESSION_COOKIE);
  return looksLikeToken(t) ? t : null;
}

export type NewSessionFields =
  | { userId: string }
  | { pendingEmailHash: Buffer; pendingInviteCode: string | null; pendingGuestClaim: string | null };

/** Insert a session and return its raw token (only ever held by the cookie). */
export async function createSession(db: DB | Tx, c: Context, fields: NewSessionFields): Promise<{ token: string; session: Session }> {
  const token = newToken();
  const now = Date.now();
  const [session] = await db
    .insert(sessions)
    .values({
      ...fields,
      tokenHash: tokenHash(token),
      ipHash: ipHash(clientIp(c)),
      uaHash: uaHash(userAgent(c)),
      lastSeenAt: new Date(now),
      expiresAt: new Date(now + LIMITS.SESSION_TTL_MS),
    })
    .returning();
  return { token, session };
}

/** Look up a live session (and its user, if full) by raw token. */
export async function findSession(db: DB, token: string): Promise<{ session: Session; user: User | null } | null> {
  const rows = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .leftJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  // Soft-deleted users (unused today: deletion is a hard delete) count as signed out.
  if (row.session.userId && (!row.user || row.user.deletedAt)) return null;
  return { session: row.session, user: row.session.userId ? row.user : null };
}

/** Slide the 30-day window forward (throttled to once per ROLL_EVERY_MS). Returns true if it rolled. */
export async function touchSession(db: DB, c: Context, session: Session, now = Date.now()): Promise<boolean> {
  if (now - session.lastSeenAt.getTime() < ROLL_EVERY_MS) return false;
  await db
    .update(sessions)
    .set({
      lastSeenAt: new Date(now),
      expiresAt: new Date(now + LIMITS.SESSION_TTL_MS),
      ipHash: ipHash(clientIp(c)),
      uaHash: uaHash(userAgent(c)),
    })
    .where(eq(sessions.id, session.id));
  return true;
}

export async function deleteSession(db: DB | Tx, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}
