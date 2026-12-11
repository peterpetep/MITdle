// GET /api/users/:name/achievements and GET /api/user/achievements.
import { count, eq } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { achievementAwards, achievementProgress, users, type User } from '../db/schema';
import type { AchievementProgressView, AchievementsResponse, AwardView } from '../types';
import { toUserRef } from '../lib/views';
import { DEFINITIONS, toDefinitionView } from './definitions';
import { evalContext, evaluate } from './engine';
import { emptyState, parseState } from './state';
import { toAwardView } from './views';

export async function loadAwards(db: DB | Tx, userId: string): Promise<AwardView[]> {
  const rows = await db.select().from(achievementAwards).where(eq(achievementAwards.userId, userId));
  const order = new Map(DEFINITIONS.map((d, i) => [d.id, i]));
  return rows
    .map(toAwardView)
    .filter((a): a is AwardView => a !== null)
    .sort((a, b) => (order.get(a.definitionId)! - order.get(b.definitionId)!) || a.scope.localeCompare(b.scope));
}

/** The user's featured achievements, in their chosen order: the best-tier award of each. */
export function featuredAwards(featured: string[], awards: AwardView[]): AwardView[] {
  const out: AwardView[] = [];
  for (const id of featured) {
    let best: AwardView | null = null;
    for (const a of awards) if (a.definitionId === id && (!best || a.tier > best.tier)) best = a;
    if (best) out.push(best);
  }
  return out;
}

export async function loadAchievements(db: DB | Tx, user: User): Promise<AchievementsResponse> {
  const [awards, [progress], [{ invites }]] = await Promise.all([
    loadAwards(db, user.id),
    db.select().from(achievementProgress).where(eq(achievementProgress.userId, user.id)),
    db.select({ invites: count() }).from(users).where(eq(users.invitedBy, user.id)),
  ]);
  const ctx = evalContext(invites);
  const state = parseState(progress?.version, progress?.state) ?? emptyState();
  // Entries with no value yet (e.g. Small Numbers before any roll) are left out.
  const progressViews: AchievementProgressView[] = evaluate(state, ctx)
    .filter((e) => e.value !== null)
    .map((e) => ({ definitionId: e.definitionId, scope: e.scope, current: e.current ?? e.value!, best: e.value! }));
  return {
    user: toUserRef(user),
    definitions: DEFINITIONS.map((d) => toDefinitionView(d, ctx)),
    awards,
    progress: progressViews,
  };
}
