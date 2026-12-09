import { fmtInt } from './format';

export interface EpPillProps {
  ep: number;
  /** 'neutral' = surface-raised pill (result screen); 'ep' = gold EP colors (badge cards, last roll). */
  variant?: 'neutral' | 'ep';
  /** Prefix with "+" (badge cards). */
  plus?: boolean;
  size?: 'md' | 'sm';
  className?: string;
}

export function EpPill({ ep, variant = 'neutral', plus = false, size = 'md', className = '' }: EpPillProps) {
  const colors =
    variant === 'ep'
      ? 'bg-ep-surface text-ep-text border-ep-outline'
      : 'bg-surface-raised text-prose border-outline';
  const sz = size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border font-mono font-bold tabular-nums ${colors} ${sz} ${className}`}
    >
      {plus ? '+' : ''}
      {fmtInt(ep)} EP
    </span>
  );
}

export default EpPill;
