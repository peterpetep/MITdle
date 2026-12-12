// Notification rows → NotificationView, plus the push text the worker sends (§7.5).
import { inArray } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { rolls, users, type Notification, type Roll, type User } from '../db/schema';
import { achievementPushText } from '../achievements/views';
import type { NotificationData, NotificationType, NotificationView, PushPayload, RollView } from '../types';
import { toRollView, toUserRef } from './views';

type Db = DB | Tx;
type Recipient = Pick<User, 'id' | 'displayName'>;

const profilePath = (name: string) => `/u/${encodeURIComponent(name)}`;

/** Public data only (internal bookkeeping such as heart actor ids is dropped). */
function publicData(n: Notification): NotificationData[NotificationType] {
  if (n.type === 'heart_received') return { count: typeof n.data.count === 'number' ? n.data.count : 1 };
  return n.data as unknown as NotificationData[NotificationType];
}

export function notificationUrl(n: Notification, recipient: Recipient, actor: User | null, roll: RollView | null): string {
  switch (n.type) {
    case 'heart_received':
      return roll?.permalink ?? profilePath(recipient.displayName);
    case 'friend_request':
      return '/friends?tab=requests';
    case 'friend_accepted':
      return actor ? profilePath(actor.displayName) : '/friends';
    case 'achievement_unlocked':
      return `${profilePath(recipient.displayName)}/achievements`;
  }
}

async function loadRefs(db: Db, rows: Notification[]) {
  const rollIds = [...new Set(rows.flatMap((n) => (n.rollId ? [n.rollId] : [])))];
  const rollRows = rollIds.length ? await db.select().from(rolls).where(inArray(rolls.id, rollIds)) : [];
  const rollMap = new Map<string, Roll>(rollRows.map((r) => [r.id, r]));
  const userIds = [
    ...new Set([...rows.flatMap((n) => (n.actorId ? [n.actorId] : [])), ...rollRows.map((r) => r.userId)]),
  ];
  const userMap = new Map<string, User>();
  if (userIds.length) for (const u of await db.select().from(users).where(inArray(users.id, userIds))) userMap.set(u.id, u);
  return { rollMap, userMap };
}

export async function toNotificationViews(db: Db, rows: Notification[], recipient: Recipient): Promise<NotificationView[]> {
  if (rows.length === 0) return [];
  const { rollMap, userMap } = await loadRefs(db, rows);
  return rows.map((n) => {
    const actor = n.actorId ? (userMap.get(n.actorId) ?? null) : null;
    const r = n.rollId ? rollMap.get(n.rollId) : undefined;
    const owner = r ? userMap.get(r.userId) : undefined;
    const roll = r && owner ? toRollView(r, owner.displayName) : null;
    return {
      id: n.id,
      type: n.type,
      createdAt: n.createdAt.toISOString(),
      readAt: n.readAt ? n.readAt.toISOString() : null,
      actor: actor ? toUserRef(actor) : null,
      roll,
      data: publicData(n),
      url: notificationUrl(n, recipient, actor, roll),
    };
  });
}

/** One-line text for a notification, used by push and the bell. */
export function notificationText(v: Pick<NotificationView, 'type' | 'actor' | 'roll' | 'data'>): { title: string; body: string } {
  const who = v.actor?.displayName ?? 'Someone';
  switch (v.type) {
    case 'heart_received': {
      const count = (v.data as NotificationData['heart_received']).count ?? 1;
      const others = count > 1 ? ` and ${count - 1} other${count > 2 ? 's' : ''}` : '';
      return {
        title: `${who}${others} hearted your roll`,
        body: v.roll ? `${v.roll.classId} ${v.roll.title} · ${v.roll.ep.toLocaleString('en-US')} EP` : 'Your daily roll',
      };
    }
    case 'friend_request':
      return { title: `${who} sent you a friend request`, body: 'Open MITdle to accept or decline.' };
    case 'friend_accepted':
      return { title: `${who} accepted your friend request`, body: "You'll see each other's rolls in your feeds." };
    case 'achievement_unlocked':
      return achievementPushText(v.data as NotificationData['achievement_unlocked']);
  }
}

export function toPushPayload(v: NotificationView): PushPayload {
  const { title, body } = notificationText(v);
  // Same tag for repeat hearts on one roll, so the OS replaces instead of stacking.
  const tag = v.type === 'heart_received' && v.roll ? `heart:${v.roll.id}` : `${v.type}:${v.id}`;
  return { title, body, url: v.url, tag };
}
