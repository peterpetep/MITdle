// OWNER: agent B (rolls). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST /rolls        {} → 201 RollCreateResponse | 409 already_rolled + AlreadyRolledExtra
//   POST /rolls/guest  {} → always 404: guest rolls are never saved or claimed (owner's decision)
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { currentUser, requireUser } from '../auth/middleware';
import { notFound } from '../lib/errors';
import { RATE_LIMITS, rateLimit } from '../lib/rateLimit';
import { toRollView } from '../lib/views';
import { clearLeaderboardCache } from './leaderboard';
import { createDailyRoll, userRollTotals } from '../game/roll';
import type { RollCreateResponse } from '../types';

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

routes.post('/rolls/guest', () => {
  throw notFound('Guest rolls are not saved');
});

export default routes;
