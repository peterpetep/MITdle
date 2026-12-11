// Resolves users.title_award (`${definitionId}:${tier}`) for display.
import type { TitleView } from '../types';
import { DEFINITIONS_BY_ID } from './definitions';

export function parseTitleAward(titleAward: string | null): { definitionId: string; tier: number } | null {
  if (!titleAward) return null;
  const i = titleAward.lastIndexOf(':');
  if (i <= 0) return null;
  const tier = Number(titleAward.slice(i + 1));
  if (!Number.isInteger(tier) || tier < 1) return null;
  return { definitionId: titleAward.slice(0, i), tier };
}

export function resolveTitle(titleAward: string | null): TitleView | null {
  const p = parseTitleAward(titleAward);
  if (!p) return null;
  const d = DEFINITIONS_BY_ID.get(p.definitionId);
  const t = d?.tiers[p.tier - 1];
  if (!d || !t?.title) return null;
  return { definitionId: d.id, tier: p.tier, label: t.title, symbol: d.symbol };
}
