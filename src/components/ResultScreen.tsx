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
import { useCountUp } from './useCountUp';
import { ROLL_REVEAL_TIMING } from '../game/timing';

export interface ResultScreenProps {
  view: RollView;
  shareText: string;
  onNewDay?: () => void;
  /** Tick the EP figures up from zero (fresh roll). */
  animateEp?: boolean;
}

const META_LABEL = 'type-meta uppercase tracking-[var(--type-label-tracking)] text-prose-3';

/** Static result screen in §6.4 order. */
export function ResultScreen({ view, shareText, onNewDay, animateEp = false }: ResultScreenProps) {
  const { cls, meta, lifetimeEp, msUntilNext } = view;
  const T = ROLL_REVEAL_TIMING;
  const epShown = useCountUp(cls.ep, T.epTickUpDuration, { from: cls.ep, enabled: false });
  const lifetimeShown = useCountUp(lifetimeEp, T.epTickUpDuration, {
    from: Math.max(0, lifetimeEp - cls.ep),
    delayMs: 1200,
    enabled: animateEp,
  });
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center px-[var(--space-page-gutter)] py-8 text-center">
      {/* 1. number card */}
      <NumberCard id={cls.id} tier={cls.tr} />

      {/* 2. title, aliases, snippet */}
      <h1 className="mt-5 text-lg font-semibold text-prose">{cls.t}</h1>
      {cls.al.length > 0 && <div className="type-meta mt-0.5 text-prose-3">also {cls.al.join(', ')}</div>}
      {cls.x && <p className="mt-2 max-w-sm font-mono text-sm text-prose-2">{cls.x}</p>}

      {/* 3. tier • percentile */}
      <div className="mt-5 flex items-center gap-2">
        <TierPill tier={cls.tr} />
        <span className="text-prose-3" aria-hidden>
          •
        </span>
        <PercentileLabel pc={cls.pc} bp={cls.bp} />
      </div>

      {/* 4. rank */}
      <RankLine rank={cls.rk} N={meta.N} className="mt-2" />

      {/* 5. EP */}
      <EpPill ep={epShown} className="mt-3" />

      {/* 6. lifetime */}
      <div className="mt-6 flex flex-col items-center">
        <div className="font-mono text-3xl font-bold tabular-nums text-prose">{fmtInt(lifetimeShown)} EP</div>
        <div className={`${META_LABEL} mt-1`}>Your Lifetime EP</div>
      </div>

      {/* 7. share + countdown */}
      <div className="mt-6 flex items-center gap-3">
        <ShareButton text={shareText} />
        <HydrantButton id={cls.id} aliases={cls.al} />
        <div className="flex items-center gap-2">
          <span className={META_LABEL}>Next roll in</span>
          <Countdown msUntilNext={msUntilNext} onZero={onNewDay} className="text-sm" />
        </div>
      </div>

      {/* 8–9. badges */}
      <div className="mt-[var(--space-major-section)] w-full">
        <BadgeBreakdown cls={cls} meta={meta} />
      </div>
    </div>
  );
}

export default ResultScreen;
