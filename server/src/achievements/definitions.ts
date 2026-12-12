// Achievement definitions (§8.4): RNGdle's set adapted to MITdle, minus poems and ranked.
// Tier values are the plan's *inferred* spec; tune freely (bump STATE_VERSION only if the
// fold in state.ts changes, then run reconcile).
import type { AchievementDefinitionView, AchievementTier } from '../types';
import { completedSetCount, BADGE_SETS } from '../badges/sets';
import { badgeLevel } from '../badges/levels';
import type { AchievementState } from './state';

/** Data the rules need beyond the state itself. */
export interface EvalContext {
  /** Every badge id in meta.json → its rarity tier. */
  badgeTiers: ReadonlyMap<string, string>;
  /** Signups through the user's friend code (Plus One). */
  invites: number;
}

export interface Measure {
  /** The value compared against tier values. null = nothing yet. */
  value: number | null;
  /** For runs: the current run (defaults to value). */
  current?: number;
}

type TierSpec = Omit<AchievementTier, 'value'> & { value: number | ((ctx: EvalContext) => number) };

export interface Definition {
  id: string;
  name: string;
  symbol: string;
  description: string;
  /** 'max' (default): tier reached when value ≥ tier value. 'min': when value ≤ tier value. */
  direction?: 'max' | 'min';
  tiers: TierSpec[];
  /** Sub-scopes (e.g. rarities); absent means just 'lifetime'. */
  scopes?: readonly string[];
  measure(s: AchievementState, ctx: EvalContext, scope: string): Measure;
}

export const BADGE_RARITIES = ['common', 'uncommon', 'rare', 'epic', 'anomaly', 'mythic'] as const;
const ALL_TIERS = 7; // trash … mythic

const n = (value: number, label = value.toLocaleString('en-US'), title?: string): TierSpec =>
  title ? { value, label, title } : { value, label };
const once = (title: string, label = 'Unlocked'): TierSpec[] => [{ value: 1, label, title }];
const flag = (b: boolean): Measure => ({ value: b ? 1 : 0 });

