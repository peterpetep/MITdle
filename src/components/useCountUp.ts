import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../game/timing';
import { onRevealFrame, revealNow, revealTimeout } from '../game/revealClock';

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Smoothly tweens a number toward `target` with requestAnimationFrame.
 * Each new target continues from the current displayed value.
 */
export function useCountUp(target: number, durationMs = 700, opts: { from?: number; delayMs?: number; enabled?: boolean } = {}): number {
  const { from, delayMs = 0, enabled = true } = opts;
  const [value, setValue] = useState(enabled ? (from ?? target) : target);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) {
      setValue(target);
      return;
    }
    const start = valueRef.current;
    if (start === target) return;
    // Runs on the reveal clock, so holding the page speeds the count-up too.
    let stopFrames = () => {};
    const cancelDelay = revealTimeout(() => {
      const t0 = revealNow();
      stopFrames = onRevealFrame(() => {
        const p = Math.min(1, (revealNow() - t0) / durationMs);
        setValue(Math.round(start + (target - start) * easeOut(p)));
        if (p >= 1) stopFrames();
      });
    }, delayMs);
    return () => { cancelDelay(); stopFrames(); };
  }, [target, durationMs, delayMs, enabled]);

  return value;
}
