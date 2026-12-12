import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { gsap } from 'gsap';
import RollButton from '../components/RollButton';
import NumberReveal from '../components/NumberReveal';
import { prefersReducedMotion } from '../game/timing';
import type { ClassRecord, Meta } from '../shared/types';
import { RollSummaryCard } from '../components/MiniRollCard';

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
  /** Server mode: shown under the button instead of the "Your last roll" card (e.g. today's best roll). */
  aside?: ReactNode;
}

type Phase = 'idle' | 'loading' | 'revealing' | 'done';

/** Dev fallback when no `roll` prop is wired: random class from public/data. */
async function devRoll(): Promise<ClassRecord> {
  const res = await fetch(import.meta.env.BASE_URL + 'data/classes.json');
  const classes: ClassRecord[] = await res.json();
  const forced = new URLSearchParams(location.search).get('class');
  return classes.find((c) => c.id === forced) ?? classes[Math.floor(Math.random() * classes.length)];
}

export default function Home({ roll = devRoll, onRevealDone, lastRoll, meta, tagline = 'One roll per day. One class. What will yours be?', aside }: HomeProps) {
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
      {aside ?? (lastRoll && <LastRollCard cls={lastRoll} meta={meta ?? null} />)}
    </div>
  );
}

/** "YOUR LAST ROLL" card — same card style as RNGdle's "Today's best roll" (§6.4). */
function LastRollCard({ cls, meta }: { cls: ClassRecord; meta: Meta | null }) {
  return <RollSummaryCard label="Your last roll" classId={cls.id} title={cls.t} tier={cls.tr} badges={cls.b} ep={cls.ep} meta={meta} />;
}
