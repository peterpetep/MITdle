// The class dex: every class grouped by course (cross-listed classes appear in each of
// their courses), rarest first inside a course. Pure helpers shared by the guest and
// signed-in dex pages and the result screen's "new in your dex" tag.
import type { ClassRecord, Meta, Tier } from './types';

/** One collected class: the roll numbers it was rolled on (ascending). */
export interface DexEntry {
  classId: string;
  rollNumbers: number[];
  firstCollectedAt: string;
}

export interface DexSlot {
  cls: ClassRecord;
  /** The number this class has in this course (an alias for cross-listed courses). */
  number: string;
  /** Every number of the class except `number`, canonical first. */
  others: string[];
}

export interface DexCourse {
  code: string;
  /** "Course 6" for numbered courses, the code otherwise. */
  label: string;
  name: string;
  emoji: string;
  /** Rarest first (EP descending, then subject number). */
  slots: DexSlot[];
}

/** A user's collection resolved against the current dataset. */
export interface Collection {
  /** Canonical class id → merged entry. */
  byId: Map<string, DexEntry>;
  /** Rolled classes that are no longer in the dataset under any number. */
  retired: DexEntry[];
}

export const deptOf = (number: string) => number.split('.')[0]!;

/** Numbered courses first (1, 2, … 21A, 21G, … 24), then letter codes alphabetically. */
export function compareCourses(a: string, b: string): number {
  const na = /^\d+/.exec(a)?.[0];
  const nb = /^\d+/.exec(b)?.[0];
  if (na && nb) return Number(na) - Number(nb) || a.localeCompare(b);
  if (na) return -1;
  if (nb) return 1;
  return a.localeCompare(b);
}

const compareNumbers = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

export function buildCourses(classes: ClassRecord[], meta: Meta): DexCourse[] {
  const byCode = new Map<string, DexSlot[]>();
  for (const cls of classes) {
    const numbers = [cls.id, ...cls.al];
    for (const number of numbers) {
      const code = deptOf(number);
      let slots = byCode.get(code);
      if (!slots) byCode.set(code, (slots = []));
      // A class lists at most one number per course; keep the first if that ever changes.
      if (slots.some((s) => s.cls === cls)) continue;
      slots.push({ cls, number, others: numbers.filter((n) => n !== number) });
    }
  }
  const badge = new Map(meta.badges.map((b) => [b.id, b]));
  return [...byCode.entries()]
    .sort(([a], [b]) => compareCourses(a, b))
    .map(([code, slots]) => {
      const b = badge.get(`DEPT_${code}`);
      return {
        code,
        label: b?.label ?? (/^\d/.test(code) ? `Course ${code}` : code),
        name: meta.deptNames[code] ?? b?.description ?? code,
        emoji: b?.emoji ?? '🏫',
        slots: slots.sort((x, y) => y.cls.ep - x.cls.ep || compareNumbers(x.number, y.number)),
      };
    });
}

/** Any number (canonical or alias) → canonical class id. */
export function numberIndex(classes: ClassRecord[]): Map<string, string> {
  const idx = new Map<string, string>();
  for (const c of classes) for (const n of c.al) idx.set(n, c.id);
  for (const c of classes) idx.set(c.id, c.id); // canonical ids win over aliases
  return idx;
}

/** Maps rolled ids to today's classes; rolls of one class under two numbers merge. */
export function resolveCollection(entries: DexEntry[], index: Map<string, string>): Collection {
  const byId = new Map<string, DexEntry>();
  const retired: DexEntry[] = [];
  for (const e of entries) {
    const id = index.get(e.classId);
    if (!id) {
      retired.push(e);
      continue;
    }
    const prev = byId.get(id);
    byId.set(
      id,
      prev
        ? {
            classId: id,
            rollNumbers: [...prev.rollNumbers, ...e.rollNumbers].sort((a, b) => a - b),
            firstCollectedAt: prev.firstCollectedAt < e.firstCollectedAt ? prev.firstCollectedAt : e.firstCollectedAt,
          }
        : { ...e, classId: id },
    );
  }
  return { byId, retired };
}

/** Guest history (oldest first) → dex entries; roll numbers are 1-based history positions. */
export function entriesFromHistory(history: { date: string; classId: string }[]): DexEntry[] {
  const out = new Map<string, DexEntry>();
  [...history]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((h, i) => {
      const e = out.get(h.classId);
      if (e) e.rollNumbers.push(i + 1);
      else out.set(h.classId, { classId: h.classId, rollNumbers: [i + 1], firstCollectedAt: h.date });
    });
  return [...out.values()];
}

/** How many times the class had been rolled up to and including roll `rollNumber` (1 = new). */
export function timesCollected(collection: Collection, index: Map<string, string>, classId: string, rollNumber: number): number {
  const id = index.get(classId) ?? classId;
  const e = collection.byId.get(id) ?? collection.retired.find((r) => r.classId === classId);
  const before = e ? e.rollNumbers.filter((n) => n < rollNumber).length : 0;
  return before + 1;
}

export interface CourseProgress {
  collected: number;
  total: number;
}

export function courseProgress(course: DexCourse, collection: Collection): CourseProgress {
  return { collected: course.slots.filter((s) => collection.byId.has(s.cls.id)).length, total: course.slots.length };
}

/** Collected / total classes per card tier, across the whole dataset. */
export function tierProgress(classes: ClassRecord[], collection: Collection): Record<Tier, CourseProgress> {
  const out = {} as Record<Tier, CourseProgress>;
  for (const c of classes) {
    const p = (out[c.tr] ??= { collected: 0, total: 0 });
    p.total++;
    if (collection.byId.has(c.id)) p.collected++;
  }
  return out;
}

/** timesCollected for a guest history entry (roll numbers are history positions). */
export function timesInHistory(
  history: { date: string; classId: string }[],
  entry: { date: string; classId: string },
  index: Map<string, string>,
): number {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const at = sorted.findIndex((h) => h.date === entry.date);
  const rollNumber = at < 0 ? sorted.length + 1 : at + 1;
  return timesCollected(resolveCollection(entriesFromHistory(sorted), index), index, entry.classId, rollNumber);
}

/** An uncollected slot's number: the course and first character after the dot, e.g. 18.062 → "18.0??". */
export function maskNumber(number: string): string {
  const first = number.split('-')[0]!;
  const dot = first.indexOf('.');
  if (dot < 0) return first.replace(/./g, '?');
  const tail = first.slice(dot + 1);
  return `${first.slice(0, dot + 1)}${tail.slice(0, 1)}${'?'.repeat(Math.max(tail.length - 1, 1))}`;
}
