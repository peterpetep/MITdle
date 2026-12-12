// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /feed?cursor= → FeedResponse
//
// Your own and your friends' rolls and achievement unlocks, newest first, keyset-paged
// over (created_at, sort id) (§7.2). Timestamps are truncated to milliseconds in SQL so
// the JS-Date cursor round-trips exactly.
import { Hono } from 'hono';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { achievementAwards, rolls, users, type AchievementAward, type User } from '../db/schema';
import { currentUser, requireUser } from '../auth/middleware';
import { toAwardView } from '../achievements/views';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { readQuery } from '../lib/errors';
import { toRollActivities } from '../lib/hearts';
import { toUserRef } from '../lib/views';
import { LIMITS, type FeedItem, type FeedResponse } from '../types';

const routes = new Hono<AppEnv>();

interface Row extends Record<string, unknown> {
  kind: 'roll' | 'achievement';
  ts: Date;
  sid: string;
  roll_id: string | null;
  user_id: string;
  definition_id: string | null;
  scope: string | null;
}

routes.get('/feed', requireUser, async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const { cursor } = readQuery(c, z.object({ cursor: z.string().max(200).optional() }));
  const after = decodeCursor(cursor);
  const limit = LIMITS.FEED_PAGE_SIZE;

  const people = sql`(SELECT friend_id FROM friendships WHERE user_id = ${me.id} UNION ALL SELECT ${me.id}::uuid)`;
  const rows = await db.execute<Row>(sql`
    SELECT * FROM (
      SELECT 'roll' AS kind, date_trunc('milliseconds', r.created_at) AS ts, r.id::text AS sid,
             r.id AS roll_id, r.user_id, NULL::text AS definition_id, NULL::text AS scope
      FROM rolls r
      WHERE r.user_id IN ${people}
      UNION ALL
      SELECT 'achievement', date_trunc('milliseconds', a.awarded_at), 'a:' || a.user_id || ':' || a.definition_id || ':' || a.scope,
             NULL, a.user_id, a.definition_id, a.scope
      FROM achievement_awards a
      WHERE a.user_id IN ${people}
    ) f
    ${after ? sql`WHERE (f.ts, f.sid) < (${after.createdAt.toISOString()}::timestamptz, ${after.id})` : sql``}
    ORDER BY f.ts DESC, f.sid DESC
    LIMIT ${limit + 1}`);

  const raw = [...rows].map((r) => ({ ...r, ts: r.ts instanceof Date ? r.ts : new Date(r.ts as unknown as string) }));
  const more = raw.length > limit;
  const page = more ? raw.slice(0, limit) : raw;
  const last = page[page.length - 1];
  const nextCursor = more && last ? encodeCursor({ createdAt: last.ts, id: last.sid }) : null;

  // Hydrate.
  const owners = new Map<string, User>();
  const userIds = [...new Set(page.map((r) => r.user_id))];
  if (userIds.length) for (const u of await db.select().from(users).where(inArray(users.id, userIds))) owners.set(u.id, u);

  const rollIds = page.flatMap((r) => (r.kind === 'roll' && r.roll_id ? [r.roll_id] : []));
  const rollRows = rollIds.length ? await db.select().from(rolls).where(inArray(rolls.id, rollIds)) : [];
  const activities = new Map((await toRollActivities(db, rollRows, me.id, owners)).map((a) => [a.id, a]));

  const awardKeys = page.filter((r) => r.kind === 'achievement');
  const awards = new Map<string, AchievementAward>();
  if (awardKeys.length) {
    const found = await db
      .select()
      .from(achievementAwards)
      .where(
        or(
          ...awardKeys.map((k) =>
            and(
              eq(achievementAwards.userId, k.user_id),
              eq(achievementAwards.definitionId, k.definition_id!),
              eq(achievementAwards.scope, k.scope!),
            ),
          ),
        ),
      );
    for (const a of found) awards.set(`${a.userId}:${a.definitionId}:${a.scope}`, a);
  }

  const items: FeedItem[] = [];
  for (const r of page) {
    if (r.kind === 'roll') {
      const roll = r.roll_id ? activities.get(r.roll_id) : undefined;
      if (roll) items.push({ kind: 'roll', id: roll.id, createdAt: roll.createdAt, roll });
      continue;
    }
    const row = awards.get(`${r.user_id}:${r.definition_id}:${r.scope}`);
    const owner = owners.get(r.user_id);
    const award = row ? toAwardView(row) : null;
    if (!row || !owner || !award) continue;
    items.push({
      kind: 'achievement',
      id: `${row.userId}:${row.definitionId}:${row.scope}:${row.tier}`,
      createdAt: row.awardedAt.toISOString(),
      user: toUserRef(owner),
      award,
    });
  }
  return c.json<FeedResponse>({ items, nextCursor });
});

export default routes;
