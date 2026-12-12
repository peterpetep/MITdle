// Badge levels (§8.2): level = number of thresholds ≤ earn count.
import { BADGE_LEVEL_THRESHOLDS } from '../types';

export const MAX_BADGE_LEVEL = BADGE_LEVEL_THRESHOLDS.length;

export function badgeLevel(earnCount: number): number {
  let n = 0;
  for (const t of BADGE_LEVEL_THRESHOLDS) if (earnCount >= t) n++;
  return n;
}

/** Earn count needed for the next level, or null at max level. */
export function nextLevelAt(earnCount: number): number | null {
  for (const t of BADGE_LEVEL_THRESHOLDS) if (earnCount < t) return t;
  return null;
}
