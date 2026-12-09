import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Loader2 } from 'lucide-react';
import { prefersReducedMotion } from '../game/timing';

interface RollButtonProps {
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}

/** The GENERATE button: black fill, animated rarity-gradient ring, GSAP breathe (§6.4, §7.4). */
export default function RollButton({ onClick, loading = false, disabled = false, label = 'Generate' }: RollButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || loading || disabled || prefersReducedMotion()) return;
    const tween = gsap.to(el, { scale: 1.015, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    const pause = () => tween.pause();
    const resume = () => tween.resume();
    el.addEventListener('pointerenter', pause);
    el.addEventListener('pointerleave', resume);
    return () => {
      el.removeEventListener('pointerenter', pause);
      el.removeEventListener('pointerleave', resume);
      tween.kill();
      gsap.set(el, { clearProps: 'transform' });
    };
  }, [loading, disabled]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading}
      className="type-game-action roll-button-charged w-full cursor-pointer rounded-lg px-8 py-4 text-2xl font-black text-white transition-transform duration-150 hover:scale-[1.01] active:scale-[0.98] disabled:cursor-default sm:text-3xl"
    >
      {loading ? (
        <span className="inline-flex items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin sm:size-7" aria-hidden />
          Processing...
        </span>
      ) : (
        label
      )}
    </button>
  );
}
