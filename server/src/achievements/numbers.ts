// Subject-number helpers for the number-based achievements (§8.4).
// Ids look like "18.701", "6.100A", "21M.301", "2.S790-2.S792" or "8.381, 8.382";
// ranges and lists use their first number.

export interface SubjectNumber {
  /** Course part before the dot, e.g. "18", "21M". */
  course: string;
  /** Part after the dot, e.g. "701", "S790", "100A". */
  tail: string;
  /** All digits of the number, e.g. "18701". */
  digits: string;
}

export function parseSubject(classId: string): SubjectNumber {
  const first = classId.split(/[-,\s]/)[0] ?? classId;
  const dot = first.indexOf('.');
  const course = dot < 0 ? first : first.slice(0, dot);
  const tail = dot < 0 ? '' : first.slice(dot + 1);
  return { course, tail, digits: first.replace(/\D/g, '') };
}

/** Numeric value of the tail's digits (8.01 → 1, 6.100A → 100), or null when it has none. */
export function tailValue(s: SubjectNumber): number | null {
  const d = s.tail.replace(/\D/g, '');
  return d ? Number.parseInt(d, 10) : null;
}

/** Last character of the number if it is a digit, else null (6.100A → null). */
export function endingDigit(s: SubjectNumber): string | null {
  const last = s.tail.at(-1) ?? s.course.at(-1);
  return last && /\d/.test(last) ? last : null;
}

/** Same digits in a different order (18.06 → 16.08). */
export function isRemix(a: SubjectNumber, b: SubjectNumber): boolean {
  if (!a.digits || a.digits === b.digits || a.digits.length !== b.digits.length) return false;
  const sort = (s: string) => [...s].sort().join('');
  return sort(a.digits) === sort(b.digits);
}

/** Same course, tails equal except the last digit, which differs by one (18.701 → 18.702). */
export function isNeighbor(a: SubjectNumber, b: SubjectNumber): boolean {
  if (a.course !== b.course || a.tail.length !== b.tail.length || !a.tail) return false;
  if (a.tail.slice(0, -1) !== b.tail.slice(0, -1)) return false;
  const x = a.tail.at(-1)!;
  const y = b.tail.at(-1)!;
  return /\d/.test(x) && /\d/.test(y) && Math.abs(Number(x) - Number(y)) === 1;
}

/** Course = month and the tail starts with the day (Dec 9: 12.9xx or 12.09x). `day` is YYYY-MM-DD. */
export function isOnThisDay(s: SubjectNumber, day: string): boolean {
  const month = Number(day.slice(5, 7));
  const dom = Number(day.slice(8, 10));
  if (s.course !== String(month)) return false;
  return s.tail.startsWith(String(dom)) || s.tail.startsWith(String(dom).padStart(2, '0'));
}

/** Digits contain the year's last two digits. `day` is YYYY-MM-DD. */
export function isYearbook(s: SubjectNumber, day: string): boolean {
  return s.digits.includes(day.slice(2, 4));
}

/** 0 = no 727, 1 = digits contain 727, 2 = the digits are exactly 727. */
export function wysiLevel(s: SubjectNumber): number {
  if (s.digits === '727') return 2;
  return s.digits.includes('727') ? 1 : 0;
}
