// OWNER: agent B (leaderboards). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /leaderboard/public?period=&limit=  → LeaderboardResponse
//   GET /leaderboard/friends?period=        → LeaderboardResponse
import { Hono } from 'hono';
import { inArray, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import type { DB } from '../db/client';
import { users } from '../db/schema';
import { requireUser, currentUser } from '../auth/middleware';
import { dayKey, weekStartKey } from '../game/day';
import { loadRollActivities } from '../lib/activity';
import { readQuery } from '../lib/errors';
import { toUserRef } from '../lib/views';
import type { LeaderboardEntry, LeaderboardPeriod, LeaderboardResponse, LeaderboardScope } from '../types';
import { LIMITS } from '../types';

const CACHE_MS = 60_000;
/** Friends + you never exceeds this, so the friends board is never cut off. */
const FRIENDS_LIMIT = LIMITS.MAX_FRIENDS + 1;

const query = z.object({
  period: z.enum(['today', 'week', 'all', 'badges']).default('today'),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

interface Row {
  user_id: string;
  value: number;
  rank: number;
  rn: number;
  roll_id: string | null;
}

/**
 * Ranked rows for a period. `today` ranks rolls by EP with ties going to the earlier roll
 * (row_number); the totals periods share ranks on ties (rank()).
 */
function rankedSql(period: LeaderboardPeriod, scope: SQL | null, now: Date): SQL {
  const inScope = (col: SQL) => (scope ? sql`and ${col} in (${scope})` : sql``);
  const today = dayKey(now);
  switch (period) {
    case 'today':
      return sql`
        select r.user_id, r.ep as value, r.id as roll_id,
               row_number() over (order by r.ep desc, r.created_at asc, r.id asc) as rank,
               row_number() over (order by r.ep desc, r.created_at asc, r.id asc) as rn
        from rolls r where r.day = ${today} ${inScope(sql`r.user_id`)}`;
    case 'week':
      return sql`
        select r.user_id, sum(r.ep)::int as value, null::uuid as roll_id,
               rank() over (order by sum(r.ep) desc) as rank,
               row_number() over (order by sum(r.ep) desc, max(r.created_at) asc, r.user_id) as rn
        from rolls r where r.day between ${weekStartKey(today)} and ${today} ${inScope(sql`r.user_id`)}
        group by r.user_id`;
    case 'all':
    case 'badges': {
      const col = period === 'all' ? sql`t.lifetime_ep` : sql`t.badges`;
      return sql`
        select t.user_id, ${col} as value, null::uuid as roll_id,
               rank() over (order by ${col} desc) as rank,
               row_number() over (order by ${col} desc, t.user_id) as rn
        from user_totals t where ${col} > 0 ${inScope(sql`t.user_id`)}`;
    }
  }
}

/** Entries without viewer-specific state (hasHearted is always false here). */
async function computeBoard(
  db: DB,
  period: LeaderboardPeriod,
  scope: SQL | null,
  limit: number,
  meId: string | null,
  now: Date,
): Promise<{ entries: LeaderboardEntry[]; me: LeaderboardEntry | null }> {
  const meCond = meId ? sql`or user_id = ${meId}` : sql``;
  const rows = (await db.execute(sql`
    with ranked as (${rankedSql(period, scope, now)})
    select user_id, value::int as value, rank::int as rank, rn::int as rn, roll_id
    from ranked where rn <= ${limit} ${meCond}
    order by rn`)) as unknown as Row[];

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const userRows = userIds.length
    ? await db
        .select({ id: users.id, displayName: users.displayName, titleAward: users.titleAward, favoriteBadges: users.favoriteBadges })
        .from(users)
        .where(inArray(users.id, userIds))
    : [];
  const byId = new Map(userRows.map((u) => [u.id, toUserRef(u)]));
  const rolls = period === 'today' ? await loadRollActivities(db, rows.map((r) => r.roll_id!).filter(Boolean), null) : null;

  const toEntry = (r: Row): LeaderboardEntry | null => {
    const user = byId.get(r.user_id);
    if (!user) return null;
    const e: LeaderboardEntry = { rank: Number(r.rank), user, value: Number(r.value) };
    const roll = r.roll_id ? rolls?.get(r.roll_id) : undefined;
    if (roll) e.roll = roll;
    return e;
  };
  const entries = rows.filter((r) => Number(r.rn) <= limit).map(toEntry).filter((e): e is LeaderboardEntry => !!e);
  const meRow = meId ? rows.find((r) => r.user_id === meId) : undefined;
  return { entries, me: meRow ? toEntry(meRow) : null };
}

// ── 60 s cache per (db, scope, period, limit[, viewer for friends]) ──
type Cached = { at: number; board: Promise<{ entries: LeaderboardEntry[]; me: LeaderboardEntry | null }>; generatedAt: string };
const caches = new WeakMap<DB, Map<string, Cached>>();

function cached(db: DB, key: string, now: number, make: () => Cached['board']): Cached {
  let m = caches.get(db);
  if (!m) caches.set(db, (m = new Map()));
  const hit = m.get(key);
  if (hit && now - hit.at < CACHE_MS) return hit;
  for (const [k, v] of m) if (now - v.at >= CACHE_MS) m.delete(k);
  const entry: Cached = { at: now, board: make(), generatedAt: new Date(now).toISOString() };
  entry.board.catch(() => m!.delete(key));
  m.set(key, entry);
  return entry;
}

/** Drop this db's cached boards. Called after every new roll so rollers see themselves at once. */
export function clearLeaderboardCache(db: DB): void {
  caches.delete(db);
}

/** Fill in viewer-specific fields: hasHearted on today's rolls. */
async function personalize(db: DB, entries: LeaderboardEntry[], viewerId: string | null): Promise<LeaderboardEntry[]> {
  if (!viewerId) return entries;
  const ids = entries.map((e) => e.roll?.id).filter((x): x is string => !!x);
  if (!ids.length) return entries;
  const rows = (await db.execute(
    sql`select roll_id from hearts where user_id = ${viewerId} and roll_id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`,
  )) as unknown as { roll_id: string }[];
  const mine = new Set(rows.map((r) => r.roll_id));
  return entries.map((e) => (e.roll ? { ...e, roll: { ...e.roll, hasHearted: mine.has(e.roll.id) } } : e));
}

async function respond(
  db: DB,
  scope: LeaderboardScope,
  period: LeaderboardPeriod,
  limit: number,
  viewerId: string | null,
): Promise<LeaderboardResponse> {
  const now = new Date();
  const scopeSql =
    scope === 'friends' && viewerId
      ? sql`select f.friend_id from friendships f where f.user_id = ${viewerId} union all select ${viewerId}::uuid`
      : null;
  // Public boards are shared by everyone; "me" is looked up separately so the cache stays viewer-free.
  const key = scope === 'friends' ? `friends:${viewerId}:${period}` : `public:${period}:${limit}`;
  const c = cached(db, key, now.getTime(), () => computeBoard(db, period, scopeSql, limit, scope === 'friends' ? viewerId : null, now));
  const board = await c.board;

  let me: LeaderboardEntry | null = scope === 'friends' ? board.me : null;
  if (scope === 'public' && viewerId) {
    me = board.entries.find((e) => e.user.id === viewerId) ?? null;
    if (!me) {
      const meKey = `public-me:${viewerId}:${period}`;
      me = (await cached(db, meKey, now.getTime(), () => computeBoard(db, period, null, 0, viewerId, now)).board).me;
    }
  }
  const [entries, mePersonal] = await Promise.all([
    personalize(db, board.entries, viewerId),
    me ? personalize(db, [me], viewerId).then((x) => x[0]) : Promise.resolve(null),
  ]);
  return { period, scope, entries, me: mePersonal, generatedAt: c.generatedAt };
}

const routes = new Hono<AppEnv>();

routes.get('/leaderboard/public', async (c) => {
  const q = readQuery(c, query);
  return c.json(await respond(c.var.db, 'public', q.period, q.limit ?? LIMITS.LEADERBOARD_DEFAULT_LIMIT, c.var.user?.id ?? null));
});

routes.get('/leaderboard/friends', requireUser, async (c) => {
  const q = readQuery(c, query);
  const user = currentUser(c);
  return c.json(await respond(c.var.db, 'friends', q.period, FRIENDS_LIMIT, user.id));
});

export default routes;
