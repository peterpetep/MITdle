import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import RollButton from '../components/RollButton';
import NumberReveal from '../components/NumberReveal';
import { prefersReducedMotion } from '../game/timing';
import type { ClassRecord, Meta, Tier } from '../shared/types';
import { TIER_LABEL } from '../shared/tiers';

export interface HomeProps {
  /** Performs (and persists) today's roll. Lead wires Agent C's rollToday here. */
  roll?: () => Promise<ClassRecord> | ClassRecord;
  /** Called when the number has fully locked; lead swaps to the ResultScreen here. */
  onRevealDone?: (cls: ClassRecord) => void;
  /** A previous day's roll, if any (§2.2 "Your last roll"). */
  lastRoll?: ClassRecord | null;
  meta?: Meta | null;
  /** Line under the placeholder. */
  tagline?: string;
}

type Phase = 'idle' | 'loading' | 'revealing' | 'done';

/** Dev fallback when no `roll` prop is wired: random class from public/data. */
async function devRoll(): Promise<ClassRecord> {
  const res = await fetch(import.meta.env.BASE_URL + 'data/classes.json');
  const classes: ClassRecord[] = await res.json();
  const forced = new URLSearchParams(location.search).get('class');
  return classes.find((c) => c.id === forced) ?? classes[Math.floor(Math.random() * classes.length)];
}

export default function Home({ roll = devRoll, onRevealDone, lastRoll, meta, tagline = 'One roll per day. One class. What will yours be?' }: HomeProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [cls, setCls] = useState<ClassRecord | null>(null);
  const [error, setError] = useState(false);
  const introRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);

  const handleRoll = useCallback(async () => {
    if (phase !== 'idle') return;
    setError(false);
    setPhase('loading');
    try {
      const c = await roll();
      const reduce = prefersReducedMotion();
      if (introRef.current && !reduce) {
        const el = introRef.current;
        // Don't await the tween directly: GSAP tweens are thenables that resolve to themselves.
        await new Promise<void>((r) => gsap.to(el, { opacity: 0, y: -8, duration: 0.35, ease: 'power2.in', onComplete: () => r() }));
      }
      setCls(c);
      setPhase('revealing');
    } catch (e) {
      console.error(e);
      setError(true);
      setPhase('idle');
    }
  }, [phase, roll]);

  useEffect(() => {
    if (phase === 'revealing' && revealRef.current && !prefersReducedMotion()) {
      gsap.fromTo(revealRef.current, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' });
    }
  }, [phase]);

  const handleDone = useCallback(() => {
    setPhase('done');
    if (cls) onRevealDone?.(cls);
  }, [cls, onRevealDone]);

  if ((phase === 'revealing' || phase === 'done') && cls) {
    return (
      <div key="reveal" className="mx-auto flex max-w-md flex-col items-center gap-4 px-[var(--space-page-gutter)] py-8 text-center">
        <div ref={revealRef}>
          <NumberReveal id={cls.id} onDone={handleDone} />
        </div>
        {phase === 'done' && !onRevealDone && (
          <p className="animate-fade-in-up text-lg font-semibold text-prose">{cls.t}</p>
        )}
      </div>
    );
  }

  return (
    <div
      key="intro"
      ref={introRef}
      className="mx-auto flex max-w-md flex-col items-center gap-6 px-[var(--space-page-gutter)] py-16 text-center"
    >
      <div className="font-mono text-[64px] leading-none font-bold text-gray-300 dark:text-prose-3" aria-hidden>
        ??.???
      </div>
      <p className="text-base text-prose-2">{tagline}</p>
      <div className={'w-full ' + (error ? 'animate-shake' : '')}>
        <RollButton onClick={handleRoll} loading={phase === 'loading'} />
      </div>
      {error && <p className="type-meta text-[var(--status-danger-text)]">Couldn't load class data. Try again.</p>}
      {lastRoll && <LastRollCard cls={lastRoll} meta={meta ?? null} />}
    </div>
  );
}

const MINI_CARD: Record<Tier, string> = {
  trash: 'from-amber-50 via-white to-amber-50 border-amber-300 text-amber-800 dark:from-amber-900/60 dark:via-zinc-800 dark:to-amber-900/60 dark:border-amber-800 dark:text-amber-300',
  common: 'from-gray-100 via-white to-gray-100 border-gray-400 text-gray-700 dark:from-zinc-700/50 dark:via-zinc-800 dark:to-zinc-700/50 dark:border-zinc-600 dark:text-gray-300',
  uncommon: 'from-emerald-100 via-green-50 to-emerald-100 border-emerald-300 text-emerald-800 dark:from-emerald-900/60 dark:via-zinc-800 dark:to-emerald-900/60 dark:border-emerald-800 dark:text-emerald-400',
  rare: 'from-blue-100 via-sky-50 to-blue-100 border-blue-300 text-blue-800 dark:from-blue-900/60 dark:via-zinc-800 dark:to-blue-900/60 dark:border-blue-800 dark:text-blue-400',
  epic: 'from-purple-100 via-fuchsia-50 to-purple-100 border-purple-300 text-purple-800 dark:from-purple-900/60 dark:via-zinc-800 dark:to-purple-900/60 dark:border-purple-800 dark:text-purple-400',
  anomaly: 'from-orange-100 via-amber-50 to-orange-100 border-orange-300 text-orange-800 dark:from-orange-900/60 dark:via-zinc-800 dark:to-orange-900/60 dark:border-orange-800 dark:text-orange-400',
  mythic: 'from-rose-100 via-purple-50 to-cyan-100 border-pink-300 text-gray-900 dark:from-rose-900/55 dark:via-purple-900/45 dark:to-cyan-900/55 dark:border-pink-800 dark:text-gray-100',
};

/** "YOUR LAST ROLL" card — same card style as RNGdle's "Today's best roll" (§6.4). */
function LastRollCard({ cls, meta }: { cls: ClassRecord; meta: Meta | null }) {
  const byId = new Map(meta?.badges.map((b) => [b.id, b]) ?? []);
  const shown = cls.b.slice(0, 7);
  const more = cls.b.length - shown.length;
  return (
    <section className="w-full rounded-lg border border-outline bg-surface px-4 py-3 text-left">
      <div className="type-meta mb-2 tracking-[var(--type-label-tracking)] text-prose-3 uppercase">Your last roll</div>
      <div className="flex items-center gap-3">
        <div className={'relative shrink-0 overflow-hidden rounded-lg border-2 bg-gradient-to-br px-3 py-1.5 font-mono text-xl font-bold ' + MINI_CARD[cls.tr]}>
          {cls.tr === 'mythic' && <span className="holographic-overlay" />}
          {cls.id}
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-prose">{cls.t}</div>
          <div className="type-meta text-prose-3 uppercase">{TIER_LABEL[cls.tr]}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {shown.map((id) => {
          const b = byId.get(id);
          return (
            <span key={id} className="type-meta rounded-full border border-outline bg-surface-raised px-2 py-0.5 text-prose-2 uppercase">
              {b ? `${b.emoji} ${b.label}` : id}
            </span>
          );
        })}
        {more > 0 && <span className="type-meta text-prose-3">+{more} more</span>}
      </div>
      <div className="mt-2">
        <span className="rounded-full border border-ep-outline bg-ep-surface px-2.5 py-0.5 font-mono text-sm text-ep-text">
          {cls.ep.toLocaleString('en-US')} EP
        </span>
      </div>
    </section>
  );
}
