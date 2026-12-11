// Day boundaries in America/New_York by default (§6.1). DST-correct.
// The server passes DAILY_RESET_TZ; the client always uses the default.

export const TIME_ZONE = 'America/New_York';

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFmt(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(tz, f);
  }
  return f;
}

function tzParts(ms: number, tz: string) {
  const o: Record<string, number> = {};
  for (const p of partsFmt(tz).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') o[p.type] = Number(p.value);
  }
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Wall-clock minus UTC, in ms, at instant `ms` (e.g. −5h in NY winter). */
function tzOffset(ms: number, tz: string): number {
  const p = tzParts(ms, tz);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(ms / 1000) * 1000;
}

/** `YYYY-MM-DD` in `tz` (New York by default). */
export function dayKey(now: Date = new Date(), tz: string = TIME_ZONE): string {
  const p = tzParts(now.getTime(), tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** UTC instant of the next 00:00 in `tz` after `now`. */
export function nextDayStart(now: Date = new Date(), tz: string = TIME_ZONE): number {
  const p = tzParts(now.getTime(), tz);
  const wallMidnight = Date.UTC(p.year, p.month - 1, p.day + 1); // next date, 00:00 wall
  let guess = wallMidnight - tzOffset(now.getTime(), tz);
  for (let i = 0; i < 3; i++) guess = wallMidnight - tzOffset(guess, tz);
  return guess;
}

/** ms until the next 00:00 in `tz` (23h / 25h days handled). */
export function msUntilNextDay(now: Date = new Date(), tz: string = TIME_ZONE): number {
  return nextDayStart(now, tz) - now.getTime();
}
