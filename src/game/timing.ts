// §6.3 — RNGdle's reveal choreography constants (ms). Owned by Agent D.
export const ROLL_REVEAL_TIMING = {
  digitRevealStart: 2000,
  digitRevealBase: 1000,
  digitRevealMax: 2000,
  lastDigitExtraDelay: 2000,
  numberCollapseDelay: 0,
  badgeStartAfterNumber: 1000,
  badgeRevealBase: 500,
  badgeRevealMax: 1500,
  epAnimateDuration: 500,
  badgeSummaryDelay: 1500,
  rarityRevealAfterSummary: 1000,
  statsDelayAfterBadges: 250,
  totalEpDelayAfterStats: 1000,
  pauseBeforeEpAnimate: 1500,
  epTickUpDuration: 1500,
  revealEndBuffer: 500,
} as const;

export type RollRevealTiming = typeof ROLL_REVEAL_TIMING;

/** Delay before locking char i of n (quadratic ease; the last one gets extra suspense). */
export function digitDelay(i: number, n: number, t: RollRevealTiming = ROLL_REVEAL_TIMING): number {
  if (n <= 1) return t.digitRevealBase;
  return (
    t.digitRevealBase +
    (t.digitRevealMax - t.digitRevealBase) * (i / (n - 1)) ** 2 +
    (i === n - 1 ? t.lastDigitExtraDelay : 0)
  );
}

/** Delay before badge i of n. */
export function badgeDelay(i: number, n: number, t: RollRevealTiming = ROLL_REVEAL_TIMING): number {
  if (n <= 1) return t.badgeRevealBase;
  return t.badgeRevealBase + (t.badgeRevealMax - t.badgeRevealBase) * (i / (n - 1)) ** 1.5;
}

/** Absolute lock times (ms from reveal start) for each non-'.' char of n. */
export function digitLockTimes(n: number, t: RollRevealTiming = ROLL_REVEAL_TIMING): number[] {
  const out: number[] = [];
  let acc = t.digitRevealStart;
  for (let i = 0; i < n; i++) {
    acc += digitDelay(i, n, t);
    out.push(acc);
  }
  return out;
}

/** Absolute badge appear times (ms from first badge slot). */
export function badgeRevealTimes(n: number, t: RollRevealTiming = ROLL_REVEAL_TIMING): number[] {
  const out: number[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += badgeDelay(i, n, t);
    out.push(acc);
  }
  return out;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
