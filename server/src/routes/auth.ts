// OWNER: agent A (auth). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST   /auth                 AuthStartRequest → OkResponse
//   POST   /auth/hash-sign-in    HashSignInRequest → AuthCompleteResponse
//   GET    /auth/session         → SessionResponse
//   DELETE /auth                 → OkResponse
//   (GET /auth/callback?token= fallback lives in authPages below, mounted at /)
import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { pushSubscriptions } from '../db/schema';
import { env } from '../env';
import { HttpError, readJson } from '../lib/errors';
import { hit, RATE_LIMITS } from '../lib/rateLimit';
import { clientIp } from '../lib/clientInfo';
import { emailHash, ipHash } from '../auth/hash';
import { consumeMagicLink, createMagicLink, sendMagicLink } from '../auth/magicLink';
import { clearSessionCookie, deleteSession } from '../auth/session';
import { completeMagicLink, INVALID_LINK, normalizeFriendCode, toMe } from '../auth/account';
import type { AuthCompleteResponse, OkResponse, SessionResponse } from '../types';

const routes = new Hono<AppEnv>();

export const emailSchema = z.string().trim().max(254).pipe(z.email({ message: 'Enter a valid email address' }));

const AuthStart = z.object({
  email: emailSchema,
  inviteCode: z.string().max(32).optional(),
  guestClaim: z.string().max(1024).optional(),
});

/** Per-IP and per-email limits for anything that sends a magic link (§5). */
export function limitMagicLinkSends(c: Parameters<typeof clientIp>[0], eh: Buffer): void {
  hit(`auth:ip:${ipHash(clientIp(c)).toString('hex')}`, RATE_LIMITS.authPerIp.limit, RATE_LIMITS.authPerIp.windowMs);
  hit(`auth:email:${eh.toString('hex')}`, RATE_LIMITS.authPerEmail.limit, RATE_LIMITS.authPerEmail.windowMs);
}

routes.post('/auth', async (c) => {
  const body = await readJson(c, AuthStart);
  const eh = emailHash(body.email);
  limitMagicLinkSends(c, eh);
  const token = await createMagicLink(c.var.db, {
    emailHash: eh,
    purpose: 'sign_in',
    // A malformed invite code is dropped rather than refused, so it can't block sign-in.
    inviteCode: normalizeFriendCode(body.inviteCode),
    guestClaim: env.GUEST_ROLL_CLAIMING_ENABLED ? (body.guestClaim ?? null) : null,
  });
  try {
    await sendMagicLink(body.email, 'sign_in', token);
  } catch (e) {
    console.error('[auth] magic link email failed:', (e as Error).message);
    throw new HttpError(502, 'internal', "Couldn't send the email. Try again in a minute.");
  }
  return c.json<OkResponse>({ ok: true });
});

routes.post('/auth/hash-sign-in', async (c) => {
  const { token } = await readJson(c, z.object({ token: z.string().max(128) }));
  const link = await consumeMagicLink(c.var.db, token);
  if (!link) throw INVALID_LINK();
  const r = await completeMagicLink(c, link);
  const body: AuthCompleteResponse =
    r.status === 'pending' ? r : { status: 'signed_in', user: toMe(r.user), emailChanged: r.emailChanged };
  return c.json(body);
});

routes.get('/auth/session', (c) => {
  const { user, session } = c.var;
  let body: SessionResponse;
  if (user) body = { status: 'signed_in', user: toMe(user) };
  else if (session) body = { status: 'pending', inviteCode: session.pendingInviteCode };
  else body = { status: 'signed_out' };
  return c.json(body);
});

routes.delete('/auth', async (c) => {
  // Optional `{ endpoint }`: this device's push subscription, removed along with the session.
  const raw: unknown = await c.req.json().catch(() => ({}));
  const endpoint = z.object({ endpoint: z.string().max(2048).optional() }).safeParse(raw).data?.endpoint;
  const { session, user } = c.var;
  if (user && endpoint) {
    await c.var.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, user.id)));
  }
  if (session) await deleteSession(c.var.db, session.id);
  clearSessionCookie(c);
  return c.json<OkResponse>({ ok: true });
});

export default routes;

/** Non-/api auth pages, mounted at the site root: GET /auth/callback?token= (server fallback). */
export const authPages = new Hono<AppEnv>();

authPages.get('/auth/callback', async (c, next) => {
  const token = c.req.query('token');
  // No query token: the client page reads it from location.hash (the primary path).
  if (!token) return next();
  const link = await consumeMagicLink(c.var.db, token);
  if (!link) return c.redirect('/auth/callback?error=invalid', 302);
  try {
    const r = await completeMagicLink(c, link);
    if (r.status === 'pending') return c.redirect('/welcome', 302);
    return c.redirect(r.emailChanged ? '/settings?emailChanged=1' : '/', 302);
  } catch (e) {
    if (e instanceof HttpError && e.status === 409) return c.redirect('/auth/callback?error=email_taken', 302);
    throw e;
  }
});