export const DEFINITIONS: readonly Definition[] = [
  {
    id: 'roller',
    name: 'Roller',
    symbol: '🎲',
    description: 'Days with a daily roll',
    tiers: [n(1), n(7), n(30), n(100, '100', 'Regular'), n(365, '365', 'Lifer')],
    measure: (s) => ({ value: s.rolls }),
  },
  {
    id: 'lifetime-ep',
    name: 'Lifetime EP',
    symbol: '💰',
    description: 'Total EP from daily rolls',
    tiers: [n(100_000, '100K'), n(1_000_000, '1M'), n(10_000_000, '10M', 'Tycoon')],
    measure: (s) => ({ value: s.ep }),
  },
  {
    id: 'collector',
    name: 'Badge Collector',
    symbol: '🧺',
    description: 'Distinct badges collected',
    tiers: [n(10), n(25), n(50), n(100, '100', 'Curator'), { value: (ctx) => ctx.badgeTiers.size, label: 'All' }],
    measure: (s) => ({ value: Object.keys(s.badgeCounts).length }),
  },
  {
    id: 'badge-specialist',
    name: 'Badge Specialist',
    symbol: '⭐',
    description: 'Highest level of any one badge of a rarity',
    scopes: BADGE_RARITIES,
    tiers: [n(2, 'Lv.2'), n(4, 'Lv.4'), n(6, 'Lv.6'), n(10, 'Lv.10', 'Specialist')],
    measure: (s, ctx, scope) => {
      let best = 0;
      for (const [id, count] of Object.entries(s.badgeCounts)) {
        if (ctx.badgeTiers.get(id) === scope) best = Math.max(best, badgeLevel(count));
      }
      return { value: best };
    },
  },
  {
    id: 'set-collector',
    name: 'Set Collector',
    symbol: '🗂️',
    description: 'Badge sets completed',
    tiers: [n(1), n(3), n(6), { value: BADGE_SETS.length, label: 'All', title: 'Completionist' }],
    measure: (s) => ({ value: completedSetCount(new Set(Object.keys(s.badgeCounts))) }),
  },
  {
    id: 'regular',
    name: 'Many Moons',
    symbol: '🌙',
    description: 'Calendar months with a roll',
    tiers: [n(3), n(6), n(12, '12', 'Many Moons')],
    measure: (s) => ({ value: s.months.length }),
  },
  {
    id: 'deja-vu',
    name: 'Déjà Vu',
    symbol: '🔁',
    description: 'Rolled the same class on two different days',
    tiers: once('Déjà Vu'),
    measure: (s) => flag(s.dejaVu),
  },
  {
    id: 'remix',
    name: 'Remix',
    symbol: '🔀',
    description: 'Two rolls in a row whose numbers use the same digits in a different order (18.06 → 16.08)',
    tiers: once('Remix'),
    measure: (s) => flag(s.remix),
  },
  {
    id: 'neighbors',
    name: 'Next Door',
    symbol: '🏘️',
    description: 'Two rolls in a row in the same course whose numbers differ by one in the last digit (18.701 → 18.702)',
    tiers: once('Next Door'),
    measure: (s) => flag(s.neighbors),
  },
  {
    id: 'common-ground',
    name: 'Common Ground',
    symbol: '🪨',
    description: 'Longest run of Common rolls',
    tiers: [n(3, '3 in a row'), n(7, '7 in a row', 'Basic')],
    measure: (s) => ({ value: s.commonRun.best, current: s.commonRun.cur }),
  },
  {
    id: 'hot-streak',
    name: 'Hot Streak',
    symbol: '🔥',
    description: 'Longest run of Rare-or-better rolls',
    tiers: [n(2, '2 in a row'), n(3, '3 in a row'), n(5, '5 in a row', 'On Fire')],
    measure: (s) => ({ value: s.hotRun.best, current: s.hotRun.cur }),
  },
  {
    id: 'whiplash',
    name: 'Plot Twist',
    symbol: '🎢',
    description: 'A Trash roll right before or after an Epic-or-better roll',
    tiers: once('Plot Twist'),
    measure: (s) => flag(s.whiplash),
  },
  {
    id: 'trash-debut',
    name: 'Trash Enjoyer',
    symbol: '🗑️',
    description: 'Trash rolls',
    tiers: [n(1), n(5), n(10, '10', 'Trash Enjoyer')],
    measure: (s) => ({ value: s.trash }),
  },
  {
    id: 'mythic',
    name: 'Mythmaker',
    symbol: '🐉',
    description: 'Mythic rolls',
    tiers: [n(1), n(3), n(10, '10', 'Mythmaker')],
    measure: (s) => ({ value: s.mythic }),
  },
  {
    id: 'color-wheel',
    name: 'Prismatic',
    symbol: '🌈',
    description: 'Rolled every tier, Trash through Mythic',
    tiers: [n(ALL_TIERS, 'All 7 tiers', 'Prismatic')],
    measure: (s) => ({ value: s.tiers.length }),
  },
  {
    id: 'small-numbers',
    name: 'Small Numbers',
    symbol: '🔎',
    description: 'Smallest number after the dot you have rolled (8.01 → 1); lower is better',
    direction: 'min',
    tiers: [n(100, '≤ 100'), n(10, '≤ 10'), n(1, '1', 'Number One')],
    measure: (s) => ({ value: s.minTail }),
  },
  {
    id: 'ten-endings',
    name: 'Ten Endings',
    symbol: '🔟',
    description: 'Subject numbers ending in every digit 0–9',
    tiers: [n(10, 'All 10', 'Full Circle')],
    measure: (s) => ({ value: s.endings.length }),
  },
  {
    id: 'on-this-day',
    name: 'On This Day',
    symbol: '📅',
    description: "The number matches the roll's date: course = month, and the rest starts with the day (Dec 9: 12.9xx or 12.09x)",
    tiers: once('Calendar Kid'),
    measure: (s) => flag(s.onThisDay),
  },
  {
    id: 'yearbook',
    name: 'Yearbook',
    symbol: '📸',
    description: "The number's digits contain the year's last two digits",
    tiers: once('Yearbook'),
    measure: (s) => flag(s.yearbook),
  },
  {
    id: 'when-you-see-it',
    name: 'When You See It',
    symbol: '👀',
    description: "The number's digits contain 727",
    tiers: [n(1, 'Contains 727', 'I See It'), n(2, 'Exactly 727', 'WYSI')],
    measure: (s) => ({ value: s.wysi }),
  },
  {
    id: 'bottom-of-the-barrel',
    name: 'Bottom of the Barrel',
    symbol: '🪣',
    description: 'Rolled the lowest-EP class in the catalog',
    tiers: once('Bare Minimum'),
    measure: (s) => flag(s.bottom),
  },
  {
    id: 'double-trash',
    name: 'Double Trash',
    symbol: '♻️',
    description: 'Trash twice in a row',
    tiers: once('Back for Seconds'),
    measure: (s) => flag(s.doubleTrash),
  },
  {
    id: 'double-mythic',
    name: 'Double Mythic',
    symbol: '✨',
    description: 'Mythic twice in a row',
    tiers: once('Twice Upon a Time'),
    measure: (s) => flag(s.doubleMythic),
  },
  {
    id: 'plus-one',
    name: 'Plus One',
    symbol: '🤝',
    description: 'Friends who signed up with your friend code',
    tiers: [n(1), n(3), n(5), n(10, '10', 'The Recruiter')],
    measure: (_s, ctx) => ({ value: ctx.invites }),
  },
  {
    id: 'legend-hunter',
    name: 'Legend Hunter',
    symbol: '🏆',
    description: 'Distinct Legend classes rolled',
    tiers: [n(1), n(5), n(24, '24', 'Living Legend')],
    measure: (s) => ({ value: s.legends.length }),
  },
];

export const DEFINITIONS_BY_ID: ReadonlyMap<string, Definition> = new Map(DEFINITIONS.map((d) => [d.id, d]));

export function scopesOf(d: Definition): readonly string[] {
  return d.scopes ?? ['lifetime'];
}

export function tierValue(t: TierSpec, ctx: EvalContext): number {
  return typeof t.value === 'function' ? t.value(ctx) : t.value;
}

/** Number of tiers reached (0 = none). */
export function tierFor(d: Definition, m: Measure, ctx: EvalContext): number {
  if (m.value === null) return 0;
  let tier = 0;
  for (const t of d.tiers) {
    const v = tierValue(t, ctx);
    if (d.direction === 'min' ? m.value <= v : m.value >= v) tier++;
    else break;
  }
  return tier;
}

export function toDefinitionView(d: Definition, ctx: EvalContext): AchievementDefinitionView {
  return {
    id: d.id,
    name: d.name,
    symbol: d.symbol,
    description: d.description,
    tiers: d.tiers.map((t) => ({ ...t, value: tierValue(t, ctx) })),
    ...(d.scopes ? { scopes: [...d.scopes] } : {}),
  };
}
