// Day boundaries in America/New_York (§6.1). DST-correct.

export const TIME_ZONE = 'America/New_York';

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23',
});

function nyParts(ms: number) {
  const o: Record<string, number> = {};
  for (const p of partsFmt.formatToParts(new Date(ms))) {
    if (p.type !== 'literal') o[p.type] = Number(p.value);
  }
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** NY wall-clock minus UTC, in ms, at instant `ms` (e.g. −5h in winter). */
function nyOffset(ms: number): number {
  const p = nyParts(ms);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(ms / 1000) * 1000;
}

/** `YYYY-MM-DD` in New York. */
export function dayKey(now: Date = new Date()): string {
  const p = nyParts(now.getTime());
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** UTC instant of the next 00:00 in New York after `now`. */
export function nextDayStart(now: Date = new Date()): number {
  const p = nyParts(now.getTime());
  const wallMidnight = Date.UTC(p.year, p.month - 1, p.day + 1); // next date, 00:00 wall
  let guess = wallMidnight - nyOffset(now.getTime());
  for (let i = 0; i < 3; i++) guess = wallMidnight - nyOffset(guess);
  return guess;
}

/** ms until the next 00:00 in New York (23h / 25h days handled). */
export function msUntilNextDay(now: Date = new Date()): number {
  return nextDayStart(now) - now.getTime();
}
