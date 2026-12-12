// OWNER: agent B (rolls). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /stats/global[?reverse=true] → GlobalStatsResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { dayKey } from '../game/day';
import { dayStats } from '../game/roll';
import { loadRollActivity } from '../lib/activity';
import type { GlobalStatsResponse } from '../types';

const routes = new Hono<AppEnv>();

routes.get('/stats/global', async (c) => {
  const reverse = ['true', '1'].includes(c.req.query('reverse') ?? '');
  const day = dayKey();
  const { rollId, rollsToday } = await dayStats(c.var.db, day, reverse);
  const roll = rollId ? await loadRollActivity(c.var.db, rollId, c.var.user?.id ?? null) : null;
  const body: GlobalStatsResponse = { day, rollsToday, roll };
  return c.json(body);
});

export default routes;
