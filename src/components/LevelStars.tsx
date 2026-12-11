// Badge level stars (§8.2): ★ repeated up to 5, then ★×N, colored by level.

export function levelColor(level: number): string {
  if (level <= 1) return 'text-gray-500';
  if (level <= 3) return 'text-green-500';
  if (level <= 6) return 'text-blue-500';
  if (level <= 9) return 'text-purple-500';
  if (level <= 12) return 'text-orange-500';
  if (level <= 15) return 'text-yellow-500';
  if (level <= 18) return 'text-red-500';
  return 'text-pink-500';
}

export function levelStars(level: number): string {
  return level <= 5 ? '★'.repeat(level) : `★×${level}`;
}

export function LevelStars({ level, showLabel = false, className = '' }: { level: number; showLabel?: boolean; className?: string }) {
  if (level < 1) return null;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold ${levelColor(level)} ${className}`} title={`Lv.${level}`}>
      <span aria-hidden>{levelStars(level)}</span>
      {showLabel ? <span>Lv.{level}</span> : <span className="sr-only">Lv.{level}</span>}
    </span>
  );
}

export default LevelStars;
