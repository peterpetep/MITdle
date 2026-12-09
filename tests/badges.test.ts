import { describe, expect, it } from 'vitest';
import fixture from './fixtures/badge-classes.json';
import { STATIC_BADGES, NUMBER_BADGE_DEFS, charIndices } from '../badges/index';
import { departmentBadges } from '../badges/department';
import type { MitClass } from '../badges/types';

const fx = fixture as unknown as Record<string, { match: MitClass[]; reject: MitClass[] }>;
const deptDefs = departmentBadges(Object.values(fx).flatMap((f) => [...f.match, ...f.reject]));
const ALL = [...STATIC_BADGES, ...NUMBER_BADGE_DEFS];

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

describe('charIndices', () => {
  it('never points at the dot', () => {
    for (const [b, id] of [['ROUND_00', '1.200'], ['PALINDROME', '1.771'], ['TRIPLE', '1.999'], ['DEPT_21M', '21M.301']] as const) {
      const idx = charIndices(b, id);
      expect(idx.length).toBeGreaterThan(0);
      for (const i of idx) expect(id[i]).not.toBe('.');
    }
  });
  it('examples', () => {
    expect(charIndices('DEPT_21M', '21M.301')).toEqual([0, 1, 2]);
    expect(charIndices('ROUND_00', '1.200')).toEqual([3, 4]);
    expect(charIndices('PI', '4.314')).toEqual([2, 3, 4]);
    expect(charIndices('VARIANT', '6.100A')).toEqual([5]);
    expect(charIndices('PALINDROME', '1.771')).toEqual([0, 2, 3, 4]);
    expect(charIndices('LEVEL_U', '18.701')).toEqual([]);
  });
  it('range ids use the first number', () => {
    expect(charIndices('SPECIAL', '11.S950-11.S957')).toEqual([3]);
  });
});
