// Badge levels and sets (§8.2, §8.3). No database.
import { describe, expect, it } from 'vitest';
import { badgeLevel, nextLevelAt, MAX_BADGE_LEVEL } from '../src/badges/levels';
import { BADGE_SETS, completedSetCount } from '../src/badges/sets';
import { setViews } from '../src/badges/collection';
import { loadGameData } from '../src/game/classes';
import { BADGE_LEVEL_THRESHOLDS } from '../src/types';

describe('badge levels', () => {
  it('level = number of thresholds ≤ earn count', () => {
    expect(badgeLevel(0)).toBe(0);
    expect(badgeLevel(1)).toBe(1);
    expect(badgeLevel(2)).toBe(2);
    expect(badgeLevel(3)).toBe(2);
    expect(badgeLevel(4)).toBe(3);
    expect(badgeLevel(19)).toBe(5);
    expect(badgeLevel(20)).toBe(6);
    expect(badgeLevel(17710)).toBe(20);
    expect(badgeLevel(1e9)).toBe(MAX_BADGE_LEVEL);
  });

  it('next level threshold, null at max', () => {
    expect(nextLevelAt(0)).toBe(1);
    expect(nextLevelAt(1)).toBe(2);
    expect(nextLevelAt(5)).toBe(7);
    expect(nextLevelAt(17710)).toBeNull();
    for (const t of BADGE_LEVEL_THRESHOLDS) expect(badgeLevel(t)).toBe(badgeLevel(t - 1) + 1);
  });
});

describe('badge sets', () => {
  const meta = loadGameData().meta;
  const ids = new Set(meta.badges.map((b) => b.id));

  it('every set badge id exists in meta.json', () => {
    for (const s of BADGE_SETS) for (const id of s.badgeIds) expect(ids, `${s.id}: ${id}`).toContain(id);
  });

  it('set ids are unique and sets are non-empty', () => {
    expect(new Set(BADGE_SETS.map((s) => s.id)).size).toBe(BADGE_SETS.length);
    for (const s of BADGE_SETS) expect(s.badgeIds.length).toBeGreaterThan(0);
  });

  it('counts complete sets', () => {
    expect(completedSetCount(new Set())).toBe(0);
    expect(completedSetCount(new Set(['LEVEL_U', 'LEVEL_G', 'LEGEND', 'GIR']))).toBe(2);
    const v = setViews(new Set(['LEVEL_U']));
    expect(v.find((s) => s.id === 'both-sides')).toMatchObject({ earned: 1, complete: false });
    expect(completedSetCount(ids)).toBe(BADGE_SETS.length);
  });
});
