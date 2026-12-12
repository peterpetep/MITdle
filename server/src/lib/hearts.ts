// Heart counts and RollActivity hydration (§7.3). Agent B is adding lib/activity.ts with
// the same job (loadRollActivities); once it lands, routes should switch to it.
import { eq, inArray, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { hearts, rolls, users, type Roll, type User } from '../db/schema';
import type { RollActivity } from '../types';
import { toRollView, toUserRef } from './views';

type Db = DB | Tx;

/** Heart counts per roll id, plus which of them `viewerId` hearted. */
export async function heartState(db: Db, rollIds: string[], viewerId: string | null) {
  const counts = new Map<string, number>();
  const mine = new Set<string>();
  if (rollIds.length === 0) return { counts, mine };
  const rows = await db
    .select({
      rollId: hearts.rollId,
      count: sql<number>`count(*)::int`,
      mine: viewerId ? sql<boolean>`bool_or(${hearts.userId} = ${viewerId})` : sql<boolean>`false`,
    })
    .from(hearts)
    .where(inArray(hearts.rollId, rollIds))
    .groupBy(hearts.rollId);
  for (const r of rows) {
    counts.set(r.rollId, r.count);
    if (r.mine) mine.add(r.rollId);
  }
  return { counts, mine };
}

/**
 * RollActivity for each roll, in input order. Pass `owners` when you already loaded
 * them; missing owners are fetched.
 */
export async function toRollActivities(
  db: Db,
  rollRows: Roll[],
  viewerId: string | null,
  owners: Map<string, User> = new Map(),
): Promise<RollActivity[]> {
  if (rollRows.length === 0) return [];
  const missing = [...new Set(rollRows.map((r) => r.userId))].filter((id) => !owners.has(id));
  if (missing.length) {
    for (const u of await db.select().from(users).where(inArray(users.id, missing))) owners.set(u.id, u);
  }
  const { counts, mine } = await heartState(
    db,
    rollRows.map((r) => r.id),
    viewerId,
  );
  return rollRows.flatMap((r) => {
    const owner = owners.get(r.userId);
    if (!owner) return [];
    return [
      {
        ...toRollView(r, owner.displayName),
        user: toUserRef(owner),
        heartCount: counts.get(r.id) ?? 0,
        hasHearted: mine.has(r.id),
      },
    ];
  });
}

/** One roll's activity, or null if it doesn't exist. */
export async function rollActivity(db: Db, rollId: string, viewerId: string | null): Promise<RollActivity | null> {
  const [row] = await db.select().from(rolls).where(eq(rolls.id, rollId)).limit(1);
  if (!row) return null;
  const [a] = await toRollActivities(db, [row], viewerId);
  return a ?? null;
}

/** Current heart count for a roll and whether `userId` hearted it. */
export async function heartCount(db: Db, rollId: string, userId: string) {
  const [r] = await db
    .select({
      count: sql<number>`count(*)::int`,
      hearted: sql<boolean>`coalesce(bool_or(${hearts.userId} = ${userId}), false)`,
    })
    .from(hearts)
    .where(eq(hearts.rollId, rollId));
  return { count: r?.count ?? 0, hearted: !!r?.hearted };
}

