import { describe, it, expect } from 'vitest';
import type { BadgeMeta, ClassRecord, Meta } from '../src/shared/types';
import { buildShareText, formatPct, sharePercentile } from '../src/game/share';

const b = (id: string, emoji: string, label: string, score: number, tier: BadgeMeta['tier']): BadgeMeta => ({
  id, emoji, label, score, tier, description: '', p: 100 / score, contributor: 'whole',
});

const meta: Meta = {
  generatedAt: 'test', N: 5200, deptNames: { '18': 'Mathematics' },
  badges: [
    b('DEPT_18', '🧮', 'Course 18', 900, 'common'),
    b('TERMS_FALL', '🍂', 'Fall Only', 345, 'common'),
    b('PREREQ_CHAIN', '⛓️', 'Prereq Chain', 5453, 'rare'),
    b('LEVEL_U', '🎒', 'Undergrad', 238, 'common'),
    b('UNITS_STANDARD', '📦', 'Standard Issue', 170, 'common'),
  ],
};

const cls: ClassRecord = {
  id: '18.701', al: [], d: '18', t: 'Algebra I', x: '',
  b: ['TERMS_FALL', 'LEVEL_U', 'DEPT_18', 'UNITS_STANDARD', 'PREREQ_CHAIN'],
  s: ['TERMS_FALL', 'LEVEL_U', 'DEPT_18', 'UNITS_STANDARD', 'PREREQ_CHAIN'],
  f: {}, ep: 4812, pc: 96.2, bp: 96.3, rk: 198, tr: 'epic',
};

describe('buildShareText', () => {
  it('golden string (§6.5)', () => {
    expect(buildShareText(cls, meta, 'https://example.github.io/mitdle/')).toBe(
      [
        'MITdle 🎲 18.701',
        'Algebra I',
        '',
        '🟪 EPIC • Top 4%',
        '',
        '🟦 ⛓️ Prereq Chain',
        '⬜ 🧮 Course 18',
        '⬜ 🍂 Fall Only',
        '+2 more',
        '',
        '4,812 EP · Rank #198',
        'https://example.github.io/mitdle/',
      ].join('\n'),
    );
  });

  it('omits percentile in the middle band and +N when ≤ 3 badges', () => {
    const mid = { ...cls, b: ['DEPT_18'], pc: 30, bp: 31, tr: 'common' as const, ep: 900, rk: 3000 };
    expect(buildShareText(mid, meta, 'u')).toBe(
      'MITdle 🎲 18.701\nAlgebra I\n\n⬜ COMMON\n\n⬜ 🧮 Course 18\n\n900 EP · Rank #3,000\nu',
    );
  });

  it('shows Bottom for low classes', () => {
    expect(sharePercentile(0.4, 0.6)).toBe('Bottom 0.6%');
    expect(sharePercentile(5, 8.4)).toBe('Bottom 8%');
    expect(sharePercentile(20, 11)).toBeNull();
    expect(sharePercentile(99.96, 100)).toBe('Top 0.04%');
  });

  it('formatPct', () => {
    expect(formatPct(3.8)).toBe('4');
    expect(formatPct(0.0412)).toBe('0.041');
    expect(formatPct(0.04)).toBe('0.04');
  });
});
