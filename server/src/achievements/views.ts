// achievement_awards rows → API views. Used by profiles, the feed (agent C) and push text.
import type { AchievementAward } from '../db/schema';
import type { AwardView } from '../types';
import { DEFINITIONS_BY_ID } from './definitions';

const SCOPE_LABEL: Record<string, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  anomaly: 'Anomaly',
  mythic: 'Mythic',
};

/** Display name of an award, e.g. "Badge Specialist (Rare)". */
export function awardName(definitionId: string, scope: string): string | null {
  const d = DEFINITIONS_BY_ID.get(definitionId);
  if (!d) return null;
  return scope === 'lifetime' ? d.name : `${d.name} (${SCOPE_LABEL[scope] ?? scope})`;
}

type AwardLike = Pick<AchievementAward, 'definitionId' | 'scope' | 'tier' | 'awardedAt'>;

/** null for a definition that no longer exists (skip it). */
export function toAwardView(row: AwardLike): AwardView | null {
  const d = DEFINITIONS_BY_ID.get(row.definitionId);
  if (!d) return null;
  const tier = Math.min(Math.max(row.tier, 1), d.tiers.length);
  const t = d.tiers[tier - 1]!;
  return {
    definitionId: d.id,
    scope: row.scope,
    tier,
    name: awardName(d.id, row.scope)!,
    symbol: d.symbol,
    tierLabel: t.label,
    title: t.title ?? null,
    awardedAt: row.awardedAt.toISOString(),
  };
}

/** Title and body for an `achievement_unlocked` push. */
export function achievementPushText(data: { definitionId: string; scope: string; tier: number }): { title: string; body: string } {
  const d = DEFINITIONS_BY_ID.get(data.definitionId);
  const name = awardName(data.definitionId, data.scope) ?? 'Achievement';
  const t = d?.tiers[data.tier - 1];
  const tierText = t ? (d!.tiers.length > 1 ? ` · ${t.label}` : '') : '';
  return {
    title: `${d?.symbol ?? '🏅'} Achievement unlocked`,
    body: `${name}${tierText}${t?.title ? ` — new title "${t.title}"` : ''}`,
  };
}
