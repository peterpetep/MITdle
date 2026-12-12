// Friend-graph helpers shared by the social routes (§7.1).
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { friendRequests, friendships } from '../db/schema';
import type { Relationship } from '../types';

type Db = DB | Tx;

export async function friendIds(db: Db, userId: string): Promise<string[]> {
  const rows = await db.select({ id: friendships.friendId }).from(friendships).where(eq(friendships.userId, userId));
  return rows.map((r) => r.id);
}

export async function friendCount(db: Db, userId: string): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(friendships)
    .where(eq(friendships.userId, userId));
  return r?.n ?? 0;
}

export async function areFriends(db: Db, a: string, b: string): Promise<boolean> {
  const [r] = await db
    .select({ x: friendships.userId })
    .from(friendships)
    .where(and(eq(friendships.userId, a), eq(friendships.friendId, b)))
    .limit(1);
  return !!r;
}

/** How `viewerId` relates to each of `otherIds`. */
export async function relationships(db: Db, viewerId: string, otherIds: string[]): Promise<Map<string, Relationship>> {
  const out = new Map<string, Relationship>();
  if (otherIds.length === 0) return out;
  for (const id of otherIds) out.set(id, id === viewerId ? 'self' : 'none');
  const pending = await db
    .select({ fromId: friendRequests.fromId, toId: friendRequests.toId })
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.status, 'pending'),
        or(
          and(eq(friendRequests.fromId, viewerId), inArray(friendRequests.toId, otherIds)),
          and(eq(friendRequests.toId, viewerId), inArray(friendRequests.fromId, otherIds)),
        ),
      ),
    );
  for (const p of pending) {
    if (p.fromId === viewerId) out.set(p.toId, 'outgoing');
    else out.set(p.fromId, 'incoming');
  }
  const friends = await db
    .select({ id: friendships.friendId })
    .from(friendships)
    .where(and(eq(friendships.userId, viewerId), inArray(friendships.friendId, otherIds)));
  for (const f of friends) out.set(f.id, 'friend');
  return out;
}

export async function relationship(db: Db, viewerId: string | null, otherId: string): Promise<Relationship> {
  if (!viewerId) return 'none';
  return (await relationships(db, viewerId, [otherId])).get(otherId) ?? 'none';
}
