import { useEffect, useState } from 'react';
import { FastForward } from 'lucide-react';
import { HOLD_SPEED, onRevealSpeed, revealBusy, setRevealSpeed } from '../game/revealClock';

/** How long a press must last before it counts as a hold (shorter = tap, which still skips). */
const HOLD_DELAY_MS = 200;
/** A finger that moves this far is scrolling, not holding. */
const MOVE_TOLERANCE_PX = 12;

const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"], [data-no-hold]';

/**
 * Instagram-Reels-style "hold to fast-forward" for the roll reveal. While a press
 * anywhere on the page (outside buttons and links) is held, the reveal clock runs at
 * HOLD_SPEED×; letting go returns to 1×. A short tap is left alone, so tap-to-skip still works.
 */
export function HoldToSpeed() {
  const [fast, setFast] = useState(false);

  useEffect(() => onRevealSpeed((s) => setFast(s > 1)), []);

  useEffect(() => {
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let holding = false;
    let start: { x: number; y: number; id: number } | null = null;

    const swallowNextClick = () => {
      // The release after a hold would otherwise count as a tap and skip the reveal.
      const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 400);
    };

    const end = () => {
      clearTimeout(holdTimer);
      holdTimer = undefined;
      start = null;
      if (holding) {
        holding = false;
        setRevealSpeed(1);
        swallowNextClick();
      }
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || start) return;
      if ((e.target as Element | null)?.closest?.(INTERACTIVE)) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      holdTimer = setTimeout(() => {
        if (start && revealBusy()) {
          holding = true;
          setRevealSpeed(HOLD_SPEED);
        }
      }, HOLD_DELAY_MS);
    };

    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id || holding) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_TOLERANCE_PX) end();
    };

    const up = (e: PointerEvent) => {
      if (start && e.pointerId === start.id) end();
    };

    // Stop the long-press menu / text selection from popping up mid-hold on phones.
    const menu = (e: Event) => { if (start || holding) e.preventDefault(); };
    const hidden = () => { if (document.hidden) end(); };

    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    window.addEventListener('contextmenu', menu);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      end();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      window.removeEventListener('contextmenu', menu);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      className={
        'pointer-events-none fixed top-14 left-1/2 z-50 -translate-x-1/2 transition-all duration-150 ' +
        (fast ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0')
      }
    >
      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-0.5 font-mono text-sm font-bold text-white shadow-lg backdrop-blur-sm">
        {HOLD_SPEED}×
        <FastForward className="h-3.5 w-3.5 fill-current" aria-hidden />
      </span>
      {fast && <span className="sr-only">Playing at {HOLD_SPEED} times speed</span>}
    </div>
  );
}

export default HoldToSpeed;
