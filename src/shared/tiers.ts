import type { Tier } from './types';

/** Card tier from percentile (§4.4, same as RNGdle). Upper-exclusive bounds. */
export const CARD_TIER_THRESHOLDS: { tier: Tier; below: number }[] = [
  { tier: 'trash', below: 1 },
  { tier: 'common', below: 50 },
  { tier: 'uncommon', below: 75 },
  { tier: 'rare', below: 90 },
  { tier: 'epic', below: 95 },
  { tier: 'anomaly', below: 99 },
  { tier: 'mythic', below: Infinity },
];

export function cardTier(percentile: number): Tier {
  return CARD_TIER_THRESHOLDS.find((t) => percentile < t.below)!.tier;
}

/** Badge tier from probability p (rescaled for N≈5,200, §4.4). Lower-inclusive bounds on p. */
export const BADGE_TIER_THRESHOLDS: { tier: Tier; minP: number }[] = [
  { tier: 'common', minP: 0.1 },
  { tier: 'uncommon', minP: 0.03 },
  { tier: 'rare', minP: 0.01 },
  { tier: 'epic', minP: 0.003 },
  { tier: 'anomaly', minP: 0.001 },
  { tier: 'mythic', minP: 0 },
];

export function badgeTier(p: number): Tier {
  return BADGE_TIER_THRESHOLDS.find((t) => p >= t.minP)!.tier;
}

export const TIER_LABEL: Record<Tier, string> = {
  trash: 'Trash', common: 'Common', uncommon: 'Uncommon', rare: 'Rare',
  epic: 'Epic', anomaly: 'Anomaly', mythic: 'Mythic',
};

export const TIER_SQUARE: Record<Tier, string> = {
  trash: '🟫', common: '⬜', uncommon: '🟩', rare: '🟦', epic: '🟪', anomaly: '🟧', mythic: '🟥',
};
