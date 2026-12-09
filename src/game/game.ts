// Data loading + daily roll (§6.1).
import type { ClassRecord, Meta, RollView } from '../shared/types';
import { dayKey, msUntilNextDay } from './day';
import { pickIndex } from './roll';
import { getToday, saveRoll, lifetimeEp, type HistoryEntry } from './storage';

export interface GameData { classes: ClassRecord[]; meta: Meta }

let dataPromise: Promise<GameData> | null = null;

/** Fetches classes.json + meta.json once (cached for the page's lifetime). */
export function loadData(): Promise<GameData> {
  if (!dataPromise) {
    const base = import.meta.env.BASE_URL;
    const get = async <T>(f: string): Promise<T> => {
      const r = await fetch(`${base}data/${f}`);
      if (!r.ok) throw new Error(`Failed to load ${f}: ${r.status}`);
      return r.json() as Promise<T>;
    };
    dataPromise = Promise.all([get<ClassRecord[]>('classes.json'), get<Meta>('meta.json')])
      .then(([classes, meta]) => ({ classes, meta }))
      .catch((e) => { dataPromise = null; throw e; });
  }
  return dataPromise;
}

export interface DebugFlags { debug: boolean; classId: string | null }

/** Reads ?debug=1 and ?class=<id> from location.search and the hash query (HashRouter). */
export function debugFlags(search?: string): DebugFlags {
  let q = search;
  if (q === undefined) {
    if (typeof location === 'undefined') q = '';
    else {
      const h = location.hash.indexOf('?');
      q = location.search + (h >= 0 ? '&' + location.hash.slice(h + 1) : '');
    }
  }
  const p = new URLSearchParams(q.replace(/^\?/, ''));
  return { debug: p.get('debug') === '1', classId: p.get('class') };
}

export class AlreadyRolledError extends Error {
  constructor(public entry: HistoryEntry) {
    super(`Already rolled today (${entry.date}: ${entry.classId})`);
    this.name = 'AlreadyRolledError';
  }
}

export function findClass(classes: ClassRecord[], id: string): ClassRecord | undefined {
  return classes.find((c) => c.id === id || c.al.includes(id));
}

export function makeEntry(cls: ClassRecord, meta: Meta, date: string): HistoryEntry {
  return {
    date,
    classId: cls.id,
    snapshot: { title: cls.t, badges: [...cls.b], scoring: [...cls.s], ep: cls.ep, tier: cls.tr, pc: cls.pc, bp: cls.bp, rk: cls.rk },
    dataVersion: meta.generatedAt,
  };
}

export interface RollOptions { now?: Date; search?: string }

/**
 * Rolls today's class. Persists BEFORE returning (so a refresh mid-animation can't reroll).
 * Throws AlreadyRolledError if today is already rolled, unless ?debug=1.
 * ?class=<id> forces that class and is never persisted; ?debug=1 never persists either.
 */
export function rollToday(classes: ClassRecord[], meta: Meta, opts: RollOptions = {}): HistoryEntry {
  if (!classes.length) throw new Error('rollToday: no classes');
  const date = dayKey(opts.now);
  const flags = debugFlags(opts.search);

  if (flags.classId) {
    const forced = findClass(classes, flags.classId);
    if (forced) return makeEntry(forced, meta, date);
  }
  if (!flags.debug) {
    const existing = getToday(date);
    if (existing) throw new AlreadyRolledError(existing);
  }
  const entry = makeEntry(classes[pickIndex(classes.length)], meta, date);
  if (!flags.debug) saveRoll(entry);
  return entry;
}

/**
 * RollView for an entry. Renders from the snapshot (§6.2) so a data rebuild
 * never changes a past roll; other fields come from the current record if present.
 */
export function toRollView(entry: HistoryEntry, classes: ClassRecord[], meta: Meta, now: Date = new Date()): RollView {
  const cur = findClass(classes, entry.classId);
  const s = entry.snapshot;
  const cls: ClassRecord = {
    id: entry.classId,
    al: cur?.al ?? [],
    d: cur?.d ?? entry.classId.split('.')[0],
    t: s.title,
    x: cur?.x ?? '',
    b: s.badges,
    s: s.scoring,
    f: cur?.f ?? {},
    ep: s.ep, pc: s.pc, bp: s.bp, rk: s.rk, tr: s.tier,
  };
  return { cls, meta, lifetimeEp: lifetimeEp(), msUntilNext: msUntilNextDay(now) };
}
