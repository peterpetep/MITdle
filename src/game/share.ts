// Share text, MITdle format (§6.5).
import type { ClassRecord, Meta } from '../shared/types';
import { TIER_SQUARE } from '../shared/tiers';

const nf = new Intl.NumberFormat('en-US');

/** Integer when ≥ 1, else up to 2 significant digits (e.g. 0.04). */
export function formatPct(x: number): string {
  if (x >= 1) return String(Math.round(x));
  if (x <= 0) return '0';
  return String(Number(x.toPrecision(2)));
}

/** "Top X%" if pc ≥ 50, "Bottom X%" if bp ≤ 10, else null (§6.5). */
export function sharePercentile(pc: number, bp: number): string | null {
  if (pc >= 50) return `Top ${formatPct(100 - pc)}%`;
  if (bp <= 10) return `Bottom ${formatPct(bp)}%`;
  return null;
}

export function buildShareText(cls: ClassRecord, meta: Meta, siteUrl: string, title = 'MITdle'): string {
  const byId = new Map(meta.badges.map((b) => [b.id, b]));
  const badges = cls.b
    .map((id) => byId.get(id))
    .filter((b): b is NonNullable<typeof b> => !!b)
    .sort((a, b) => b.score - a.score);

  const pct = sharePercentile(cls.pc, cls.bp);
  const lines: string[] = [
    `${title} 🎲 ${cls.id}`,
    cls.t,
    '',
    `${TIER_SQUARE[cls.tr]} ${cls.tr.toUpperCase()}${pct ? ` • ${pct}` : ''}`,
  ];
  if (badges.length) {
    lines.push('');
    for (const b of badges.slice(0, 3)) lines.push(`${TIER_SQUARE[b.tier]} ${b.emoji} ${b.label}`);
    if (badges.length > 3) lines.push(`+${badges.length - 3} more`);
  }
  lines.push('', `${nf.format(cls.ep)} EP · Rank #${nf.format(cls.rk)}`, siteUrl);
  return lines.join('\n');
}
