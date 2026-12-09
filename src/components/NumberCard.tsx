import type { CSSProperties, ReactNode } from 'react';
import type { Tier } from '../shared/types';
import { NEUTRAL_ARTIFACT_STYLE, RARITY_ARTIFACT_STYLES } from '../shared/palette';

export interface NumberCardProps {
  id: string;
  tier: Tier | 'neutral';
  /** Replaces the rendered id (e.g. NumberReveal slots). */
  children?: ReactNode;
  size?: 'lg' | 'sm';
  className?: string;
}

/**
 * Tier-styled subject-number card (§7.3). The glow lives on an outer wrapper so it
 * doesn't fight the inner shadow on the card itself.
 */
export function NumberCard({ id, tier, children, size = 'lg', className = '' }: NumberCardProps) {
  const style = tier === 'neutral' ? null : RARITY_ARTIFACT_STYLES[tier];
  const cardCls = style
    ? `${style.bg} ${style.border} ${style.text} ${style.inner}`
    : NEUTRAL_ARTIFACT_STYLE;
  const sizeCls =
    size === 'lg'
      ? 'px-6 py-4 text-[2.5rem] leading-none sm:px-8 sm:py-5'
      : 'px-3 py-1.5 text-xl leading-none';
  const glow = style?.glow;

  return (
    <div
      className={`relative inline-block rounded-xl ${glow ? 'shadow-[var(--nc-glow-l)] dark:shadow-[var(--nc-glow-d)]' : ''} ${className}`}
      style={glow ? ({ '--nc-glow-l': glow.light, '--nc-glow-d': glow.dark } as CSSProperties) : undefined}
      data-tier={tier}
    >
      <div
        className={`relative overflow-hidden rounded-xl border-2 font-mono font-bold tracking-wider ${cardCls} ${sizeCls}`}
      >
        {style?.holographic && (
          <div
            aria-hidden
            className="holographic-overlay pointer-events-none absolute inset-0 opacity-70 mix-blend-overlay"
            style={{
              background:
                'linear-gradient(115deg, transparent 20%, rgba(236,72,153,.35) 35%, rgba(168,85,247,.35) 50%, rgba(34,211,238,.35) 65%, transparent 80%)',
              backgroundSize: '200% 200%',
            }}
          />
        )}
        <span className="relative">{children ?? id}</span>
      </div>
    </div>
  );
}

export default NumberCard;
