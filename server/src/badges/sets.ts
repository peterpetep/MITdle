// Badge sets (§8.3). A set is complete when every badge in it has been earned at least once.
// server/test/badges.test.ts checks that every id still exists in meta.json.

export interface BadgeSet {
  id: string;
  name: string;
  emoji: string;
  badgeIds: readonly string[];
}

export const BADGE_SETS: readonly BadgeSet[] = [
  { id: 'science-core', name: 'Science Core', emoji: '🏛️', badgeIds: ['GIR', 'GIR_REST', 'GIR_LAB'] },
  { id: 'hass-sampler', name: 'HASS Sampler', emoji: '🎭', badgeIds: ['HASS_H', 'HASS_A', 'HASS_S', 'HASS_E'] },
  { id: 'four-seasons', name: 'Four Seasons', emoji: '🗓️', badgeIds: ['TERMS_FALL', 'TERMS_SPRING', 'IAP', 'SUMMER'] },
  {
    id: 'unit-spectrum',
    name: 'Unit Spectrum',
    emoji: '📦',
    badgeIds: ['UNITS_SNACK', 'UNITS_HALF', 'UNITS_STANDARD', 'UNITS_OVERLOAD', 'UNITS_ARRANGED'],
  },
  { id: 'number-nerd', name: 'Number Nerd', emoji: '🔢', badgeIds: ['PALINDROME', 'PAIR', 'TRIPLE', 'STRAIGHT_3', 'ROUND_00'] },
  { id: 'meme-lord', name: 'Meme Lord', emoji: '😏', badgeIds: ['NICE', 'MEANING', 'PI', 'DOUBLE_O', 'SIX_SEVEN', 'NOT_FOUND'] },
  { id: 'listed', name: 'Listed', emoji: '🔀', badgeIds: ['CROSS_LISTED', 'TRIPLE_LISTED', 'MEETS_WITH', 'RANGE'] },
  { id: 'both-sides', name: 'Both Sides', emoji: '🎓', badgeIds: ['LEVEL_U', 'LEVEL_G'] },
  { id: 'legendary', name: 'Legendary', emoji: '🏆', badgeIds: ['LEGEND', 'GIR'] },
  {
    id: 'engineering-dex',
    name: 'Engineering Dex',
    emoji: '🏫',
    badgeIds: ['DEPT_1', 'DEPT_2', 'DEPT_3', 'DEPT_6', 'DEPT_10', 'DEPT_16', 'DEPT_22'],
  },
  { id: 'science-dex', name: 'Science Dex', emoji: '🔬', badgeIds: ['DEPT_5', 'DEPT_7', 'DEPT_8', 'DEPT_12', 'DEPT_18'] },
];

export function isSetComplete(set: BadgeSet, earned: { has(id: string): boolean }): boolean {
  return set.badgeIds.every((id) => earned.has(id));
}

export function completedSetCount(earned: { has(id: string): boolean }): number {
  return BADGE_SETS.filter((s) => isSetComplete(s, earned)).length;
}
