// The DB side of the achievement engine (§8.4, §11.4).
//
//   processUser(db, userId)            — achievements.process: fold rolls newer than the
//                                        stored progress, insert/upgrade awards, notify.
//   processUser(db, userId, { reconcile: true }) — achievements.reconcile: rebuild progress
//                                        (and user_badges) from all rolls; silent.
//
// Safe to run twice or concurrently: the progress row is locked FOR UPDATE and rolls are
// folded by roll_number, so a duplicate job folds nothing.
import { and, asc, count, eq, gt } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { achievementAwards, achievementProgress, notifications, rolls, users, type AchievementAward } from '../db/schema';
import { env } from '../env';
import { gameData } from '../game/classes';
import { enqueue, JOBS } from '../lib/jobs';
import { rebuildUserBadges } from '../badges/collection';
import { awardKey, evalContext, evaluate, type Evaluation } from './engine';
import { emptyState, foldRoll, parseState, STATE_VERSION, type AchievementState } from './state';
import { parseTitleAward } from './titles';

export interface ProcessOptions {
  /** Rebuild from all rolls (and rebuild user_badges); never notifies; may lower awards. */
  reconcile?: boolean;
  /** Insert achievement_unlocked notifications for new tiers. Default true (false on reconcile/rebuild). */
  notify?: boolean;
  /** Push fan-out for new notifications; default enqueues notify.push (skipped in tests). */
  onNotification?: (notificationId: string) => Promise<unknown> | void;
}

export interface Upgrade {
  definitionId: string;
  scope: string;
  tier: number;
  previousTier: number;
}

export interface ProcessResult {
  folded: number;
  upgrades: Upgrade[];
  /** Awards removed or lowered (reconcile only). */
  lowered: number;
  rebuilt: boolean;
  notificationIds: string[];
}

const defaultPush = async (id: string) => {
  if (env.NODE_ENV === 'test') return;
  await enqueue(JOBS.notifyPush, { notificationId: id }).catch((e) => console.error('[achievements] notify.push enqueue', e));
};

