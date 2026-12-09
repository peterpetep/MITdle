import { useEffect, useRef, useState } from 'react';
import { digitLockTimes, prefersReducedMotion } from '../game/timing';

interface NumberRevealProps {
  id: string;
  onDone?: () => void;
  /** Override for tests/preview: lock everything immediately. */
  instant?: boolean;
}

const DIGITS = '0123456789';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CYCLE_MS = 50;

function randomLike(ch: string): string {
  const pool = /[0-9]/.test(ch) ? DIGITS : LETTERS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Slot-machine reveal of a subject number (§6.3 steps 1–2). '.' is fixed; every other
 * slot spins through random chars of its own kind (digit/letter) in light gray, then
 * locks left-to-right on the digitDelay curve. Neutral card styling (§7.3); the tier
 * restyle happens later in the result screen.
 */
export default function NumberReveal({ id, onDone, instant }: NumberRevealProps) {
  const chars = id.split('');
  const slotIdx = chars.map((c, i) => (c === '.' ? -1 : i)).filter((i) => i >= 0);
  const skip = instant || prefersReducedMotion();

  const [locked, setLocked] = useState(skip ? slotIdx.length : 0);
  const [spin, setSpin] = useState<string[]>(() => chars.map((c) => (c === '.' ? '.' : randomLike(c))));
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // Lock schedule
  useEffect(() => {
    if (skip) {
      setLocked(slotIdx.length);
      doneRef.current?.();
      return;
    }
    setLocked(0);
    const times = digitLockTimes(slotIdx.length);
    const timers = times.map((t, k) => window.setTimeout(() => setLocked(k + 1), t));
    const end = window.setTimeout(() => doneRef.current?.(), times[times.length - 1] ?? 0);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, skip]);

  // Spinner for unlocked slots
  useEffect(() => {
    if (skip || locked >= slotIdx.length) return;
    const h = window.setInterval(() => {
      setSpin(chars.map((c) => (c === '.' ? '.' : randomLike(c))));
    }, CYCLE_MS);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, skip, locked >= slotIdx.length]);

  const lockedSet = new Set(slotIdx.slice(0, locked));

  return (
    <div className="flex flex-col items-center gap-3" aria-live="polite">
      <div
        className="rounded-xl border-2 border-gray-400 bg-gradient-to-br from-gray-100 via-white to-gray-100 px-6 py-4 shadow-lg shadow-gray-900/20 dark:border-zinc-600 dark:from-zinc-800 dark:via-zinc-900 dark:to-zinc-800"
        aria-label={locked >= slotIdx.length ? id : 'Rolling'}
      >
        <div className="flex items-baseline font-mono text-[40px] leading-none font-bold tabular-nums">
          {chars.map((c, i) => {
            if (c === '.') {
              return (
                <span key={i} className="text-gray-500 dark:text-gray-200">
                  .
                </span>
              );
            }
            const isLocked = lockedSet.has(i);
            return (
              <span
                key={i}
                className={
                  'inline-block w-[1ch] text-center transition-colors duration-150 ' +
                  (isLocked ? 'text-gray-700 dark:text-gray-100' : 'text-gray-300 dark:text-zinc-600')
                }
              >
                {isLocked ? c : spin[i]}
              </span>
            );
          })}
        </div>
      </div>
      <span className="rounded-full border border-outline bg-surface-raised px-3 py-1 font-mono text-sm text-prose-3">
        ??? EP
      </span>
    </div>
  );
}
