import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { ClassRecord, Meta } from '../src/shared/types';

function fakeLocalStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
}

const mk = (id: string, ep: number): ClassRecord => ({
  id, al: [], d: id.split('.')[0], t: `Class ${id}`, x: '', b: ['A'], s: ['A'], f: {},
  ep, pc: 50, bp: 51, rk: 10, tr: 'uncommon',
});
const classes = Array.from({ length: 50 }, (_, i) => mk(`18.${700 + i}`, 1000 + i));
const meta: Meta = { generatedAt: 'v1', N: 50, badges: [], deptNames: {} };
const now = new Date('2027-02-01T15:00:00Z');

async function fresh() {
  vi.resetModules(); // simulates a page reload: module state is gone, localStorage persists
  return import('../src/game/index');
}

describe('pickIndex', () => {
  it('stays in range', async () => {
    const { pickIndex } = await fresh();
    for (let i = 0; i < 2000; i++) {
      const x = pickIndex(7);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(7);
    }
    expect(pickIndex(1)).toBe(0);
    expect(() => pickIndex(0)).toThrow();
  });
});

describe('rollToday', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeLocalStorage());
  });

  it('roll → reload → same class; persisted before returning', async () => {
    let g = await fresh();
    const e = g.rollToday(classes, meta, { now, search: '' });
    expect(g.getToday('2027-02-01')?.classId).toBe(e.classId);
    expect(g.lifetimeEp()).toBe(e.snapshot.ep);

    g = await fresh();
    const again = g.getToday('2027-02-01');
    expect(again?.classId).toBe(e.classId);
    expect(again?.dataVersion).toBe('v1');
    expect(g.lifetimeEp()).toBe(e.snapshot.ep);
  });

  it('blocks a second roll the same day', async () => {
    let g = await fresh();
    const e = g.rollToday(classes, meta, { now, search: '' });
    g = await fresh();
    let err: unknown;
    try { g.rollToday(classes, meta, { now, search: '' }); } catch (x) { err = x; }
    expect(err).toBeInstanceOf(g.AlreadyRolledError);
    expect((err as InstanceType<typeof g.AlreadyRolledError>).entry.classId).toBe(e.classId);
  });

  it('allows a roll the next NY day and accumulates EP', async () => {
    const g = await fresh();
    const a = g.rollToday(classes, meta, { now, search: '' });
    const b = g.rollToday(classes, meta, { now: new Date('2027-02-02T05:00:00Z'), search: '' });
    expect(b.date).toBe('2027-02-02');
    expect(g.lifetimeEp()).toBe(a.snapshot.ep + b.snapshot.ep);
    expect(g.lastRollBefore('2027-02-02')?.date).toBe('2027-02-01');
    expect(g.lastRollBefore('2027-02-01')).toBeNull();
  });

  it('?debug=1 allows rerolls and does not persist', async () => {
    const g = await fresh();
    g.rollToday(classes, meta, { now, search: '' });
    const before = g.lifetimeEp();
    g.rollToday(classes, meta, { now, search: '?debug=1' });
    g.rollToday(classes, meta, { now, search: '?debug=1' });
    expect(g.lifetimeEp()).toBe(before);
  });

  it('?class=<id> forces the class and does not persist', async () => {
    const g = await fresh();
    const e = g.rollToday(classes, meta, { now, search: '?class=18.712' });
    expect(e.classId).toBe('18.712');
    expect(g.getToday('2027-02-01')).toBeNull();
    expect(g.lifetimeEp()).toBe(0);
  });

  it('falls back to memory when localStorage throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    });
    const g = await fresh();
    const e = g.rollToday(classes, meta, { now, search: '' });
    expect(g.getToday('2027-02-01')?.classId).toBe(e.classId);
    expect(() => g.rollToday(classes, meta, { now, search: '' })).toThrow(g.AlreadyRolledError);
  });

  it('toRollView renders from snapshot', async () => {
    const g = await fresh();
    const e = g.rollToday(classes, meta, { now, search: '?class=18.701' });
    const changed = classes.map((c) => (c.id === '18.701' ? { ...c, ep: 99999, t: 'Renamed' } : c));
    const v = g.toRollView(e, changed, meta, now);
    expect(v.cls.ep).toBe(1001);
    expect(v.cls.t).toBe('Class 18.701');
    expect(v.msUntilNext).toBe(14 * 3_600_000);
  });
});

describe('placeholder-data rolls', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeLocalStorage());
  });

  it('drops a roll saved from the fake dataset so today can be rolled again', async () => {
    const g = await fresh();
    const fakeMeta: Meta = { ...meta, generatedAt: '2026-12-09T00:00:00.000Z-FAKE' };
    g.rollToday(classes, fakeMeta, { now });
    expect(JSON.parse(localStorage.getItem(g.STORAGE_KEY)!).history).toHaveLength(1);
    const g2 = await fresh();
    expect(g2.getToday(g2.dayKey(now))).toBeNull();
    expect(g2.lifetimeEp()).toBe(0);
    expect(() => g2.rollToday(classes, meta, { now })).not.toThrow();
    expect(g2.getToday(g2.dayKey(now))?.dataVersion).toBe('v1');
  });
});
