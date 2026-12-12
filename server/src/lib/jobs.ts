// pg-boss job names and payloads (§11.4). The app enqueues; server/src/worker.ts runs them.
import { PgBoss } from 'pg-boss';
import { env } from '../env';

export const JOBS = {
  /** After each roll, and after a friend-code signup (Plus One). OWNER: agent D. */
  achievementsProcess: 'achievements.process',
  /** Rebuild a user's progress from all rolls. Manual. OWNER: agent D. */
  achievementsReconcile: 'achievements.reconcile',
  /** After each notification insert. OWNER: agent C. */
  notifyPush: 'notify.push',
  /** Every minute: re-derive user_totals. OWNER: agent B. */
  totalsRefresh: 'totals.refresh',
  /** Hourly: expired magic links/sessions, notifications > 90 days. */
  cleanup: 'cleanup',
} as const;

export type JobName = (typeof JOBS)[keyof typeof JOBS];

export interface JobPayloads {
  'achievements.process': { userId: string; rollId?: string; reason: 'roll' | 'signup' };
  'achievements.reconcile': { userId: string };
  'notify.push': { notificationId: string };
  'totals.refresh': Record<string, never>;
  cleanup: Record<string, never>;
}

let boss: PgBoss | null = null;
let starting: Promise<PgBoss> | null = null;

/**
 * Process-wide pg-boss. The app uses it only to send (no supervision/scheduling);
 * the worker passes `{ worker: true }` to run maintenance and cron.
 */
export function getBoss(opts: { worker?: boolean } = {}): Promise<PgBoss> {
  if (boss) return Promise.resolve(boss);
  starting ??= (async () => {
    const b = new PgBoss({
      connectionString: env.DATABASE_URL,
      schema: 'pgboss',
      supervise: !!opts.worker,
      schedule: !!opts.worker,
      max: opts.worker ? 5 : 2,
    });
    b.on('error', (e) => console.error('[pg-boss]', e));
    await b.start({ attempts: 5 });
    for (const name of Object.values(JOBS)) await b.createQueue(name);
    boss = b;
    return b;
  })();
  return starting;
}

/** Enqueue a job. Fire-and-forget callers should `.catch()` it. */
export async function enqueue<N extends JobName>(name: N, data: JobPayloads[N], options?: { singletonKey?: string }) {
  const b = await getBoss();
  return b.send(name, data, options ?? {});
}

export async function stopBoss(): Promise<void> {
  if (boss) await boss.stop({ graceful: true, timeout: 10_000 });
  boss = null;
  starting = null;
}
