import type { CSSProperties } from 'react';
import type { BadgeMeta, ClassRecord } from '../shared/types';
import { RARITY_ARTIFACT_STYLES } from '../shared/palette';
import { TierPill } from './TierPill';
import { EpPill } from './EpPill';
import { ChipRow } from './ChipRow';

export interface BadgeCardProps {
  badge: BadgeMeta;
  cls: ClassRecord;
  scoring: boolean;
  /** Top-scoring card gets a soft tier glow. */
  top?: boolean;
}

export function BadgeCard({ badge, cls, scoring, top = false }: BadgeCardProps) {
  const glow = top ? RARITY_ARTIFACT_STYLES[badge.tier].glow : undefined;
  return (
    <div
      className={`rounded-lg border border-outline bg-surface px-3 py-2 text-left ${scoring ? '' : 'opacity-50'} ${glow ? 'shadow-[var(--bc-glow-l)] dark:shadow-[var(--bc-glow-d)]' : ''}`}
      style={glow ? ({ '--bc-glow-l': glow.light, '--bc-glow-d': glow.dark } as CSSProperties) : undefined}
      data-badge={badge.id}
    >
      <div className="flex items-center gap-2">
        <span className="text-lg leading-none" aria-hidden>
          {badge.emoji}
        </span>
        <span className="min-w-0 truncate text-sm font-semibold uppercase tracking-[var(--type-label-tracking)] text-prose">
          {badge.label}
        </span>
        <TierPill tier={badge.tier} size="sm" className="shrink-0" />
        <EpPill ep={badge.score} variant="ep" plus size="sm" className="ml-auto shrink-0" />
      </div>
      <div className="type-meta mt-1 uppercase tracking-[var(--type-label-tracking)] text-prose-3">
        {badge.description}
      </div>
      <div className="mt-2 border-t border-outline-subtle pt-2">
        <ChipRow badge={badge} cls={cls} />
      </div>
    </div>
  );
}

export default BadgeCard;
