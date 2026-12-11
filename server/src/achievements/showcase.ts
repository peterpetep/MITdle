// Validates the profile showcase (§8.1): up to three different earned achievements and one
// title. Called by PUT /api/user/profile (agent A's handler merges the returned patch).
import { eq } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { achievementAwards, type User } from '../db/schema';
import { HttpError } from '../lib/errors';
import { LIMITS } from '../types';
import { DEFINITIONS_BY_ID } from './definitions';
import { parseTitleAward } from './titles';

export interface ShowcaseInput {
  featured?: string[];
  title?: string | null;
}

export interface ShowcasePatch {
  featuredAchievements?: string[];
  titleAward?: string | null;
}

const invalid = (message: string) => new HttpError(400, 'validation', message);

/** Highest earned tier per definition id (across scopes). */
export async function earnedTiers(db: DB | Tx, userId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ definitionId: achievementAwards.definitionId, tier: achievementAwards.tier })
    .from(achievementAwards)
    .where(eq(achievementAwards.userId, userId));
  const best = new Map<string, number>();
  for (const r of rows) best.set(r.definitionId, Math.max(best.get(r.definitionId) ?? 0, r.tier));
  return best;
}

export async function applyShowcase(db: DB | Tx, user: User, input: ShowcaseInput): Promise<ShowcasePatch> {
  const patch: ShowcasePatch = {};
  if (input.featured === undefined && input.title === undefined) return patch;
  const earned = await earnedTiers(db, user.id);

  if (input.featured !== undefined) {
    const ids = input.featured;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw invalid('featured must be a list of ids');
    if (ids.length > LIMITS.MAX_FEATURED_ACHIEVEMENTS)
      throw invalid(`Feature at most ${LIMITS.MAX_FEATURED_ACHIEVEMENTS} achievements`);
    if (new Set(ids).size !== ids.length) throw invalid('Featured achievements must be different');
    for (const id of ids) if (!earned.has(id)) throw invalid(`Achievement not earned: ${id}`);
    patch.featuredAchievements = [...ids];
  }

  if (input.title !== undefined) {
    if (input.title === null || input.title === '') patch.titleAward = null;
    else {
      const p = parseTitleAward(input.title);
      const tier = p && DEFINITIONS_BY_ID.get(p.definitionId)?.tiers[p.tier - 1];
      if (!p || !tier) throw invalid('Unknown title');
      if (!tier.title) throw invalid('That tier has no title');
      if ((earned.get(p.definitionId) ?? 0) < p.tier) throw invalid('Title not earned');
      patch.titleAward = `${p.definitionId}:${p.tier}`;
    }
  }
  return patch;
}
