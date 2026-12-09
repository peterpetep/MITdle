// Day-rollover watcher (§6.1): visibilitychange + timer at next NY midnight + 1 s.
import { dayKey, msUntilNextDay } from './day';

/** Calls onNewDay(newKey) when the NY day changes. Returns a cleanup function. Not a React hook. */
export function useDayRollover(onNewDay: (newKey: string) => void, now: () => Date = () => new Date()): () => void {
  let current = dayKey(now());
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const check = () => {
    if (stopped) return;
    const k = dayKey(now());
    if (k !== current) {
      current = k;
      onNewDay(k);
    }
    schedule();
  };
  const schedule = () => {
    clearTimeout(timer);
    // Cap at 1h so a sleeping laptop / clock skew still catches up.
    timer = setTimeout(check, Math.min(msUntilNextDay(now()) + 1000, 3_600_000));
  };
  const onVis = () => { if (typeof document === 'undefined' || document.visibilityState === 'visible') check(); };

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
  };
}
