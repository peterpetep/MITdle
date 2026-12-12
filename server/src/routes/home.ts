// OWNER: agent B (rolls). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /home[?view=showcase] → HomeResponse | HomeShowcaseResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { dayKey, msUntilNextDay } from '../game/day';
import { dayStats, todayRollOf, unreadCount, userRollTotals } from '../game/roll';
import { loadRollActivity } from '../lib/activity';
import { toRollView } from '../lib/views';
import type { HomeResponse, HomeShowcaseResponse } from '../types';

const routes = new Hono<AppEnv>();

routes.get('/home', async (c) => {
  const db = c.var.db;
  const user = c.var.user;
  const now = new Date();
  const day = dayKey(now);
  const { rollId, rollsToday } = await dayStats(db, day);
  const todayBestRoll = rollId ? await loadRollActivity(db, rollId, user?.id ?? null) : null;
  const showcase: HomeShowcaseResponse = { day, msUntilNext: msUntilNextDay(now), todayBestRoll, rollsToday };
  if (c.req.query('view') === 'showcase') return c.json(showcase);

  if (!user) {
    const body: HomeResponse = { ...showcase, todayRoll: null, lifetimeEp: 0, rollCount: 0, unreadNotifications: 0 };
    return c.json(body);
  }
  const [today, totals, unread] = await Promise.all([
    todayRollOf(db, user.id, day),
    userRollTotals(db, user.id),
    unreadCount(db, user.id),
  ]);
  const body: HomeResponse = {
    ...showcase,
    todayRoll: today ? toRollView(today, user.displayName) : null,
    lifetimeEp: totals.lifetimeEp,
    rollCount: totals.rollCount,
    unreadNotifications: unread,
  };
  return c.json(body);
});

export default routes;
