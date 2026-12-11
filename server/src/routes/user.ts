// OWNER: agent A (account parts) + agent D (badges/achievements/favorites). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST   /user/profile          CreateProfileRequest → MeResponse        (A)
//   PUT    /user/profile          UpdateProfileRequest → MeResponse        (A: displayName, pushEnabled; D: featured, title)
//   GET    /user/display-name?name=  → DisplayNameCheckResponse        (A)
//   POST   /user/email-change     EmailChangeRequest → OkResponse          (A)
//   DELETE /user                  DeleteAccountRequest → OkResponse        (A)
//   GET    /user/me               → MeResponse                             (A)
//   GET|PUT /user/favorite-badges FavoriteBadgesBody                       (D)
//   GET    /user/badges           → BadgeCollectionResponse                (D)
//   GET    /user/achievements     → AchievementsResponse                   (D)
//   GET    /user/rolls?cursor=    → Page<RollView>                         (B)
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { sessions, users, type User } from '../db/schema';
import { env } from '../env';
import { HttpError, readJson, readQuery, unauthorized } from '../lib/errors';
import { enqueue, JOBS } from '../lib/jobs';
import { currentUser, requireUser } from '../auth/middleware';
import { clearSessionCookie } from '../auth/session';
import { emailHash } from '../auth/hash';
import { createMagicLink, sendMagicLink } from '../auth/magicLink';
import { claimGuestRoll } from '../auth/guestClaim';
import {
  checkDisplayName,
  displayNameProblem,
  nameError,
  newFriendCode,
  sameName,
  toMe,
  uniqueViolation,
} from '../auth/account';
import { applyShowcase } from '../achievements/showcase';
import { emailSchema, limitMagicLinkSends } from './auth';
import type { DisplayNameCheckResponse, MeResponse, OkResponse } from '../types';

const routes = new Hono<AppEnv>();

const displayName = z.string().trim().max(64);

// ── Onboarding ─────────────────────────────────────────────────────────────

routes.post('/user/profile', async (c) => {
  const { session, user } = c.var;
  if (user) throw new HttpError(409, 'conflict', 'You already have an account');
  if (!session?.pendingEmailHash) throw unauthorized('Open the sign-in link from your email first');
  const body = await readJson(c, z.object({ displayName }));

  const problem = await checkDisplayName(c.var.db, body.displayName);
  if (problem) throw nameError(problem);

  let created: User | undefined;
  let inviterId: string | null = null;
  for (let attempt = 0; !created; attempt++) {
    try {
      created = await c.var.db.transaction(async (tx) => {
        let invitedBy: string | null = null;
        if (session.pendingInviteCode) {
          const [inviter] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.friendCode, session.pendingInviteCode))
            .limit(1);
          invitedBy = inviter?.id ?? null;
        }
        const [u] = await tx
          .insert(users)
          .values({
            displayName: body.displayName,
            emailHash: session.pendingEmailHash!,
            friendCode: newFriendCode(),
            invitedBy,
          })
          .returning();
        await tx
          .update(sessions)
          .set({ userId: u.id, pendingEmailHash: null, pendingInviteCode: null, pendingGuestClaim: null })
          .where(eq(sessions.id, session.id));
        if (env.GUEST_ROLL_CLAIMING_ENABLED && session.pendingGuestClaim) {
          await claimGuestRoll(tx, u.id, session.pendingGuestClaim);
        }
        inviterId = invitedBy;
        return u;
      });
    } catch (e) {
      const which = uniqueViolation(e);
      if (which === null) throw e;
      if (which.includes('display_name')) throw nameError('taken');
      if (which.includes('email_hash')) throw new HttpError(409, 'conflict', 'This email already has an account. Sign in again.');
      if (which.includes('friend_code') && attempt < 5) continue; // 1 in 8.5e11; just retry
      throw e;
    }
  }

  if (inviterId) {
    enqueue(JOBS.achievementsProcess, { userId: inviterId, reason: 'signup' }).catch((e) =>
      console.error('[user] plus-one enqueue failed:', (e as Error).message),
    );
  }
  return c.json<MeResponse>({ user: toMe(created) });
});

