// Unlimited mode keeps its own localStorage key. It never reads or writes "mitdle_v1",
// so rolling here cannot affect the daily game's roll, history or lifetime EP.

export const UNLIMITED_STORAGE_KEY = 'mitdle_unlimited_v1';

export interface UnlimitedStore {
  rolls: number;
  lifetimeEp: number;
  best: { classId: string; ep: number } | null;
}

let memory: UnlimitedStore | null = null;

const empty = (): UnlimitedStore => ({ rolls: 0, lifetimeEp: 0, best: null });

function valid(s: unknown): s is UnlimitedStore {
  return !!s && typeof s === 'object'
    && typeof (s as UnlimitedStore).rolls === 'number'
    && typeof (s as UnlimitedStore).lifetimeEp === 'number';
}

export function readUnlimited(): UnlimitedStore {
  try {
    const raw = globalThis.localStorage?.getItem(UNLIMITED_STORAGE_KEY);
    if (raw != null) {
      const parsed = JSON.parse(raw);
      if (valid(parsed)) return parsed;
    }
  } catch {
    /* unavailable or corrupt: fall back to memory */
  }
  return memory ? structuredClone(memory) : empty();
}

function writeUnlimited(s: UnlimitedStore): void {
  memory = structuredClone(s);
  try {
    globalThis.localStorage?.setItem(UNLIMITED_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* in-memory only */
  }
}

/** Records one unlimited roll and returns the updated totals. */
export function recordUnlimitedRoll(classId: string, ep: number): UnlimitedStore {
  const s = readUnlimited();
  s.rolls += 1;
  s.lifetimeEp += ep;
  if (!s.best || ep > s.best.ep) s.best = { classId, ep };
  writeUnlimited(s);
  return s;
}

/** Test helper. */
export function _resetUnlimitedMemory(): void {
  memory = null;
}
