// The user_badges table (§4) and the badge collection views (§8.2).
import { and, asc, eq, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { userBadges, type Roll, type User, type UserBadge } from '../db/schema';
import type { BadgeCollectionResponse, BadgeSetView, UserBadgeView } from '../types';
import { toUserRef } from '../lib/views';
import { badgeLevel } from './levels';
import { BADGE_SETS } from './sets';

type Db = DB | Tx;

/**
 * Upserts user_badges for one roll: earn_count + 1 per badge, first/last roll and times.
 * Call it inside the roll-creating transaction (POST /api/rolls).
 */
export async function recordRollBadges(db: Db, roll: Pick<Roll, 'id' | 'userId' | 'badges' | 'createdAt'>): Promise<void> {
  const ids = [...new Set(roll.badges)];
  if (!ids.length) return;
  await db
    .insert(userBadges)
    .values(
      ids.map((badgeId) => ({
        userId: roll.userId,
        badgeId,
        earnCount: 1,
        firstRollId: roll.id,
        lastRollId: roll.id,
        firstEarnedAt: roll.createdAt,
        lastEarnedAt: roll.createdAt,
      })),
    )
    .onConflictDoUpdate({
      target: [userBadges.userId, userBadges.badgeId],
      set: {
        earnCount: sql`${userBadges.earnCount} + 1`,
        lastRollId: sql`excluded.last_roll_id`,
        lastEarnedAt: sql`excluded.last_earned_at`,
      },
    });
}

/** Re-derives a user's user_badges rows from all their rolls (used by reconcile). */
export async function rebuildUserBadges(db: Db, userId: string): Promise<void> {
  await db.delete(userBadges).where(eq(userBadges.userId, userId));
  await db.execute(sql`
    INSERT INTO user_badges (user_id, badge_id, earn_count, first_roll_id, last_roll_id, first_earned_at, last_earned_at)
    SELECT ${userId}::uuid, b.badge_id, count(*)::int,
           (array_agg(b.id ORDER BY b.roll_number ASC))[1],
           (array_agg(b.id ORDER BY b.roll_number DESC))[1],
           min(b.created_at), max(b.created_at)
    FROM (
      SELECT DISTINCT r.id, r.roll_number, r.created_at, unnest(r.badges) AS badge_id
      FROM rolls r WHERE r.user_id = ${userId}::uuid
    ) b
    GROUP BY b.badge_id`);
}

export function toUserBadgeView(b: UserBadge): UserBadgeView {
  return {
    badgeId: b.badgeId,
    earnCount: b.earnCount,
    level: badgeLevel(b.earnCount),
    firstEarnedAt: b.firstEarnedAt.toISOString(),
    lastEarnedAt: b.lastEarnedAt.toISOString(),
    firstRollId: b.firstRollId,
  };
}

export async function userBadgeRows(db: Db, userId: string): Promise<UserBadge[]> {
  return db.select().from(userBadges).where(eq(userBadges.userId, userId)).orderBy(asc(userBadges.firstEarnedAt));
}

export async function userBadgeRow(db: Db, userId: string, badgeId: string): Promise<UserBadge | null> {
  const [row] = await db
    .select()
    .from(userBadges)
    .where(and(eq(userBadges.userId, userId), eq(userBadges.badgeId, badgeId)));
  return row ?? null;
}

export function setViews(earned: { has(id: string): boolean }): BadgeSetView[] {
  return BADGE_SETS.map((s) => {
    const n = s.badgeIds.filter((id) => earned.has(id)).length;
    return { id: s.id, name: s.name, emoji: s.emoji, badgeIds: [...s.badgeIds], earned: n, complete: n === s.badgeIds.length };
  });
}

/** GET /api/users/:name/badges and GET /api/user/badges. */
export async function loadCollection(db: Db, user: User): Promise<BadgeCollectionResponse> {
  const rows = await userBadgeRows(db, user.id);
  const earned = new Set(rows.map((r) => r.badgeId));
  return { user: toUserRef(user), badges: rows.map(toUserBadgeView), sets: setViews(earned) };
}