routes.get('/user/display-name', async (c) => {
  const { name } = readQuery(c, z.object({ name: z.string().max(64).default('') }));
  const reason = await checkDisplayName(c.var.db, name.trim(), c.var.user?.id);
  return c.json<DisplayNameCheckResponse>(reason ? { available: false, reason } : { available: true });
});

// ── Signed-in account ──────────────────────────────────────────────────────

routes.get('/user/me', requireUser, (c) => c.json<MeResponse>({ user: toMe(currentUser(c)) }));

const UpdateProfile = z.object({
  displayName: displayName.optional(),
  pushEnabled: z.boolean().optional(),
  // Agent D validates these in applyShowcase.
  featured: z.array(z.string().max(64)).max(16).optional(),
  title: z.string().max(80).nullable().optional(),
});

routes.put('/user/profile', requireUser, async (c) => {
  const me = currentUser(c);
  const body = await readJson(c, UpdateProfile);
  const patch: Partial<Pick<User, 'displayName' | 'pushEnabled' | 'featuredAchievements' | 'titleAward'>> = {};

  if (body.displayName !== undefined && body.displayName !== me.displayName) {
    // Re-casing your own name is allowed; anything else must be free.
    const problem = sameName(body.displayName, me.displayName)
      ? displayNameProblem(body.displayName)
      : await checkDisplayName(c.var.db, body.displayName, me.id);
    if (problem) throw nameError(problem);
    patch.displayName = body.displayName;
  }
  if (body.pushEnabled !== undefined) patch.pushEnabled = body.pushEnabled;

  let updated: User = me;
  try {
    updated = await c.var.db.transaction(async (tx) => {
      if (body.featured !== undefined || body.title !== undefined) {
        Object.assign(patch, await applyShowcase(tx, me, { featured: body.featured, title: body.title }));
      }
      if (!Object.keys(patch).length) return me;
      const [u] = await tx.update(users).set(patch).where(eq(users.id, me.id)).returning();
      return u;
    });
  } catch (e) {
    if (uniqueViolation(e)?.includes('display_name')) throw nameError('taken');
    throw e;
  }
  return c.json<MeResponse>({ user: toMe(updated) });
});

routes.post('/user/email-change', requireUser, async (c) => {
  const me = currentUser(c);
  const { newEmail } = await readJson(c, z.object({ newEmail: emailSchema }));
  const eh = emailHash(newEmail);
  if (eh.equals(me.emailHash)) throw new HttpError(400, 'validation', "That's already your email");
  limitMagicLinkSends(c, eh);
  // Whether the address is taken is checked when the link is opened, so this response
  // never reveals if another account uses it.
  const token = await createMagicLink(c.var.db, { emailHash: eh, purpose: 'email_change', userId: me.id });
  try {
    await sendMagicLink(newEmail, 'email_change', token);
  } catch (e) {
    console.error('[user] email-change email failed:', (e as Error).message);
    throw new HttpError(502, 'internal', "Couldn't send the email. Try again in a minute.");
  }
  return c.json<OkResponse>({ ok: true });
});

routes.delete('/user', requireUser, async (c) => {
  const me = currentUser(c);
  const { confirmDisplayName } = await readJson(c, z.object({ confirmDisplayName: z.string().trim().max(64) }));
  if (!sameName(confirmDisplayName, me.displayName)) {
    throw new HttpError(400, 'validation', 'Type your display name exactly to confirm');
  }
  // Every table that references users cascades (§4), so this removes everything they own.
  await c.var.db.delete(users).where(eq(users.id, me.id));
  clearSessionCookie(c);
  c.set('user', null);
  c.set('session', null);
  return c.json<OkResponse>({ ok: true });
});

export default routes;
