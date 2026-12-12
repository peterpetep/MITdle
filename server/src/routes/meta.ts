// Server-side meta tags for SPA routes (§9). OWNER: lead (S8); agents may add routes.
// spa.ts calls metaFor() for every index.html it serves.
import type { DB } from '../db/client';
import { profileCardData, rollCardData } from '../og/data';
import { TIER_LABEL } from '../../../src/shared/tiers';
import { sharePercentile } from '../../../src/game/share';

export interface PageMeta {
  title: string;
  description: string;
  /** Absolute or root-relative OG image URL (1200×630 PNG). */
  image?: string;
  /** Alt text for the image. */
  imageAlt?: string;
}

export const DEFAULT_META: PageMeta = {
  title: 'MITdle',
  description: 'Roll a random MIT class every day. Collect badges, chase Mythics, and compare with friends.',
  image: '/og/default.png',
  imageAlt: 'MITdle: roll a random MIT class every day.',
};

const nf = new Intl.NumberFormat('en-US');
const plural = (n: number, word: string) => `${nf.format(n)} ${word}${n === 1 ? '' : 's'}`;

/** Returns meta for a path, or null for the default. */
export async function metaFor(path: string, db: DB): Promise<PageMeta | null> {
  const roll = /^\/u\/([A-Za-z0-9_]{1,20})\/roll\/(\d{1,9})\/?$/.exec(path);
  if (roll) {
    const r = await rollCardData(db, roll[1], Number(roll[2]));
    const tier = TIER_LABEL[r.tier];
    const pct = sharePercentile(r.pc, r.bp);
    return {
      title: `${r.classId} · ${tier} · ${r.displayName}'s MITdle roll #${r.rollNumber}`,
      description: `${r.title}. ${[pct, `${nf.format(r.ep)} EP`, `Rank #${nf.format(r.rk)}`, plural(r.badges.length, 'badge')]
        .filter(Boolean)
        .join(' · ')}.`,
      image: `/og/u/${encodeURIComponent(r.displayName)}/roll/${r.rollNumber}.png`,
      imageAlt: `${r.displayName} rolled ${r.classId}, ${r.title}: ${tier}, ${nf.format(r.ep)} EP.`,
    };
  }

  const profile = /^\/u\/([A-Za-z0-9_]{1,20})(?:\/.*)?$/.exec(path);
  if (profile) {
    const p = await profileCardData(db, profile[1]);
    const stats = `${nf.format(p.lifetimeEp)} EP from ${plural(p.rollCount, 'roll')} · ${plural(p.badgeCount, 'badge')}`;
    return {
      title: `${p.displayName} on MITdle`,
      description: p.best ? `${stats}. Best roll: ${p.best.classId}, ${TIER_LABEL[p.best.tier]}.` : `${stats}.`,
      // The version changes with every roll, so link previews don't keep a stale card.
      image: `/og/u/${encodeURIComponent(p.displayName)}.png?v=${p.rollCount}-${p.badgeCount}`,
      imageAlt: `${p.displayName}'s MITdle profile: ${stats}.`,
    };
  }

  return null;
}
