// Worker process (§11.4): pg-boss job handlers + cron. Same image as the app.
import { lt, or, isNotNull, sql } from 'drizzle-orm';
import type { Job } from 'pg-boss';
import { env } from './env';
import { closeDb, getDb } from './db/client';
import { runMigrations } from './db/migrate';
import { magicLinks, notifications, sessions } from './db/schema';
import { loadGameData } from './game/classes';
import { processUser } from './achievements/process';
import { getBoss, JOBS, stopBoss, type JobName, type JobPayloads } from './lib/jobs';
import { sendNotificationPush } from './lib/push';

type Handler<N extends JobName> = (data: JobPayloads[N], job: Job<JobPayloads[N]>) => Promise<void>;

/**
 * Job handlers. Agents replace their stubs:
 *   achievements.process / achievements.reconcile → agent D
 *   notify.push → agent C
 *   totals.refresh → agent B (the version below is a correct full rebuild; keep or optimize)
 */
export const handlers: { [N in JobName]: Handler<N> } = {
  'achievements.process': async ({ userId }) => {
    await processUser(getDb(), userId);
  },
  'achievements.reconcile': async ({ userId }) => {
    await processUser(getDb(), userId, { reconcile: true });
  },
  'notify.push': async ({ notificationId }) => {
    const r = await sendNotificationPush(getDb(), notificationId);
    // Transient push-service errors: throw so pg-boss retries (dead endpoints are already pruned).
    if (r.failed > 0 && r.sent === 0) throw new Error(`push failed for ${r.failed} subscription(s)`);
  },

  'totals.refresh': async () => {
    await getDb().execute(sql`
      INSERT INTO user_totals (user_id, lifetime_ep, rolls, badges, updated_at)
      SELECT u.id,
             COALESCE((SELECT sum(r.ep) FROM rolls r WHERE r.user_id = u.id), 0),
             (SELECT count(*) FROM rolls r WHERE r.user_id = u.id),
             (SELECT count(*) FROM user_badges b WHERE b.user_id = u.id),
             now()
      FROM users u
      ON CONFLICT (user_id) DO UPDATE
        SET lifetime_ep = EXCLUDED.lifetime_ep, rolls = EXCLUDED.rolls,
            badges = EXCLUDED.badges, updated_at = now()
        WHERE (user_totals.lifetime_ep, user_totals.rolls, user_totals.badges)
              IS DISTINCT FROM (EXCLUDED.lifetime_ep, EXCLUDED.rolls, EXCLUDED.badges)`);
  },

  cleanup: async () => {
    const db = getDb();
    const now = new Date();
    await db.delete(magicLinks).where(or(lt(magicLinks.expiresAt, now), isNotNull(magicLinks.usedAt)));
    await db.delete(sessions).where(lt(sessions.expiresAt, now));
    await db.delete(notifications).where(lt(notifications.createdAt, new Date(now.getTime() - 90 * 86_400_000)));
  },
};

const SCHEDULES: [JobName, string][] = [
  [JOBS.totalsRefresh, '* * * * *'],
  [JOBS.cleanup, '0 * * * *'],
];

async function main() {
  if (!env.SKIP_MIGRATIONS) await runMigrations();
  loadGameData();
  const boss = await getBoss({ worker: true });
  for (const name of Object.keys(handlers) as JobName[]) {
    const h = handlers[name] as Handler<JobName>;
    await boss.work<JobPayloads[JobName]>(name, async (jobs) => {
      for (const job of jobs) await h(job.data, job);
    });
  }
  for (const [name, cron] of SCHEDULES) await boss.schedule(name, cron, {}, { tz: 'UTC' });
  console.log(`worker: ${Object.keys(handlers).length} queues, ${SCHEDULES.length} schedules`);

  const shutdown = async (sig: string) => {
    console.log(`${sig}: worker shutting down`);
    await stopBoss().catch(() => {});
    await closeDb().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
