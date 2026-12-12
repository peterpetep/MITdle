// Session middleware. OWNER: agent A (auth).
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../context';
import { HttpError, unauthorized } from '../lib/errors';
import { clearSessionCookie, findSession, readSessionToken, setSessionCookie, touchSession } from './session';

/**
 * Global: reads the `mitdle_session` cookie, sets c.var.session and c.var.user
 * (user stays null for a pending session), and rolls the expiry. Requests without the
 * cookie never touch the database.
 */
export const loadSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('session', null);
  c.set('user', null);
  const raw = c.req.header('cookie') ? readSessionToken(c) : null;
  if (raw) {
    const found = await findSession(c.var.db, raw);
    if (found) {
      c.set('session', found.session);
      c.set('user', found.user);
      if (await touchSession(c.var.db, c, found.session)) setSessionCookie(c, raw);
    } else {
      clearSessionCookie(c);
    }
  }
  await next();
};

/** 401 unless signed in with a full account (403 onboarding_required for pending sessions). */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.var.user) {
    if (c.var.session && !c.var.session.userId) {
      throw new HttpError(403, 'onboarding_required', 'Choose a display name first');
    }
    throw unauthorized();
  }
  await next();
};

/** For handlers after requireUser: the non-null user. */
export function currentUser(c: { var: AppEnv['Variables'] }) {
  const u = c.var.user;
  if (!u) throw unauthorized();
  return u;
}
