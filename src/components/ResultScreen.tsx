import { useEffect, useState, type ReactNode } from 'react';
import type { RollView } from '../shared/types';
import { NumberCard } from './NumberCard';
import { TierPill } from './TierPill';
import { PercentileLabel } from './PercentileLabel';
import { RankLine } from './RankLine';
import { EpPill } from './EpPill';
import { ShareButton } from './ShareButton';
import { HydrantButton } from './HydrantButton';
import { Countdown } from './Countdown';
import { BadgeBreakdown } from './BadgeBreakdown';
import { fmtInt } from './format';

/**
 * Reveal state (§6.3). Stages build the screen in place:
 * 0 number + EP pill · 1 title + badges · 2 tier restyle + tier/percentile/rank · 3 lifetime EP · 4 share + countdown.
 */
export interface RevealState {
  stage: number;
  badgesShown: number;
  ep: number;
  lifetime: number;
  /** +N float-ups above the EP pill: key → amount. */
  floats: { key: number; amount: number }[];
}

export interface ResultScreenProps {
  view: RollView;
  shareText: string;
  onNewDay?: () => void;
  /** When set, the screen is mid-reveal; omit for the static final screen. */
  reveal?: RevealState;
  /** Replaces the "Next roll in" countdown (used by Unlimited mode). */
  nextAction?: ReactNode;
  /** Label under the lifetime EP total. */
  lifetimeLabel?: string;
  /** "New in your dex" tag under the rank line (see DexTag). */
  dexNote?: ReactNode;
}

const META_LABEL = 'type-meta uppercase tracking-[var(--type-label-tracking)] text-prose-3';

/** Collapses to zero height when hidden and expands smoothly, so nothing below jumps. */
function Section({ show, children, className = '' }: { show: boolean; children: ReactNode; className?: string }) {
  // Clip only while collapsing/expanding, so glows aren't cut off once it has settled.
  const [settled, setSettled] = useState(show);
  useEffect(() => {
    if (!show) return setSettled(false);
    const t = setTimeout(() => setSettled(true), 650);
    return () => clearTimeout(t);
  }, [show]);
  return (
    <div className={`reveal-section w-full ${show ? 'is-shown' : ''}`} aria-hidden={!show}>
      <div className={`min-h-0 ${settled ? 'overflow-visible' : 'overflow-hidden'}`}>
        <div className={`flex flex-col items-center ${className}`}>{children}</div>
      </div>
    </div>
  );
}

/** Result screen in §6.4 order; with `reveal` it builds itself up stage by stage. */
export function ResultScreen({ view, shareText, onNewDay, reveal, nextAction, lifetimeLabel = 'Your Lifetime EP', dexNote }: ResultScreenProps) {
  const { cls, meta, lifetimeEp, msUntilNext } = view;
  const stage = reveal?.stage ?? 99;
  const tierLanded = stage >= 2;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center px-[var(--space-page-gutter)] py-8 text-center">
      {/* 1. number card: neutral until the tier lands, then restyles with a glow pulse */}
      <div className={reveal && tierLanded ? `animate-finale-glow finale-${cls.tr} rounded-xl` : 'rounded-xl'}>
        <NumberCard id={cls.id} tier={tierLanded ? cls.tr : 'neutral'} />
      </div>

      {/* 2. title, aliases, snippet */}
      <Section show={stage >= 1} className="pt-5">
        <h1 className="text-lg font-semibold text-prose">{cls.t}</h1>
        {cls.al.length > 0 && <div className="type-meta mt-0.5 text-prose-3">also {cls.al.join(', ')}</div>}
        {cls.x && <p className="mt-2 max-w-sm font-mono text-sm text-prose-2">{cls.x}</p>}
      </Section>

      {/* 3–4. tier • percentile, rank */}
      <Section show={tierLanded} className="pt-5">
        <div className="flex items-center gap-2">
          <TierPill tier={cls.tr} />
          <span className="text-prose-3" aria-hidden>
            •
          </span>
          <PercentileLabel pc={cls.pc} bp={cls.bp} />
        </div>
        <RankLine rank={cls.rk} N={meta.N} className="mt-2" />
        {dexNote && <div className="mt-2">{dexNote}</div>}
      </Section>

      {/* 5. EP (counts up during the reveal) */}
      <div className="relative mt-3">
        <EpPill ep={reveal ? reveal.ep : cls.ep} variant={reveal && stage < 2 ? 'ep' : 'neutral'} className="transition-colors duration-500" />
        {reveal?.floats.map((f) => (
          <span
            key={f.key}
            className="animate-float-up-fade pointer-events-none absolute top-1 left-full ml-2 font-mono text-sm font-bold whitespace-nowrap text-ep-text"
          >
            +{fmtInt(f.amount)}
          </span>
        ))}
      </div>

      {/* 6. lifetime */}
      <Section show={stage >= 3} className="pt-6">
        <div className="font-mono text-3xl font-bold tabular-nums text-prose">{fmtInt(reveal ? reveal.lifetime : lifetimeEp)} EP</div>
        <div className={`${META_LABEL} mt-1`}>{lifetimeLabel}</div>
      </Section>

      {/* 7. share + countdown */}
      <Section show={stage >= 4} className="pt-6">
        <div className="flex items-center gap-3">
          <ShareButton text={shareText} />
          <HydrantButton id={cls.id} aliases={cls.al} />
          {nextAction ?? (
            <div className="flex items-center gap-2">
              <span className={META_LABEL}>Next roll in</span>
              <Countdown msUntilNext={msUntilNext} onZero={onNewDay} className="text-sm" />
            </div>
          )}
        </div>
      </Section>

      {/* 8–9. badges */}
      <Section show={stage >= 1} className="pt-[var(--space-major-section)]">
        <BadgeBreakdown cls={cls} meta={meta} shown={reveal ? reveal.badgesShown : undefined} />
      </Section>
    </div>
  );
}

export default ResultScreen;
