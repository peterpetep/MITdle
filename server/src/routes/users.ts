// OWNER: agent C (search) + agent D (profiles). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /users?q=                         → UserSearchResponse      (C)
//   GET /users/:name                      → PublicProfileResponse   (D)
//   GET /users/:name/rolls?cursor=        → Page<RollView>          (D)
//   GET /users/:name/roll/:n              → RollActivity            (D)
//   GET /users/:name/badges               → BadgeCollectionResponse (D)
//   GET /users/:name/badges/:badgeId      → BadgeDetailResponse     (D)
//   GET /users/:name/achievements         → AchievementsResponse    (D)
import { Hono } from 'hono';
import { and, asc, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { users } from '../db/schema';
import { currentUser, requireUser } from '../auth/middleware';
import { readQuery } from '../lib/errors';
import { hit, RATE_LIMITS } from '../lib/rateLimit';
import { relationships } from '../lib/social';
import { toUserRef } from '../lib/views';
import profiles from './profiles';
import { LIMITS, type UserSearchResponse } from '../types';

const routes = new Hono<AppEnv>();

// ── User search (agent C, §7.1) ───────────────────────────────────────────

const searchQuery = z.object({
  q: z
    .string()
    .trim()
    .min(LIMITS.USER_SEARCH_MIN_CHARS, `Type at least ${LIMITS.USER_SEARCH_MIN_CHARS} characters`)
    .max(LIMITS.DISPLAY_NAME_MAX),
});

/** Escapes LIKE wildcards so a search for "a_b" matches literally. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

routes.get('/users', requireUser, async (c) => {
  const me = currentUser(c);
  const { limit, windowMs } = RATE_LIMITS.userSearch;
  hit(`users:search:${me.id}`, limit, windowMs);
  const { q } = readQuery(c, searchQuery);
  const db = c.var.db;
  // Case-insensitive prefix match; display names are citext anyway.
  const rows = await db
    .select()
    .from(users)
    .where(
      and(
        sql`${users.displayName} ILIKE ${likeEscape(q) + '%'}`,
        ne(users.id, me.id),
        isNull(users.deletedAt),
      ),
    )
    .orderBy(sql`length(${users.displayName})`, asc(users.displayName))
    .limit(LIMITS.USER_SEARCH_MAX_RESULTS);
  const rel = await relationships(
    db,
    me.id,
    rows.map((u) => u.id),
  );
  const body: UserSearchResponse = {
    users: rows.map((u) => ({ ...toUserRef(u), relationship: rel.get(u.id) ?? 'none' })),
  };
  return c.json(body);
});

// Agent D's profile routes (GET /users/:name/...).
routes.route('/', profiles);

export default routes;
