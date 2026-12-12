// Roll → RollActivity hydration (roll + owner + heart state), shared by every route that
// shows someone's roll: home, stats, leaderboards, feed, permalinks.
import { eq, inArray, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { rolls, users } from '../db/schema';
import type { RollActivity } from '../types';
import { toRollView, toUserRef } from './views';

/** RollActivity for each id that exists, keyed by roll id. `viewerId` null → hasHearted false. */
export async function loadRollActivities(
  db: DB | Tx,
  rollIds: readonly string[],
  viewerId: string | null,
): Promise<Map<string, RollActivity>> {
  const out = new Map<string, RollActivity>();
  const ids = [...new Set(rollIds)];
  if (!ids.length) return out;
  const rows = await db
    .select({
      roll: rolls,
      user: { id: users.id, displayName: users.displayName, titleAward: users.titleAward, favoriteBadges: users.favoriteBadges },
      heartCount: sql<number>`(select count(*)::int from hearts h where h.roll_id = ${rolls.id})`,
      hasHearted: viewerId
        ? sql<boolean>`exists(select 1 from hearts h where h.roll_id = ${rolls.id} and h.user_id = ${viewerId})`
        : sql<boolean>`false`,
    })
    .from(rolls)
    .innerJoin(users, eq(users.id, rolls.userId))
    .where(inArray(rolls.id, ids));
  for (const r of rows) {
    out.set(r.roll.id, {
      ...toRollView(r.roll, r.user.displayName),
      user: toUserRef(r.user),
      heartCount: Number(r.heartCount),
      hasHearted: !!r.hasHearted,
    });
  }
  return out;
}

export async function loadRollActivity(db: DB | Tx, rollId: string, viewerId: string | null): Promise<RollActivity | null> {
  return (await loadRollActivities(db, [rollId], viewerId)).get(rollId) ?? null;
}
