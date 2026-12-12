// Server-side day helpers: the client's day.ts, bound to DAILY_RESET_TZ.
import { dayKey as dayKeyIn, msUntilNextDay as msUntilIn, nextDayStart as nextIn } from '../../../src/game/day';
import { env } from '../env';

export const dayKey = (now: Date = new Date()) => dayKeyIn(now, env.DAILY_RESET_TZ);
export const msUntilNextDay = (now: Date = new Date()) => msUntilIn(now, env.DAILY_RESET_TZ);
export const nextDayStart = (now: Date = new Date()) => nextIn(now, env.DAILY_RESET_TZ);

/** Monday (`YYYY-MM-DD`) of the Mon–Sun week containing `day` (§7.4 "This Week"). */
export function weekStartKey(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const dow = new Date(t).getUTCDay(); // 0 = Sunday
  return new Date(t - ((dow + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
}
