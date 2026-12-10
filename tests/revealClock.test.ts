import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Drive requestAnimationFrame + performance.now by hand.
let now = 0;
let frames: Array<() => void> = [];
beforeEach(() => {
  now = 0; frames = [];
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => { frames.push(f); return frames.length; });
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());
const step = (ms: number) => { now += ms; const fs = frames; frames = []; fs.forEach((f) => f()); };

describe('reveal clock', () => {
  it('fires at real time when not held', async () => {
    const c = await import('../src/game/revealClock');
    const fn = vi.fn();
    c.revealTimeout(fn, 1000);
    step(500); expect(fn).not.toHaveBeenCalled();
    step(500); expect(fn).toHaveBeenCalledOnce();
  });

  it('runs HOLD_SPEED× faster while held, and back to 1× on release', async () => {
    const c = await import('../src/game/revealClock');
    const fn = vi.fn();
    c.revealTimeout(fn, 3000);
    step(500);                         // 500 virtual
    c.setRevealSpeed(c.HOLD_SPEED);
    step(500);                         // +1000 virtual (2×) → 1500
    c.setRevealSpeed(1);
    step(1000);                        // +1000 → 2500
    expect(fn).not.toHaveBeenCalled();
    step(500);                         // → 3000
    expect(fn).toHaveBeenCalledOnce();
  });

  it('cancel works and busy reflects pending timers', async () => {
    const c = await import('../src/game/revealClock');
    const fn = vi.fn();
    const cancel = c.revealTimeout(fn, 100);
    expect(c.revealBusy()).toBe(true);
    cancel();
    step(200);
    expect(fn).not.toHaveBeenCalled();
    expect(c.revealBusy()).toBe(false);
  });
});
