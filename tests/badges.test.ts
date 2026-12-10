import { describe, expect, it } from 'vitest';
import fixture from './fixtures/badge-classes.json';
import { STATIC_BADGES, NUMBER_BADGE_DEFS, charIndices } from '../badges/index';
import { departmentBadges } from '../badges/department';
import { LORE_BADGES } from '../badges/lore';
import { NUMBER_BADGES, numParts } from '../badges/number';
import type { MitClass } from '../badges/types';

const fx = fixture as unknown as Record<string, { match: MitClass[]; reject: MitClass[] }>;
const deptDefs = departmentBadges(Object.values(fx).flatMap((f) => [...f.match, ...f.reject]));
const ALL = [...STATIC_BADGES, ...NUMBER_BADGE_DEFS, ...LORE_BADGES];

describe('badge match/reject on real snapshot classes', () => {
  for (const d of [...ALL, ...deptDefs.filter((d) => fx[d.id])]) {
    it(d.id, () => {
      const f = fx[d.id];
      expect(f, `no fixture for ${d.id}`).toBeTruthy();
      for (const c of f.match) expect(d.check(c), `${c.id} should match`).toBe(true);
      for (const c of f.reject) expect(d.check(c), `${c.id} should reject`).toBe(false);
    });
  }
});

describe('number badges: hand-picked real ids', () => {
  const stub = (id: string) => ({ id, dept: id.split('.')[0] }) as MitClass;
  for (const d of NUMBER_BADGE_DEFS) {
    it(d.id, () => {
      expect(d.tests.match.length).toBeGreaterThanOrEqual(2);
      expect(d.tests.reject.length).toBeGreaterThanOrEqual(2);
      for (const id of d.tests.match) expect(d.check(stub(id)), id).toBe(true);
      for (const id of d.tests.reject) expect(d.check(stub(id)), id).toBe(false);
    });
  }
});

// Mirrors ChipRow: one chip per id character, '.' gets no chip.
const chips = (id: string) => [...id].filter((ch) => ch !== '.');
const lit = (b: string, id: string) => charIndices(b, id).map((i) => chips(id)[i]).join('');

describe('charIndices (chip indices, dot excluded)', () => {
  it('TRIPLE on 20.005 lights the three 0s', () => {
    expect(charIndices('TRIPLE', '20.005')).toEqual([1, 2, 3]);
    expect(lit('TRIPLE', '20.005')).toBe('000');
  });
  it('examples', () => {
    expect(charIndices('DEPT_21M', '21M.301')).toEqual([0, 1, 2]);
    expect(charIndices('ROUND_00', '1.200')).toEqual([2, 3]);
    expect(charIndices('PI', '4.314')).toEqual([1, 2, 3]);
    expect(charIndices('VARIANT', '6.100A')).toEqual([4]);
    expect(charIndices('PALINDROME', '1.771')).toEqual([0, 1, 2, 3]);
    expect(charIndices('LEVEL_U', '18.701')).toEqual([]);
    expect(lit('PAIR', '18.100A')).toBe('00');
    expect(lit('CODENAME', '1.THG')).toBe('THG');
  });
  it('range ids use the first number', () => {
    expect(charIndices('SPECIAL', '11.S950-11.S957')).toEqual([2]);
    expect(lit('SPECIAL', '11.S950-11.S957')).toBe('S');
  });
  it('every number badge lights exactly the chars its raw match points at', () => {
    for (const n of NUMBER_BADGES) {
      for (const id of n.tests.match) {
        const shown = id.split('-')[0];
        const raw = n.match(numParts(id)) ?? [];
        expect(raw.length, `${n.id} ${id}`).toBeGreaterThan(0);
        expect(lit(n.id, id), `${n.id} ${id}`).toBe(raw.map((i) => shown[i]).join(''));
        expect(charIndices(n.id, id).every((i) => i >= 0 && i < chips(id).length)).toBe(true);
      }
    }
  });
  it('contributors() uses the same chip indices', () => {
    const d = NUMBER_BADGE_DEFS.find((x) => x.id === 'TRIPLE')!;
    expect(d.contributors({ id: '20.005', dept: '20' } as MitClass)).toEqual({ type: 'chars', indices: [1, 2, 3] });
  });
});
