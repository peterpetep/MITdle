// Loads what the OG cards and the page meta need. Shared by routes/og.ts and routes/meta.ts.
import { desc, eq } from 'drizzle-orm';
import type { DB } from '../db/client';
import { rolls } from '../db/schema';
import { gameData } from '../game/classes';
import { resolveTitle } from '../achievements/titles';
import { userBadgeRows } from '../badges/collection';
import { rollByNumber, rollTotals, userByName } from '../profiles/queries';
import type { BadgeMeta, Tier } from '../../../src/shared/types';
import type { ProfileCardInput, RollCardInput } from './cards';

export async function rollCardData(db: DB, name: string, n: number): Promise<RollCardInput> {
  const user = await userByName(db, name);
  const roll = await rollByNumber(db, user.id, n);
  const byId = new Map(gameData().meta.badges.map((b) => [b.id, b]));
  return {
    displayName: user.displayName,
    rollNumber: roll.rollNumber,
    day: roll.day,
    classId: roll.classId,
    title: roll.title,
    tier: roll.tier as Tier,
    ep: roll.ep,
    rk: roll.rk,
    pc: roll.pc,
    bp: roll.bp,
    badges: roll.badges.map((id) => byId.get(id)).filter((b): b is BadgeMeta => !!b),
  };
}

export async function profileCardData(db: DB, name: string): Promise<ProfileCardInput> {
  const user = await userByName(db, name);
  const [totals, badges, [best]] = await Promise.all([
    rollTotals(db, user.id),
    userBadgeRows(db, user.id),
    db
      .select({ classId: rolls.classId, title: rolls.title, tier: rolls.tier, ep: rolls.ep })
      .from(rolls)
      .where(eq(rolls.userId, user.id))
      .orderBy(desc(rolls.ep), desc(rolls.createdAt))
      .limit(1),
  ]);
  const title = resolveTitle(user.titleAward);
  return {
    displayName: user.displayName,
    title: title ? { label: title.label, symbol: title.symbol } : null,
    lifetimeEp: totals.lifetimeEp,
    rollCount: totals.rollCount,
    badgeCount: badges.length,
    best: best ? { ...best, tier: best.tier as Tier } : null,
  };
}