export async function processUser(db: DB, userId: string, opts: ProcessOptions = {}): Promise<ProcessResult> {
  const result = await db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) return null;

    await tx
      .insert(achievementProgress)
      .values({ userId, version: STATE_VERSION, state: emptyState() as unknown as Record<string, unknown> })
      .onConflictDoNothing();
    const [progress] = await tx.select().from(achievementProgress).where(eq(achievementProgress.userId, userId)).for('update');

    const stored = opts.reconcile ? null : parseState(progress?.version, progress?.state);
    const rebuilt = stored === null;
    let state: AchievementState = stored ?? emptyState();
    if (opts.reconcile) await rebuildUserBadges(tx, userId);

    const newRolls = await tx
      .select({
        id: rolls.id,
        rollNumber: rolls.rollNumber,
        day: rolls.day,
        classId: rolls.classId,
        tier: rolls.tier,
        ep: rolls.ep,
        badges: rolls.badges,
        createdAt: rolls.createdAt,
      })
      .from(rolls)
      .where(and(eq(rolls.userId, userId), gt(rolls.rollNumber, state.lastRollNumber)))
      .orderBy(asc(rolls.rollNumber));

    const [{ invites }] = await tx.select({ invites: count() }).from(users).where(eq(users.invitedBy, userId));
    const ctx = evalContext(invites);
    const foldCtx = { lowestEpClassId: gameData().lowestEpClassId };

    const existing = await tx.select().from(achievementAwards).where(eq(achievementAwards.userId, userId));
    const held = new Map<string, AchievementAward>(existing.map((a) => [awardKey(a.definitionId, a.scope), a]));
    /** Best tier computed so far this run, with the roll that first reached it. */
    const reached = new Map<string, { e: Evaluation; rollId: string | null; at: Date }>();

    const note = (evals: Evaluation[], rollId: string | null, at: Date) => {
      for (const e of evals) {
        if (e.tier === 0) continue;
        const k = awardKey(e.definitionId, e.scope);
        const prev = reached.get(k);
        if (!prev || e.tier > prev.e.tier) reached.set(k, { e, rollId, at });
        else prev.e = { ...prev.e, value: e.value, current: e.current };
      }
    };

    const now = new Date();
    for (const r of newRolls) {
      state = foldRoll(state, r, foldCtx);
      note(evaluate(state, ctx), r.id, rebuilt ? r.createdAt : now);
    }
    // Rules that don't depend on rolls (Plus One), and a no-roll run after a signup.
    const final = evaluate(state, ctx);
    note(final, null, now);

    const upgrades: Upgrade[] = [];
    for (const [k, { e, rollId, at }] of reached) {
      const prev = held.get(k);
      if (prev && prev.tier >= e.tier) continue;
      await tx
        .insert(achievementAwards)
        .values({
          userId,
          definitionId: e.definitionId,
          scope: e.scope,
          tier: e.tier,
          facts: { value: e.value },
          rollIds: rollId ? [rollId] : [],
          awardedAt: at,
        })
        .onConflictDoUpdate({
          target: [achievementAwards.userId, achievementAwards.definitionId, achievementAwards.scope],
          set: { tier: e.tier, facts: { value: e.value }, rollIds: rollId ? [rollId] : [], awardedAt: at },
        });
      upgrades.push({ definitionId: e.definitionId, scope: e.scope, tier: e.tier, previousTier: prev?.tier ?? 0 });
    }

    // Reconcile: the rebuilt state is the truth, so drop or lower awards it no longer supports.
    let lowered = 0;
    if (opts.reconcile) {
      const finalTier = new Map(final.map((e) => [awardKey(e.definitionId, e.scope), e.tier]));
      for (const a of existing) {
        const t = finalTier.get(awardKey(a.definitionId, a.scope)) ?? 0;
        if (t >= a.tier) continue;
        lowered++;
        const where = and(
          eq(achievementAwards.userId, userId),
          eq(achievementAwards.definitionId, a.definitionId),
          eq(achievementAwards.scope, a.scope),
        );
        if (t === 0) await tx.delete(achievementAwards).where(where);
        else await tx.update(achievementAwards).set({ tier: t }).where(where);
      }
      if (lowered) await pruneShowcase(tx, userId);
    }

    const lastRoll = newRolls.at(-1);
    await tx
      .update(achievementProgress)
      .set({
        version: STATE_VERSION,
        state: state as unknown as Record<string, unknown>,
        ...(lastRoll ? { cursor: lastRoll.createdAt } : {}),
      })
      .where(eq(achievementProgress.userId, userId));

    const notificationIds: string[] = [];
    const notify = opts.notify ?? (!opts.reconcile && !rebuilt);
    if (notify && upgrades.length) {
      const rows = await tx
        .insert(notifications)
        .values(
          upgrades.map((u) => ({
            userId,
            type: 'achievement_unlocked' as const,
            rollId: reached.get(awardKey(u.definitionId, u.scope))?.rollId ?? null,
            data: { definitionId: u.definitionId, scope: u.scope, tier: u.tier },
          })),
        )
        .returning({ id: notifications.id });
      notificationIds.push(...rows.map((r) => r.id));
    }

    return { folded: newRolls.length, upgrades, lowered, rebuilt, notificationIds } satisfies ProcessResult;
  });

  if (!result) return { folded: 0, upgrades: [], lowered: 0, rebuilt: false, notificationIds: [] };
  const push = opts.onNotification ?? defaultPush;
  for (const id of result.notificationIds) await push(id);
  return result;
}

/** Drops featured achievements and the title that the user no longer holds. */
async function pruneShowcase(tx: Tx, userId: string): Promise<void> {
  const [u] = await tx
    .select({ featured: users.featuredAchievements, title: users.titleAward })
    .from(users)
    .where(eq(users.id, userId));
  if (!u) return;
  const awards = await tx
    .select({ definitionId: achievementAwards.definitionId, tier: achievementAwards.tier })
    .from(achievementAwards)
    .where(eq(achievementAwards.userId, userId));
  const best = new Map<string, number>();
  for (const a of awards) best.set(a.definitionId, Math.max(best.get(a.definitionId) ?? 0, a.tier));
  const featured = u.featured.filter((id) => best.has(id));
  const t = parseTitleAward(u.title);
  const title = t && (best.get(t.definitionId) ?? 0) >= t.tier ? u.title : null;
  if (featured.length !== u.featured.length || title !== u.title) {
    await tx.update(users).set({ featuredAchievements: featured, titleAward: title }).where(eq(users.id, userId));
  }
}

/** Reconciles many users; returns how many were processed. */
export async function reconcileUsers(db: DB, userIds: string[]): Promise<number> {
  let n = 0;
  for (const id of userIds) {
    await processUser(db, id, { reconcile: true });
    n++;
  }
  return n;
}

