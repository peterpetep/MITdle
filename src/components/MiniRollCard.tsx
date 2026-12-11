// Small tier-colored number card + the "roll summary" card used by Home ("Your last roll",
// "Today's best roll") and the leaderboard. Same card style as RNGdle's best-roll card.
import type { ReactNode } from 'react';
import type { Meta, Tier } from '../shared/types';
import { TIER_LABEL } from '../shared/tiers';
import { fmtInt } from './format';

/** Keep these literal so Tailwind sees them. */
export const MINI_CARD: Record<Tier, string> = {
  trash: 'from-amber-50 via-white to-amber-50 border-amber-300 text-amber-800 dark:from-amber-900/60 dark:via-zinc-800 dark:to-amber-900/60 dark:border-amber-800 dark:text-amber-300',
  common: 'from-gray-100 via-white to-gray-100 border-gray-400 text-gray-700 dark:from-zinc-700/50 dark:via-zinc-800 dark:to-zinc-700/50 dark:border-zinc-600 dark:text-gray-300',
  uncommon: 'from-emerald-100 via-green-50 to-emerald-100 border-emerald-300 text-emerald-800 dark:from-emerald-900/60 dark:via-zinc-800 dark:to-emerald-900/60 dark:border-emerald-800 dark:text-emerald-400',
  rare: 'from-blue-100 via-sky-50 to-blue-100 border-blue-300 text-blue-800 dark:from-blue-900/60 dark:via-zinc-800 dark:to-blue-900/60 dark:border-blue-800 dark:text-blue-400',
  epic: 'from-purple-100 via-fuchsia-50 to-purple-100 border-purple-300 text-purple-800 dark:from-purple-900/60 dark:via-zinc-800 dark:to-purple-900/60 dark:border-purple-800 dark:text-purple-400',
  anomaly: 'from-orange-100 via-amber-50 to-orange-100 border-orange-300 text-orange-800 dark:from-orange-900/60 dark:via-zinc-800 dark:to-orange-900/60 dark:border-orange-800 dark:text-orange-400',
  mythic: 'from-rose-100 via-purple-50 to-cyan-100 border-pink-300 text-gray-900 dark:from-rose-900/55 dark:via-purple-900/45 dark:to-cyan-900/55 dark:border-pink-800 dark:text-gray-100',
};

export interface MiniNumberCardProps {
  id: string;
  tier: Tier;
  size?: 'md' | 'sm';
  className?: string;
}

/** The subject number on a small tier-colored card. */
export function MiniNumberCard({ id, tier, size = 'md', className = '' }: MiniNumberCardProps) {
  const sz = size === 'md' ? 'rounded-lg border-2 px-3 py-1.5 text-xl' : 'rounded-md border px-2 py-0.5 text-sm';
  return (
    <div className={`relative shrink-0 overflow-hidden bg-gradient-to-br font-mono font-bold ${sz} ${MINI_CARD[tier]} ${className}`}>
      {tier === 'mythic' && <span className="holographic-overlay" />}
      {id}
    </div>
  );
}

/** Badge chips, first `max` shown then "+N more". */
export function BadgeChips({
  ids,
  meta,
  max = 7,
  compact = false,
  className = '',
}: {
  ids: string[];
  meta: Meta | null;
  max?: number;
  /** One line, smaller chips (leaderboard rows). */
  compact?: boolean;
  className?: string;
}) {
  const byId = new Map(meta?.badges.map((b) => [b.id, b]) ?? []);
  const shown = ids.slice(0, max);
  const more = ids.length - shown.length;
  return (
    <div className={`flex items-center ${compact ? 'gap-1 overflow-hidden whitespace-nowrap' : 'flex-wrap gap-1.5'} ${className}`}>
      {shown.map((id) => {
        const b = byId.get(id);
        return (
          <span
            key={id}
            className={`rounded-full border border-outline bg-surface-raised text-prose-2 uppercase ${compact ? 'shrink-0 px-1.5 text-[0.625rem] leading-4' : 'type-meta px-2 py-0.5'}`}
          >
            {b ? `${b.emoji} ${b.label}` : id}
          </span>
        );
      })}
      {more > 0 && <span className={`shrink-0 text-prose-3 ${compact ? 'text-[0.625rem]' : 'type-meta'}`}>+{more}{compact ? '' : ' more'}</span>}
    </div>
  );
}

export interface RollSummaryCardProps {
  label: ReactNode;
  classId: string;
  title: string;
  tier: Tier;
  badges: string[];
  ep: number;
  meta: Meta | null;
  /** Under the title, e.g. "by beaver". Defaults to the tier label. */
  subtitle?: ReactNode;
  /** Right of the EP pill, e.g. a heart pill. */
  footer?: ReactNode;
  /** Right of the label, e.g. "12 rolls today". */
  labelRight?: ReactNode;
}

export function RollSummaryCard({ label, classId, title, tier, badges, ep, meta, subtitle, footer, labelRight }: RollSummaryCardProps) {
  return (
    <section className="w-full rounded-lg border border-outline bg-surface px-4 py-3 text-left">
      <div className="type-meta mb-2 flex items-center justify-between gap-2 tracking-[var(--type-label-tracking)] text-prose-3 uppercase">
        <span>{label}</span>
        {labelRight && <span className="normal-case">{labelRight}</span>}
      </div>
      <div className="flex items-center gap-3">
        <MiniNumberCard id={classId} tier={tier} />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-prose">{title}</div>
          <div className="type-meta text-prose-3">{subtitle ?? <span className="uppercase">{TIER_LABEL[tier]}</span>}</div>
        </div>
      </div>
      <BadgeChips ids={badges} meta={meta} className="mt-2" />
      <div className="mt-2 flex items-center gap-2">
        <span className="rounded-full border border-ep-outline bg-ep-surface px-2.5 py-0.5 font-mono text-sm text-ep-text">
          {fmtInt(ep)} EP
        </span>
        {footer}
      </div>
    </section>
  );
}
