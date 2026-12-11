// OWNER: agent B (rolls). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST /rolls        {} → 201 RollCreateResponse | 409 already_rolled + AlreadyRolledExtra
//   POST /rolls/guest  {} → GuestRollResponse (404 unless GUEST_ROLL_CLAIMING_ENABLED)
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { currentUser, requireUser } from '../auth/middleware';
import { env } from '../env';
import { notFound } from '../lib/errors';
import { RATE_LIMITS, rateLimit } from '../lib/rateLimit';
import { toRollView } from '../lib/views';
import { clearLeaderboardCache } from './leaderboard';
import { createDailyRoll, guestRoll, userRollTotals } from '../game/roll';
import type { GuestRollResponse, RollCreateResponse } from '../types';

const routes = new Hono<AppEnv>();

routes.post('/rolls', requireUser, rateLimit('rolls', RATE_LIMITS.rolls, (c) => c.var.user?.id ?? null), async (c) => {
  const user = currentUser(c);
  const roll = await createDailyRoll(c.var.db, user);
  clearLeaderboardCache(c.var.db);
  const { lifetimeEp } = await userRollTotals(c.var.db, user.id);
  const view = toRollView(roll, user.displayName);
  const body: RollCreateResponse = { roll: view, lifetimeEp, rollNumber: roll.rollNumber, permalink: view.permalink };
  return c.json(body, 201);
});

const clientKey = (c: { req: { header(n: string): string | undefined } }) =>
  c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'local';

routes.post('/rolls/guest', rateLimit('rolls:guest', RATE_LIMITS.rolls, clientKey), (c) => {
  if (!env.GUEST_ROLL_CLAIMING_ENABLED) throw notFound('Guest roll claiming is disabled');
  const body: GuestRollResponse = guestRoll();
  return c.json(body);
});

export default routes;
