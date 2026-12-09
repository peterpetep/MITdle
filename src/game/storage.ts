// localStorage schema "mitdle_v1" (§6.2) with in-memory fallback.
import type { Tier } from '../shared/types';
import { dayKey as currentDayKey } from './day';

export const STORAGE_KEY = 'mitdle_v1';

export interface Snapshot {
  title: string;
  badges: string[];
  scoring: string[];
  ep: number;
  tier: Tier;
  pc: number;
  bp: number;
  rk: number;
}

export interface HistoryEntry {
  date: string;        // dayKey
  classId: string;
  snapshot: Snapshot;
  dataVersion: string; // meta.generatedAt
}

export interface StoreV1 {
  history: HistoryEntry[];
  lifetimeEp: number;
}

let memory: StoreV1 | null = null;

function empty(): StoreV1 {
  return { history: [], lifetimeEp: 0 };
}

function valid(s: unknown): s is StoreV1 {
  return !!s && typeof s === 'object' && Array.isArray((s as StoreV1).history)
    && typeof (s as StoreV1).lifetimeEp === 'number';
}

/**
 * Rolls made while the site shipped the 5-class placeholder dataset (meta.generatedAt
 * ending in "-FAKE") aren't real rolls: drop them so the player can roll again.
 */
function dropPlaceholderRolls(s: StoreV1): StoreV1 {
  const fake = s.history.filter((h) => typeof h.dataVersion === 'string' && h.dataVersion.endsWith('-FAKE'));
  if (!fake.length) return s;
  const cleaned: StoreV1 = {
    history: s.history.filter((h) => !fake.includes(h)),
    lifetimeEp: Math.max(0, s.lifetimeEp - fake.reduce((t, h) => t + (h.snapshot?.ep ?? 0), 0)),
  };
  writeStore(cleaned);
  return cleaned;
}

export function readStore(): StoreV1 {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw != null) {
      const parsed = JSON.parse(raw);
      if (valid(parsed)) return dropPlaceholderRolls(parsed);
    }
  } catch {
    /* unavailable or corrupt: fall back to memory */
  }
  return memory ? structuredClone(memory) : empty();
}

export function writeStore(s: StoreV1): void {
  memory = structuredClone(s);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* in-memory only */
  }
}

/** Today's entry (or the entry for `today` if given). */
export function getToday(today: string = currentDayKey()): HistoryEntry | null {
  return readStore().history.find((h) => h.date === today) ?? null;
}

/** Appends (or replaces same-date) entry and adds its EP to lifetime. */
export function saveRoll(entry: HistoryEntry): void {
  const s = readStore();
  const prev = s.history.find((h) => h.date === entry.date);
  if (prev) {
    s.lifetimeEp -= prev.snapshot.ep;
    s.history = s.history.filter((h) => h !== prev);
  }
  s.history.push(entry);
  s.history.sort((a, b) => a.date.localeCompare(b.date));
  s.lifetimeEp += entry.snapshot.ep;
  writeStore(s);
}

export function lifetimeEp(): number {
  return readStore().lifetimeEp;
}

/** Most recent entry strictly before `today`. */
export function lastRollBefore(today: string = currentDayKey()): HistoryEntry | null {
  const prior = readStore().history.filter((h) => h.date < today);
  return prior.length ? prior[prior.length - 1] : null;
}

/** Test helper: drops the in-memory fallback copy. */
export function _resetMemory(): void {
  memory = null;
}
