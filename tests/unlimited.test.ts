import { beforeEach, describe, expect, it } from 'vitest';
import { recordUnlimitedRoll, readUnlimited, UNLIMITED_STORAGE_KEY, _resetUnlimitedMemory } from '../src/unlimited/storage';
import { STORAGE_KEY } from '../src/game/storage';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

describe('unlimited storage', () => {
  let ls: MemStorage;
  beforeEach(() => {
    ls = new MemStorage();
    (globalThis as any).localStorage = ls;
    _resetUnlimitedMemory();
  });

  it('uses its own key, separate from the daily game', () => {
    expect(UNLIMITED_STORAGE_KEY).not.toBe(STORAGE_KEY);
  });

  it('never reads or writes the daily store', () => {
    const daily = JSON.stringify({ history: [{ date: '2026-12-10', classId: '18.701' }], lifetimeEp: 4812 });
    ls.setItem(STORAGE_KEY, daily);
    recordUnlimitedRoll('6.1210', 500);
    recordUnlimitedRoll('8.01', 9000);
    expect(ls.getItem(STORAGE_KEY)).toBe(daily);
    expect([...ls.m.keys()].sort()).toEqual([STORAGE_KEY, UNLIMITED_STORAGE_KEY].sort());
  });

  it('accumulates rolls, EP and best roll', () => {
    recordUnlimitedRoll('6.1210', 500);
    recordUnlimitedRoll('8.01', 9000);
    recordUnlimitedRoll('18.06', 100);
    expect(readUnlimited()).toEqual({ rolls: 3, lifetimeEp: 9600, best: { classId: '8.01', ep: 9000 } });
  });
});
