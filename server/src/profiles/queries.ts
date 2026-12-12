// Read helpers for public profiles (§8.1). OWNER: agent D.
import { and, count, desc, eq, isNull, or, sql, sum, type SQL } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { friendRequests, friendships, hearts, rolls, users, type Roll, type User } from '../db/schema';
import { decodeCursor, pageOf } from '../lib/cursor';
import { notFound } from '../lib/errors';
import { toRollView, toUserRef } from '../lib/views';
import type { CalendarDay, Page, Relationship, RollActivity, RollView, Tier } from '../types';
import { LIMITS } from '../types';

type Db = DB | Tx;

export const ROLLS_PAGE_SIZE = LIMITS.FEED_PAGE_SIZE;

export async function userByName(db: Db, name: string): Promise<User> {
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.displayName, name), isNull(users.deletedAt)));
  if (!u) throw notFound('No such user');
  return u;
}

export async function rollTotals(db: Db, userId: string): Promise<{ lifetimeEp: number; rollCount: number }> {
  const [r] = await db
    .select({ ep: sum(rolls.ep).mapWith(Number), n: count() })
    .from(rolls)
    .where(eq(rolls.userId, userId));
  return { lifetimeEp: r?.ep ?? 0, rollCount: r?.n ?? 0 };
}

export async function relationship(db: Db, viewerId: string | null | undefined, otherId: string): Promise<Relationship> {
  if (!viewerId) return 'none';
  if (viewerId === otherId) return 'self';
  const [f] = await db
    .select({ x: friendships.userId })
    .from(friendships)
    .where(and(eq(friendships.userId, viewerId), eq(friendships.friendId, otherId)));
  if (f) return 'friend';
  const [r] = await db
    .select({ fromId: friendRequests.fromId })
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.status, 'pending'),
        or(
          and(eq(friendRequests.fromId, viewerId), eq(friendRequests.toId, otherId)),
          and(eq(friendRequests.fromId, otherId), eq(friendRequests.toId, viewerId)),
        ),
      ),
    );
  if (!r) return 'none';
  return r.fromId === viewerId ? 'outgoing' : 'incoming';
}

/** A keyset page of a user's rolls, newest first, optionally filtered. */
export async function rollPage(
  db: Db,
  owner: Pick<User, 'id' | 'displayName'>,
  cursor: string | undefined,
  filter?: SQL,
  limit: number = ROLLS_PAGE_SIZE,
): Promise<Page<RollView>> {
  const k = decodeCursor(cursor);
  const rows = await db
    .select()
    .from(rolls)
    .where(
      and(
        eq(rolls.userId, owner.id),
        filter,
        k ? sql`(${rolls.createdAt}, ${rolls.id}) < (${k.createdAt.toISOString()}::timestamptz, ${k.id}::uuid)` : undefined,
      ),
    )
    .orderBy(desc(rolls.createdAt), desc(rolls.id))
    .limit(limit + 1);
  return pageOf(rows, limit, (r: Roll) => toRollView(r, owner.displayName));
}

/** Rolls that earned `badgeId`. */
export const hasBadge = (badgeId: string) => sql`${rolls.badges} @> ARRAY[${badgeId}]::text[]`;

export async function calendar(db: Db, userId: string, year: string): Promise<CalendarDay[]> {
  const rows = await db
    .select({ day: rolls.day, tier: rolls.tier, ep: rolls.ep, rollNumber: rolls.rollNumber })
    .from(rolls)
    .where(and(eq(rolls.userId, userId), sql`${rolls.day} BETWEEN ${`${year}-01-01`}::date AND ${`${year}-12-31`}::date`))
    .orderBy(rolls.day);
  return rows.map((r) => ({ ...r, tier: r.tier as Tier }));
}

export async function rollByNumber(db: Db, userId: string, n: number): Promise<Roll> {
  const [r] = await db
    .select()
    .from(rolls)
    .where(and(eq(rolls.userId, userId), eq(rolls.rollNumber, n)));
  if (!r) throw notFound('No such roll');
  return r;
}

export async function toRollActivity(db: Db, roll: Roll, owner: User, viewerId: string | null | undefined): Promise<RollActivity> {
  const [h] = await db
    .select({
      n: count(),
      mine: viewerId ? sql<boolean>`bool_or(${hearts.userId} = ${viewerId}::uuid)` : sql<boolean>`false`,
    })
    .from(hearts)
    .where(eq(hearts.rollId, roll.id));
  return { ...toRollView(roll, owner.displayName), user: toUserRef(owner), heartCount: h?.n ?? 0, hasHearted: !!h?.mine };
}

