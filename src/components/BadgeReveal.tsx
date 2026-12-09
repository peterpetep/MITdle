import { useEffect, useMemo, useRef, useState } from 'react';
import type { BadgeMeta, ClassRecord, Meta } from '../shared/types';
import { ROLL_REVEAL_TIMING, badgeRevealTimes, prefersReducedMotion, type RollRevealTiming } from '../game/timing';
import { NumberCard } from './NumberCard';
import { BadgeCard } from './BadgeCard';
import { EpPill } from './EpPill';

/** RNGdle's §6.3 badge curve, stretched so each badge gets its own beat. */
const SLOW_TIMING = { ...ROLL_REVEAL_TIMING, badgeRevealBase: 1100, badgeRevealMax: 2400 } as unknown as RollRevealTiming;

export interface BadgeRevealProps {
  cls: ClassRecord;
  meta: Meta;
  onDone: () => void;
}

/**
 * Post-number reveal: badges drop in one at a time, weakest first so the best lands last,
 * with a running EP total. Tap anywhere to skip.
 */
export function BadgeReveal({ cls, meta, onDone }: BadgeRevealProps) {
  const badges = useMemo(() => {
    const byId = new Map(meta.badges.map((b) => [b.id, b]));
    return cls.b
      .map((id) => byId.get(id))
      .filter((b): b is BadgeMeta => !!b)
      .sort((a, b) => a.score - b.score);
  }, [cls, meta]);
  const scoring = useMemo(() => new Set(cls.s), [cls]);
  const [shown, setShown] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (prefersReducedMotion() || badges.length === 0) {
      doneRef.current();
      return;
    }
    const start = ROLL_REVEAL_TIMING.badgeStartAfterNumber;
    const times = badgeRevealTimes(badges.length, SLOW_TIMING);
    const timers = times.map((t, i) => setTimeout(() => setShown(i + 1), start + t));
    timers.push(setTimeout(() => doneRef.current(), start + times[times.length - 1] + ROLL_REVEAL_TIMING.badgeSummaryDelay));
    return () => timers.forEach(clearTimeout);
  }, [badges]);

  const runningEp = badges.slice(0, shown).reduce((s, b) => s + (scoring.has(b.id) ? b.score : 0), 0);
  const visible = badges.slice(0, shown).reverse(); // newest on top

  return (
    <div
      className="mx-auto flex w-full max-w-md cursor-pointer flex-col items-center px-[var(--space-page-gutter)] py-8 text-center"
      onClick={onDone}
      title="Tap to skip"
    >
      <NumberCard id={cls.id} tier="neutral" />
      <h1 className="mt-5 text-lg font-semibold text-prose">{cls.t}</h1>
      <EpPill ep={runningEp} variant="ep" className="mt-4 tabular-nums" />
      <div className="type-meta mt-1 text-prose-3 uppercase tracking-[var(--type-label-tracking)]">
        {shown} / {badges.length} badges
      </div>
      <div className="mt-6 w-full space-y-3">
        {visible.map((b, i) => (
          <div key={b.id} className={i === 0 ? 'badge-pop' : undefined}>
            <BadgeCard badge={b} cls={cls} scoring={scoring.has(b.id)} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default BadgeReveal;
