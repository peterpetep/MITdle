import type { Tier } from '../shared/types';
import { TIER_PILL } from '../shared/palette';
import { TIER_LABEL } from '../shared/tiers';

export interface TierPillProps {
  tier: Tier;
  size?: 'md' | 'sm';
  className?: string;
}

export function TierPill({ tier, size = 'md', className = '' }: TierPillProps) {
  const sz = size === 'md' ? 'px-2.5 py-0.5 text-xs' : 'px-1.5 py-px text-[0.625rem]';
  return (
    <span
      className={`inline-flex items-center rounded-full font-bold uppercase tracking-[var(--type-label-tracking)] ${sz} ${TIER_PILL[tier]} ${className}`}
    >
      {TIER_LABEL[tier]}
    </span>
  );
}

export default TierPill;
