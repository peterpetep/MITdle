import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../game/timing';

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
    let raf = 0;
    let t0 = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const p = Math.min(1, (now - t0) / durationMs);
      setValue(Math.round(start + (target - start) * easeOut(p)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => { raf = requestAnimationFrame(tick); }, delayMs);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [target, durationMs, delayMs, enabled]);

  return value;
}
