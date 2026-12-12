// Web Push delivery for the worker's notify.push job (§7.5). VAPID keys come from env;
// without them push is a no-op. Subscriptions that answer 404/410 are deleted.
import { eq, inArray } from 'drizzle-orm';
// web-push 4 is ESM with named exports only: a default import crashes the bundled worker.
import { sendNotification, WebPushError } from 'web-push';
import type { DB } from '../db/client';
import { env } from '../env';
import { notifications, pushSubscriptions, users } from '../db/schema';
import type { PushPayload } from '../types';
import { toNotificationViews, toPushPayload } from './notificationViews';

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Sends one push; resolves to the HTTP status (or throws WebPushError). Swappable for tests. */
export type PushSender = (target: PushTarget, payload: PushPayload) => Promise<number>;

export const vapidConfigured = () => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

export const webPushSender: PushSender = async (target, payload) => {
  const res = await sendNotification(target, JSON.stringify(payload), {
    vapidDetails: { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
    TTL: 24 * 3600,
    urgency: 'normal',
    // Topic must be ≤32 URL-safe chars; it lets the push service collapse repeats.
    topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined,
  });
  return res.statusCode;
};

export interface PushResult {
  sent: number;
  removed: number;
  failed: number;
  skipped?: 'no_vapid' | 'missing' | 'read' | 'disabled' | 'no_subscriptions';
}

function statusOf(e: unknown): number | null {
  if (e instanceof WebPushError) return e.statusCode;
  const s = (e as { statusCode?: unknown })?.statusCode;
  return typeof s === 'number' ? s : null;
}

/** Delivers a notification to every push subscription of its recipient. */
export async function sendNotificationPush(
  db: DB,
  notificationId: string,
  opts: { sender?: PushSender; force?: boolean } = {},
): Promise<PushResult> {
  const result: PushResult = { sent: 0, removed: 0, failed: 0 };
  const sender = opts.sender ?? webPushSender;
  if (!opts.sender && !vapidConfigured()) return { ...result, skipped: 'no_vapid' };

  const [row] = await db
    .select({ n: notifications, user: users })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.userId))
    .where(eq(notifications.id, notificationId))
    .limit(1);
  if (!row) return { ...result, skipped: 'missing' };
  // Already seen in the app (e.g. a request accepted before the job ran): don't buzz.
  if (row.n.readAt && !opts.force) return { ...result, skipped: 'read' };
  if (!row.user.pushEnabled) return { ...result, skipped: 'disabled' };

  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, row.user.id));
  if (subs.length === 0) return { ...result, skipped: 'no_subscriptions' };

  const [view] = await toNotificationViews(db, [row.n], row.user);
  const payload = toPushPayload(view);
  const dead: string[] = [];
  const ok: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sender({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        ok.push(s.endpoint);
      } catch (e) {
        const status = statusOf(e);
        if (status === 404 || status === 410) dead.push(s.endpoint);
        else {
          result.failed++;
          console.error(`[push] ${status ?? 'error'} for subscription of ${row.user.id}`, (e as Error).message);
        }
      }
    }),
  );
  if (dead.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, dead));
  if (ok.length) await db.update(pushSubscriptions).set({ lastOkAt: new Date() }).where(inArray(pushSubscriptions.endpoint, ok));
  result.sent = ok.length;
  result.removed = dead.length;
  return result;
}
