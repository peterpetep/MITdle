import { fmtInt } from './format';

export interface RankLineProps {
  rank: number;
  N: number;
  className?: string;
}

/** "RANK #37 / 5,180" (§2.2 addition). */
export function RankLine({ rank, N, className = '' }: RankLineProps) {
  return (
    <div className={`type-meta uppercase tracking-[var(--type-label-tracking)] text-prose-3 ${className}`}>
      Rank #{fmtInt(rank)} / {fmtInt(N)}
    </div>
  );
}

export default RankLine;
