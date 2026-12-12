// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET         /activity/:rollId         → RollActivity
//   POST|DELETE /activity/:rollId/hearts  → HeartResponse
import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { hearts, rolls } from '../db/schema';
import { currentUser, requireUser } from '../auth/middleware';
import { notFound } from '../lib/errors';
import { heartCount, rollActivity } from '../lib/hearts';
import { notifyHeart } from '../lib/notify';
import { hit, RATE_LIMITS } from '../lib/rateLimit';
import type { HeartResponse, RollActivity } from '../types';

const routes = new Hono<AppEnv>();

const uuid = z.uuid();
const rollIdParam = (raw: string): string => {
  const r = uuid.safeParse(raw);
  if (!r.success) throw notFound('No such roll');
  return r.data;
};

routes.get('/activity/:rollId', async (c) => {
  const a = await rollActivity(c.var.db, rollIdParam(c.req.param('rollId')), c.var.user?.id ?? null);
  if (!a) throw notFound('No such roll');
  return c.json<RollActivity>(a);
});

routes.on(['POST', 'DELETE'], '/activity/:rollId/hearts', requireUser, async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const rollId = rollIdParam(c.req.param('rollId'));
  hit(`hearts:${me.id}`, RATE_LIMITS.hearts.limit, RATE_LIMITS.hearts.windowMs);

  const [roll] = await db.select({ id: rolls.id, userId: rolls.userId }).from(rolls).where(eq(rolls.id, rollId)).limit(1);
  if (!roll) throw notFound('No such roll');

  if (c.req.method === 'POST') {
    const inserted = await db
      .insert(hearts)
      .values({ rollId, userId: me.id })
      .onConflictDoNothing()
      .returning({ rollId: hearts.rollId });
    if (inserted.length) await notifyHeart(db, { ownerId: roll.userId, actorId: me.id, rollId });
  } else {
    await db.delete(hearts).where(and(eq(hearts.rollId, rollId), eq(hearts.userId, me.id)));
  }
  return c.json<HeartResponse>(await heartCount(db, rollId, me.id));
});

export default routes;
