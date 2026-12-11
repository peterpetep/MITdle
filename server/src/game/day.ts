// Server-side day helpers: the client's day.ts, bound to DAILY_RESET_TZ.
import { dayKey as dayKeyIn, msUntilNextDay as msUntilIn, nextDayStart as nextIn } from '../../../src/game/day';
import { env } from '../env';

export const dayKey = (now: Date = new Date()) => dayKeyIn(now, env.DAILY_RESET_TZ);
export const msUntilNextDay = (now: Date = new Date()) => msUntilIn(now, env.DAILY_RESET_TZ);
export const nextDayStart = (now: Date = new Date()) => nextIn(now, env.DAILY_RESET_TZ);
