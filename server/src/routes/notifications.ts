// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET  /notifications?limit=10        → NotificationsResponse
//   GET  /notifications?count_only=true → UnreadCountResponse
//   POST /notifications/read           MarkReadRequest → UnreadCountResponse
import { Hono } from 'hono';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { notifications } from '../db/schema';
import { currentUser, requireUser } from '../auth/middleware';
import { readJson, readQuery } from '../lib/errors';
import { toNotificationViews } from '../lib/notificationViews';
import { unreadCount } from '../lib/notify';
import type { NotificationsResponse, UnreadCountResponse } from '../types';

const routes = new Hono<AppEnv>();
routes.use('/notifications', requireUser);
routes.use('/notifications/*', requireUser);

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  count_only: z.string().optional(),
});

routes.get('/notifications', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const q = readQuery(c, listQuery);
  if (q.count_only === 'true' || q.count_only === '1') {
    return c.json<UnreadCountResponse>({ unread: await unreadCount(db, me.id) });
  }
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, me.id))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(q.limit);
  const [items, unread] = await Promise.all([toNotificationViews(db, rows, me), unreadCount(db, me.id)]);
  return c.json<NotificationsResponse>({ items, unread });
});

const markSchema = z.object({ ids: z.array(z.uuid()).max(200).optional() });

routes.post('/notifications/read', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const { ids } = await readJson(c, markSchema);
  const mine = and(eq(notifications.userId, me.id), isNull(notifications.readAt));
  if (!ids) await db.update(notifications).set({ readAt: new Date() }).where(mine);
  else if (ids.length) await db.update(notifications).set({ readAt: new Date() }).where(and(mine, inArray(notifications.id, ids)));
  return c.json<UnreadCountResponse>({ unread: await unreadCount(db, me.id) });
});

export default routes;
