// Notification inserts (§7.5). Every notification goes through here so a push job is
// queued for it. OWNER: agent C; agent D uses it for achievement_unlocked.
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { env } from '../env';
import { notifications } from '../db/schema';
import type { NotificationData, NotificationType } from '../types';
import { enqueue, JOBS } from './jobs';

type Db = DB | Tx;

export interface NotifyInput<T extends NotificationType = NotificationType> {
  userId: string;
  type: T;
  actorId?: string | null;
  rollId?: string | null;
  data: NotificationData[T];
}

type Enqueuer = (notificationId: string) => Promise<unknown>;

const defaultEnqueuer: Enqueuer = async (id) => {
  // Tests have no pg-boss; they install their own enqueuer with setPushEnqueuer.
  if (env.NODE_ENV === 'test') return;
  await enqueue(JOBS.notifyPush, { notificationId: id });
};
let enqueuer: Enqueuer = defaultEnqueuer;

/** Test hook: capture or suppress push jobs. Pass null to restore the default. */
export function setPushEnqueuer(fn: Enqueuer | null): void {
  enqueuer = fn ?? defaultEnqueuer;
}

/** Queue the push job for a notification. Never throws (push is best-effort). */
export async function queuePush(notificationId: string): Promise<void> {
  try {
    await enqueuer(notificationId);
  } catch (e) {
    console.error('[notify] could not queue push', e);
  }
}

/**
 * Inserts a notification. Inside a transaction, call `flush()` after commit to queue
 * its push; or use `notify()` outside one.
 */
export async function createNotification<T extends NotificationType>(db: Db, input: NotifyInput<T>) {
  const [row] = await db
    .insert(notifications)
    .values({
      userId: input.userId,
      type: input.type,
      actorId: input.actorId ?? null,
      rollId: input.rollId ?? null,
      data: input.data as Record<string, unknown>,
    })
    .returning({ id: notifications.id });
  return { id: row.id, flush: () => queuePush(row.id) };
}

/** Insert + queue push. Use outside transactions. */
export async function notify<T extends NotificationType>(db: DB, input: NotifyInput<T>): Promise<string> {
  const n = await createNotification(db, input);
  await n.flush();
  return n.id;
}

export const HEART_COLLAPSE_MS = 60 * 60_000;

/**
 * heart_received, collapsed per roll per hour (§7.3): a second heart on the same roll
 * within the hour bumps the existing notification's count and marks it unread instead
 * of adding a new one (and sends no new push). The same actor re-hearting within the
 * hour changes nothing. Returns the new notification id when one was created.
 */
export async function notifyHeart(db: DB, opts: { ownerId: string; actorId: string; rollId: string }): Promise<string | null> {
  if (opts.ownerId === opts.actorId) return null;
  const since = new Date(Date.now() - HEART_COLLAPSE_MS);
  const [recent] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, opts.ownerId),
        eq(notifications.type, 'heart_received'),
        eq(notifications.rollId, opts.rollId),
        gt(notifications.createdAt, since),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(1);
  if (recent) {
    const actors = (recent.data.actors as string[] | undefined) ?? (recent.actorId ? [recent.actorId] : []);
    if (actors.includes(opts.actorId)) return null;
    await db
      .update(notifications)
      .set({
        actorId: opts.actorId,
        readAt: null,
        data: sql`${notifications.data} || ${JSON.stringify({
          count: actors.length + 1,
          actors: [...actors, opts.actorId],
        })}::jsonb`,
      })
      .where(eq(notifications.id, recent.id));
    return null;
  }
  return notify(db, {
    userId: opts.ownerId,
    type: 'heart_received',
    actorId: opts.actorId,
    rollId: opts.rollId,
    data: { count: 1, actors: [opts.actorId] } as NotificationData['heart_received'],
  });
}

/** Unread count for the bell. */
export async function unreadCount(db: Db, userId: string): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
}
