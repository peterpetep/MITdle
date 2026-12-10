import { useEffect, useRef, useState } from 'react';
import { digitLockTimes, prefersReducedMotion } from '../game/timing';
import { NumberCard } from './NumberCard';
import { revealTimeout } from '../game/revealClock';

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
    // Reveal clock: holding the page fast-forwards these.
    const cancels = times.map((t, k) => revealTimeout(() => setLocked(k + 1), t));
    cancels.push(revealTimeout(() => doneRef.current?.(), times[times.length - 1] ?? 0));
    return () => cancels.forEach((c) => c());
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
    <div className="flex flex-col items-center" aria-live="polite">
      <NumberCard id={id} tier="neutral">
        <span className="inline-flex items-baseline tabular-nums" aria-label={locked >= slotIdx.length ? id : 'Rolling'}>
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
                  'transition-colors duration-150 ' +
                  (isLocked ? 'text-gray-500 dark:text-gray-200' : 'text-gray-300 dark:text-zinc-600')
                }
              >
                {isLocked ? c : spin[i]}
              </span>
            );
          })}
        </span>
      </NumberCard>
      <span className="mt-3 rounded-full border border-outline bg-surface-raised px-3 py-1 font-mono text-sm text-prose-3">
        ??? EP
      </span>
    </div>
  );
}
