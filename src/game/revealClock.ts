// A virtual clock for the roll reveal. Timers scheduled here run on "reveal time",
// which advances at `speed` × real time, so holding the page (Instagram-Reels style)
// can fast-forward the whole sequence and letting go returns to normal speed.
import { gsap } from 'gsap';

export const HOLD_SPEED = 2;

type Timer = { id: number; due: number; fn: () => void };

let speed = 1;
let vnow = 0;          // virtual ms
let lastReal: number | null = null; // performance.now() at the last advance; null while idle
let raf = 0;
let nextId = 1;
const timers: Timer[] = [];
const frameListeners = new Set<() => void>();
const speedListeners = new Set<(s: number) => void>();

const realNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const hasRaf = () => typeof requestAnimationFrame === 'function';

/** Brings virtual time up to date with real time at the current speed. */
function advance(): void {
  const r = realNow();
  if (lastReal !== null) vnow += (r - lastReal) * speed;
  lastReal = r;
}

function loop(): void {
  raf = 0;
  advance();
  timers.sort((a, b) => a.due - b.due);
  while (timers.length && timers[0].due <= vnow) {
    const t = timers.shift()!;
    t.fn();
  }
  frameListeners.forEach((f) => f());
  if (timers.length || frameListeners.size) raf = requestAnimationFrame(loop);
  else lastReal = null; // idle: stop the clock so time doesn't pile up between rolls
}

function ensureLoop(): void {
  if (!raf && hasRaf()) {
    advance();
    raf = requestAnimationFrame(loop);
  }
}

/** Current reveal time in ms. */
export function revealNow(): number {
  advance();
  return vnow;
}

/** setTimeout on reveal time. Returns a cancel function. */
export function revealTimeout(fn: () => void, ms: number): () => void {
  if (!hasRaf()) {
    const h = setTimeout(fn, ms);
    return () => clearTimeout(h);
  }
  const t: Timer = { id: nextId++, due: revealNow() + Math.max(0, ms), fn };
  timers.push(t);
  ensureLoop();
  return () => {
    const i = timers.indexOf(t);
    if (i >= 0) timers.splice(i, 1);
  };
}

/** Calls `fn` every animation frame (driven by the reveal clock) until the returned function is called. */
export function onRevealFrame(fn: () => void): () => void {
  frameListeners.add(fn);
  ensureLoop();
  return () => frameListeners.delete(fn);
}

/** True while anything is scheduled on the reveal clock (i.e. a reveal is playing). */
export function revealBusy(): boolean {
  return timers.length > 0 || frameListeners.size > 0;
}

export function getRevealSpeed(): number {
  return speed;
}

export function setRevealSpeed(s: number): void {
  if (s === speed) return;
  advance(); // bank elapsed time at the old speed first
  speed = s;
  gsap.globalTimeline.timeScale(s);
  // Running CSS animations (+N float-ups, finale glow) follow along too.
  try {
    document.getAnimations?.().forEach((a) => { a.playbackRate = s; });
  } catch {
    /* not supported */
  }
  speedListeners.forEach((f) => f(s));
}

export function onRevealSpeed(fn: (s: number) => void): () => void {
  speedListeners.add(fn);
  return () => speedListeners.delete(fn);
}
