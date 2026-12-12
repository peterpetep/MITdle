// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST   /push-subscriptions  PushSubscribeRequest → OkResponse
//   DELETE /push-subscriptions  PushUnsubscribeRequest → OkResponse
import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { pushSubscriptions } from '../db/schema';
import { currentUser, requireUser } from '../auth/middleware';
import { readJson } from '../lib/errors';
import type { OkResponse } from '../types';

const routes = new Hono<AppEnv>();
routes.use('/push-subscriptions', requireUser);

const endpoint = z
  .url({ protocol: /^https$/ })
  .max(2048);
const b64url = z.string().min(8).max(512).regex(/^[A-Za-z0-9_\-=+/]+$/);

const subscribeSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: b64url, auth: b64url }),
});

routes.post('/push-subscriptions', async (c) => {
  const me = currentUser(c);
  const body = await readJson(c, subscribeSchema);
  // An endpoint belongs to one browser; if someone else signed in there before, it's yours now.
  await c.var.db
    .insert(pushSubscriptions)
    .values({ endpoint: body.endpoint, userId: me.id, p256dh: body.keys.p256dh, auth: body.keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId: me.id, p256dh: body.keys.p256dh, auth: body.keys.auth, createdAt: new Date() },
    });
  return c.json<OkResponse>({ ok: true });
});

routes.delete('/push-subscriptions', async (c) => {
  const me = currentUser(c);
  const body = await readJson(c, z.object({ endpoint: z.string().max(2048) }));
  await c.var.db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, body.endpoint), eq(pushSubscriptions.userId, me.id)));
  return c.json<OkResponse>({ ok: true });
});

export default routes;
