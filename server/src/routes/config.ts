// OWNER: lead. Public runtime config + health.
import { Hono } from 'hono';
import { sql } from 'drizzle-orm';
import type { AppEnv } from '../context';
import { env } from '../env';
import { gameData } from '../game/classes';
import type { ConfigResponse, HealthResponse } from '../types';

const routes = new Hono<AppEnv>();

routes.get('/health', async (c) => {
  let db: HealthResponse['db'] = 'up';
  try {
    await c.var.db.execute(sql`select 1`);
  } catch {
    db = 'down';
  }
  let dataVersion: string | null = null;
  let classes = 0;
  try {
    const d = gameData();
    dataVersion = d.dataVersion;
    classes = d.classes.length;
  } catch {
    /* data missing → unhealthy */
  }
  const body: HealthResponse = { ok: db === 'up' && classes > 0, db, dataVersion, classes, time: new Date().toISOString() };
  c.header('Cache-Control', 'no-store');
  return c.json(body, body.ok ? 200 : 503);
});

routes.get('/config', (c) => {
  const body: ConfigResponse = {
    vapidPublicKey: env.VAPID_PUBLIC_KEY || null,
    guestRollClaimingEnabled: env.GUEST_ROLL_CLAIMING_ENABLED,
    dailyResetTz: env.DAILY_RESET_TZ,
    dataVersion: gameData().dataVersion,
  };
  return c.json(body);
});

export default routes;
