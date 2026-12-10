import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BadgeMeta, RollView } from '../shared/types';
import { ROLL_REVEAL_TIMING as T, badgeRevealTimes, prefersReducedMotion, type RollRevealTiming } from '../game/timing';
import { ResultScreen, type RevealState } from './ResultScreen';
import { useCountUp } from './useCountUp';
import { revealTimeout } from '../game/revealClock';

/** RNGdle's §6.3 badge curve, stretched so each badge gets its own beat. */
const SLOW = { ...T, badgeRevealBase: 1100, badgeRevealMax: 2400 } as unknown as RollRevealTiming;

export interface RevealResultProps {
  view: RollView;
  shareText: string;
  onNewDay?: () => void;
  nextAction?: ReactNode;
  lifetimeLabel?: string;
}

/**
 * Plays §6.3 after the number locks, building the result screen in place:
 * title → badges one by one, least to most rare (EP ticks up with +N float-ups) → tier lands on the card
 * with a glow → tier/percentile/rank → lifetime EP ticks up → share + countdown.
 * Tap anywhere to skip to the end.
 */
export function RevealResult({ view, shareText, onNewDay, nextAction, lifetimeLabel }: RevealResultProps) {
  const { cls, meta, lifetimeEp } = view;
  const ordered = useMemo(() => {
    const byId = new Map(meta.badges.map((b) => [b.id, b]));
    return cls.b.map((id) => byId.get(id)).filter((b): b is BadgeMeta => !!b).sort((a, b) => b.score - a.score)
      .reverse(); // least rare first, so the rarest lands last (each new one slots in at the top)
  }, [cls, meta]);
  const scoring = useMemo(() => new Set(cls.s), [cls]);
  const prevLifetime = Math.max(0, lifetimeEp - cls.ep);
  const reduce = prefersReducedMotion();

  const [stage, setStage] = useState(reduce ? 4 : 0);
  const [shown, setShown] = useState(reduce ? ordered.length : 0);
  const [epTarget, setEpTarget] = useState(reduce ? cls.ep : 0);
  const [lifeTarget, setLifeTarget] = useState(reduce ? lifetimeEp : prevLifetime);
  const [floats, setFloats] = useState<RevealState['floats']>([]);
  const timers = useRef<Array<() => void>>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  const ep = useCountUp(epTarget, T.epAnimateDuration + 200, { from: epTarget });
  const lifetime = useCountUp(lifeTarget, T.epTickUpDuration, { from: lifeTarget });

  const scroller = () => rootRef.current?.closest('main') ?? null;

  const skip = () => {
    timers.current.forEach((cancel) => cancel());
    timers.current = [];
    setStage(4);
    setShown(ordered.length);
    setEpTarget(cls.ep);
    setLifeTarget(lifetimeEp);
    setFloats([]);
  };

  useEffect(() => {
    if (reduce) return;
    // Reveal clock: holding the page fast-forwards the whole sequence.
    const at = (ms: number, fn: () => void) => timers.current.push(revealTimeout(fn, ms));
    let t = T.badgeStartAfterNumber;
    at(t, () => setStage(1));
    const times = badgeRevealTimes(ordered.length, SLOW);
    let running = 0;
    ordered.forEach((b, i) => {
      const when = t + times[i];
      const gained = scoring.has(b.id) ? b.score : 0;
      running += gained;
      const total = running;
      at(when, () => {
        setShown(i + 1);
        if (gained) {
          setEpTarget(total);
          setFloats((f) => [...f.slice(-3), { key: when, amount: gained }]);
        }
      });
      // Follow the newest badge once its slot has opened.
      at(when + 450, () => {
        const slots = rootRef.current?.querySelectorAll('[data-badge-slot]');
        slots?.[0]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
    t += (times[times.length - 1] ?? 0) + T.badgeSummaryDelay + T.rarityRevealAfterSummary;
    at(t - 700, () => scroller()?.scrollTo({ top: 0, behavior: 'smooth' }));
    at(t, () => {
      setStage(2);
      setEpTarget(cls.ep);
    });
    t += T.statsDelayAfterBadges + T.totalEpDelayAfterStats;
    at(t, () => setStage(3));
    t += T.pauseBeforeEpAnimate;
    at(t, () => setLifeTarget(lifetimeEp));
    t += T.epTickUpDuration + T.revealEndBuffer;
    at(t, () => setStage(4));
    return () => {
      timers.current.forEach((cancel) => cancel());
      timers.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={rootRef} onClick={stage < 4 ? skip : undefined} className={stage < 4 ? 'cursor-pointer' : undefined}>
      <ResultScreen
        view={view}
        shareText={shareText}
        onNewDay={onNewDay}
        nextAction={nextAction}
        lifetimeLabel={lifetimeLabel}
        reveal={{ stage, badgesShown: shown, ep, lifetime, floats }}
      />
    </div>
  );
}

export default RevealResult;
