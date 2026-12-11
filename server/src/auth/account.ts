// Account rules shared by routes/auth.ts and routes/user.ts: display names, friend codes,
// completing a magic link, and the Me view.
import { randomInt } from 'node:crypto';
import type { Context } from 'hono';
import { and, eq, ne } from 'drizzle-orm';
import type { AppEnv } from '../context';
import type { DB } from '../db/client';
import { users, type MagicLink, type User } from '../db/schema';
import { HttpError } from '../lib/errors';
import { resolveTitle } from '../achievements/titles';
import { DISPLAY_NAME_PATTERN, FRIEND_CODE_ALPHABET, LIMITS, RESERVED_DISPLAY_NAMES, type Me } from '../types';
import { createSession, deleteSession, setSessionCookie } from './session';

// ── Display names ──────────────────────────────────────────────────────────

const RESERVED = new Set(RESERVED_DISPLAY_NAMES.map((n) => n.toLowerCase()));

export type NameProblem = 'invalid' | 'reserved' | 'taken';

/** Format and reserved-list check (no DB). */
export function displayNameProblem(name: string): Exclude<NameProblem, 'taken'> | null {
  if (!DISPLAY_NAME_PATTERN.test(name)) return 'invalid';
  if (RESERVED.has(name.toLowerCase())) return 'reserved';
  return null;
}

export const NAME_MESSAGES: Record<NameProblem, string> = {
  invalid: `Display names are ${LIMITS.DISPLAY_NAME_MIN}–${LIMITS.DISPLAY_NAME_MAX} letters, numbers or underscores`,
  reserved: 'That name is reserved',
  taken: 'That name is taken',
};

/** Full check including uniqueness. `exceptUserId` lets a user keep (or re-case) their own name. */
export async function checkDisplayName(db: DB, name: string, exceptUserId?: string): Promise<NameProblem | null> {
  const p = displayNameProblem(name);
  if (p) return p;
  const where = exceptUserId
    ? and(eq(users.displayName, name), ne(users.id, exceptUserId))
    : eq(users.displayName, name);
  const [hit] = await db.select({ id: users.id }).from(users).where(where).limit(1);
  return hit ? 'taken' : null;
}

export function nameError(p: NameProblem): HttpError {
  return p === 'taken'
    ? new HttpError(409, 'name_taken', NAME_MESSAGES.taken)
    : new HttpError(400, 'validation', NAME_MESSAGES[p], undefined, { reason: p });
}

// ── Friend codes ───────────────────────────────────────────────────────────

export function newFriendCode(): string {
  let s = '';
  for (let i = 0; i < LIMITS.FRIEND_CODE_LENGTH; i++) s += FRIEND_CODE_ALPHABET[randomInt(FRIEND_CODE_ALPHABET.length)];
  return s;
}

/** Normalize a typed invite/friend code; null if it can't be one. */
export function normalizeFriendCode(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase().replace(/[\s-]/g, '');
  if (s.length !== LIMITS.FRIEND_CODE_LENGTH) return null;
  for (const ch of s) if (!FRIEND_CODE_ALPHABET.includes(ch)) return null;
  return s;
}

// ── Postgres errors ────────────────────────────────────────────────────────

/** The unique constraint a write violated, if that's why it failed (unwraps Drizzle errors). */
export function uniqueViolation(e: unknown): string | null {
  for (let err = e as { code?: string; constraint_name?: string; cause?: unknown } | undefined; err; err = err.cause as typeof err) {
    if (err.code === '23505') return err.constraint_name ?? '';
  }
  return null;
}

// ── Views ──────────────────────────────────────────────────────────────────

export function toMe(u: User): Me {
  return {
    id: u.id,
    displayName: u.displayName,
    friendCode: u.friendCode,
    favoriteBadges: u.favoriteBadges,
    featuredAchievements: u.featuredAchievements,
    titleAward: u.titleAward,
    title: resolveTitle(u.titleAward),
    canAccessExperiments: u.canAccessExperiments,
    pushEnabled: u.pushEnabled,
    createdAt: u.createdAt.toISOString(),
  };
}

// ── Completing a magic link ────────────────────────────────────────────────

export type SignInResult = { status: 'pending' } | { status: 'signed_in'; user: User; emailChanged: boolean };

export const INVALID_LINK = () =>
  new HttpError(400, 'bad_request', 'This link is invalid, expired or already used. Request a new one.');

/**
 * Turn a consumed magic link into a session and set the cookie. Replaces any session the
 * browser already had, except when an email change is confirmed from the same account.
 */
export async function completeMagicLink(c: Context<AppEnv>, link: MagicLink): Promise<SignInResult> {
  const db = c.var.db;
  const current = c.var.session;

  if (link.purpose === 'email_change') {
    if (!link.userId) throw INVALID_LINK();
    let user: User | undefined;
    try {
      [user] = await db.update(users).set({ emailHash: link.emailHash }).where(eq(users.id, link.userId)).returning();
    } catch (e) {
      if (uniqueViolation(e) !== null) throw new HttpError(409, 'conflict', 'That email already belongs to another MITdle account');
      throw e;
    }
    if (!user) throw INVALID_LINK();
    if (current?.userId !== user.id) {
      if (current) await deleteSession(db, current.id);
      const { token, session } = await createSession(db, c, { userId: user.id });
      setSessionCookie(c, token);
      c.set('session', session);
    }
    c.set('user', user);
    return { status: 'signed_in', user, emailChanged: true };
  }

  const [existing] = await db.select().from(users).where(eq(users.emailHash, link.emailHash)).limit(1);
  if (current) await deleteSession(db, current.id);
  if (existing) {
    const { token, session } = await createSession(db, c, { userId: existing.id });
    setSessionCookie(c, token);
    c.set('session', session);
    c.set('user', existing);
    return { status: 'signed_in', user: existing, emailChanged: false };
  }
  const { token, session } = await createSession(db, c, {
    pendingEmailHash: link.emailHash,
    pendingInviteCode: link.inviteCode,
    pendingGuestClaim: null, // guest rolls never carry over to an account
  });
  setSessionCookie(c, token);
  c.set('session', session);
  c.set('user', null);
  return { status: 'pending' };
}

/** Case-insensitive equality the way citext compares. */
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
