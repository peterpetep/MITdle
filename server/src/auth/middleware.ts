// Session middleware. OWNER: agent A (auth). The lead ships these signatures so other
// agents can protect routes now; agent A fills in loadSession.
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../context';
import { HttpError, unauthorized } from '../lib/errors';

/**
 * Global: reads the `mitdle_session` cookie, sets c.var.session and c.var.user
 * (user stays null for a pending session), and rolls the expiry.
 * STUB: always signed out until agent A implements it.
 */
export const loadSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('session', null);
  c.set('user', null);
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
