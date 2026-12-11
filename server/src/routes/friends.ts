// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET    /friends?include_stats=true          → FriendsResponse
//   GET    /friends/requests                    → FriendRequestsResponse
//   POST   /friends/requests                    SendFriendRequestBody → SendFriendRequestResponse
//   POST   /friends/requests/:id/accept         → AcceptFriendResponse
//   POST   /friends/requests/:id/decline        → OkResponse
//   DELETE /friends/requests/:id                → OkResponse
//   DELETE /friends/:userId                     → OkResponse
import { Hono } from 'hono';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import type { DB, Tx } from '../db/client';
import { friendRequests, friendships, notifications, rolls, users, type FriendRequest, type User } from '../db/schema';
import { currentUser, requireUser } from '../auth/middleware';
import { dayKey } from '../game/day';
import { badRequest, conflict, HttpError, notFound, readJson, readQuery } from '../lib/errors';
import { createNotification } from '../lib/notify';
import { areFriends, friendCount } from '../lib/social';
import { toUserRef } from '../lib/views';
import {
  FRIEND_CODE_ALPHABET,
  LIMITS,
  type AcceptFriendResponse,
  type FriendRequestView,
  type FriendRequestsResponse,
  type FriendTodayRoll,
  type FriendView,
  type FriendsResponse,
  type OkResponse,
  type SendFriendRequestResponse,
  type Tier,
} from '../types';

const routes = new Hono<AppEnv>();
routes.use('/friends', requireUser);
routes.use('/friends/*', requireUser);

const uuid = z.uuid();
const parseId = (raw: string): string => {
  const r = uuid.safeParse(raw);
  if (!r.success) throw notFound('No such request');
  return r.data;
};

const friendLimit = (who: 'you' | 'they') =>
  new HttpError(
    409,
    'friend_limit',
    who === 'you'
      ? `You already have ${LIMITS.MAX_FRIENDS} friends`
      : `They already have ${LIMITS.MAX_FRIENDS} friends`,
  );

const requestView = (r: FriendRequest, other: User): FriendRequestView => ({
  id: r.id,
  user: toUserRef(other),
  createdAt: r.createdAt.toISOString(),
});

// ── List ───────────────────────────────────────────────────────────────────

routes.get('/friends', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const { include_stats } = readQuery(c, z.object({ include_stats: z.string().optional() }));
  const withStats = include_stats === 'true' || include_stats === '1';

  const rows = await db
    .select({ user: users, since: friendships.createdAt })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.friendId))
    .where(eq(friendships.userId, me.id))
    .orderBy(asc(users.displayName));
  const ids = rows.map((r) => r.user.id);

  const totals = new Map<string, { ep: number; count: number }>();
  const today = new Map<string, FriendTodayRoll>();
  const streaks = new Map<string, number>();
  if (withStats && ids.length) {
    const day = dayKey();
    const [agg, todays, runs] = await Promise.all([
      db
        .select({
          userId: rolls.userId,
          ep: sql<number>`coalesce(sum(${rolls.ep}), 0)::bigint`.mapWith(Number),
          count: sql<number>`count(*)::int`,
        })
        .from(rolls)
        .where(inArray(rolls.userId, ids))
        .groupBy(rolls.userId),
      db
        .select()
        .from(rolls)
        .where(and(inArray(rolls.userId, ids), eq(rolls.day, day))),
      // Gaps-and-islands: one roll per user per day, so day - row_number is constant
      // within a run of consecutive days. Keep the run that ends today or yesterday.
      db.execute<{ user_id: string; len: number }>(sql`
        WITH d AS (
          SELECT user_id, day, day - (row_number() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
          FROM rolls
          WHERE user_id IN (${sql.join(
            ids.map((id) => sql`${id}::uuid`),
            sql`, `,
          )}) AND day <= ${day}::date
        )
        SELECT user_id, count(*)::int AS len
        FROM d
        GROUP BY user_id, grp
        HAVING max(day) >= ${day}::date - 1`),
    ]);
    for (const a of agg) totals.set(a.userId, { ep: a.ep, count: a.count });
    for (const r of todays) {
      today.set(r.userId, { rollId: r.id, rollNumber: r.rollNumber, classId: r.classId, tier: r.tier as Tier, ep: r.ep });
    }
    for (const r of runs) streaks.set(r.user_id, Number(r.len));
  }

  const friends: FriendView[] = rows.map(({ user, since }) => ({
    user: toUserRef(user),
    lifetimeEp: totals.get(user.id)?.ep ?? 0,
    rollCount: totals.get(user.id)?.count ?? 0,
    streak: streaks.get(user.id) ?? 0,
    todayRoll: today.get(user.id) ?? null,
    friendsSince: since.toISOString(),
  }));
  return c.json<FriendsResponse>({ friends, max: LIMITS.MAX_FRIENDS });
});

// ── Requests ───────────────────────────────────────────────────────────────

routes.get('/friends/requests', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const pending = await db
    .select()
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.status, 'pending'),
        or(eq(friendRequests.fromId, me.id), eq(friendRequests.toId, me.id)),
      ),
    )
    .orderBy(desc(friendRequests.createdAt));
  const otherIds = [...new Set(pending.map((r) => (r.fromId === me.id ? r.toId : r.fromId)))];
  const others = new Map<string, User>();
  if (otherIds.length) for (const u of await db.select().from(users).where(inArray(users.id, otherIds))) others.set(u.id, u);

  const body: FriendRequestsResponse = { incoming: [], outgoing: [] };
  for (const r of pending) {
    const outgoing = r.fromId === me.id;
    const other = others.get(outgoing ? r.toId : r.fromId);
    if (!other) continue;
    (outgoing ? body.outgoing : body.incoming).push(requestView(r, other));
  }
  return c.json(body);
});

const sendSchema = z.union([
  z.object({ friendCode: z.string().trim().min(1).max(32) }),
  z.object({ userId: z.uuid() }),
]);

/** Normalizes a typed friend code: upper-case, drops spaces and dashes. */
export function normalizeFriendCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== LIMITS.FRIEND_CODE_LENGTH) return null;
  for (const ch of code) if (!FRIEND_CODE_ALPHABET.includes(ch)) return null;
  return code;
}

async function assertCapacity(db: DB | Tx, meId: string, otherId: string) {
  if ((await friendCount(db, meId)) >= LIMITS.MAX_FRIENDS) throw friendLimit('you');
  if ((await friendCount(db, otherId)) >= LIMITS.MAX_FRIENDS) throw friendLimit('they');
}

/** Accepts a pending request inside a transaction: status, both friendship rows, tidy up the bell. */
async function acceptInTx(tx: Tx, req: FriendRequest) {
  await assertCapacity(tx, req.toId, req.fromId);
  await tx
    .update(friendRequests)
    .set({ status: 'accepted', respondedAt: new Date() })
    .where(eq(friendRequests.id, req.id));
  await tx
    .insert(friendships)
    .values([
      { userId: req.fromId, friendId: req.toId },
      { userId: req.toId, friendId: req.fromId },
    ])
    .onConflictDoNothing();
  // The accepter's "X sent you a request" notification is handled now.
  await tx
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, req.toId),
        eq(notifications.type, 'friend_request'),
        sql`${notifications.data}->>'requestId' = ${req.id}`,
        sql`${notifications.readAt} IS NULL`,
      ),
    );
  return createNotification(tx, { userId: req.fromId, type: 'friend_accepted', actorId: req.toId, data: {} });
}

routes.post('/friends/requests', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const body = await readJson(c, sendSchema);

  let target: User | undefined;
  if ('friendCode' in body) {
    const code = normalizeFriendCode(body.friendCode);
    if (!code) throw notFound('No one has that friend code');
    [target] = await db.select().from(users).where(eq(users.friendCode, code)).limit(1);
    if (!target) throw notFound('No one has that friend code');
  } else {
    [target] = await db.select().from(users).where(eq(users.id, body.userId)).limit(1);
    if (!target) throw notFound('No such user');
  }
  if (target.deletedAt) throw notFound('No such user');
  if (target.id === me.id) throw badRequest("That's your own code");
  if (await areFriends(db, me.id, target.id)) throw conflict('You are already friends');

  const [existing] = await db
    .select()
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.status, 'pending'),
        or(
          and(eq(friendRequests.fromId, me.id), eq(friendRequests.toId, target.id)),
          and(eq(friendRequests.fromId, target.id), eq(friendRequests.toId, me.id)),
        ),
      ),
    )
    .limit(1);

  // They already asked you: accept it.
  if (existing && existing.fromId === target.id) {
    const n = await db.transaction((tx) => acceptInTx(tx, existing));
    await n.flush();
    return c.json<SendFriendRequestResponse>({ status: 'accepted', friend: toUserRef(target) });
  }
  // You already asked them: idempotent.
  if (existing) return c.json<SendFriendRequestResponse>({ status: 'requested', request: requestView(existing, target) });

  await assertCapacity(db, me.id, target.id);
  const result = await db
    .transaction(async (tx) => {
      const [req] = await tx.insert(friendRequests).values({ fromId: me.id, toId: target.id }).returning();
      const n = await createNotification(tx, {
        userId: target.id,
        type: 'friend_request',
        actorId: me.id,
        data: { requestId: req.id },
      });
      return { req, n };
    })
    .catch((e: unknown) => {
      // friend_requests_pending_pair_uq: the other side raced us.
      if (isUniqueViolation(e)) throw conflict('A request between you two is already pending');
      throw e;
    });
  await result.n.flush();
  return c.json<SendFriendRequestResponse>({ status: 'requested', request: requestView(result.req, target) }, 201);
});

function isUniqueViolation(e: unknown): boolean {
  for (let x: unknown = e; x && typeof x === 'object'; x = (x as { cause?: unknown }).cause) {
    if ((x as { code?: string }).code === '23505') return true;
  }
  return false;
}

async function pendingRequest(db: DB, id: string) {
  const [req] = await db
    .select()
    .from(friendRequests)
    .where(and(eq(friendRequests.id, id), eq(friendRequests.status, 'pending')))
    .limit(1);
  return req;
}

routes.post('/friends/requests/:id/accept', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const req = await pendingRequest(db, parseId(c.req.param('id')));
  if (!req || req.toId !== me.id) throw notFound('No such request');
  const n = await db.transaction((tx) => acceptInTx(tx, req));
  await n.flush();
  const [from] = await db.select().from(users).where(eq(users.id, req.fromId)).limit(1);
  return c.json<AcceptFriendResponse>({ friend: toUserRef(from) });
});

routes.post('/friends/requests/:id/decline', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const req = await pendingRequest(db, parseId(c.req.param('id')));
  if (!req || req.toId !== me.id) throw notFound('No such request');
  await db
    .update(friendRequests)
    .set({ status: 'declined', respondedAt: new Date() })
    .where(eq(friendRequests.id, req.id));
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, me.id),
        eq(notifications.type, 'friend_request'),
        sql`${notifications.data}->>'requestId' = ${req.id}`,
        sql`${notifications.readAt} IS NULL`,
      ),
    );
  return c.json<OkResponse>({ ok: true });
});

routes.delete('/friends/requests/:id', async (c) => {
  const me = currentUser(c);
  const db = c.var.db;
  const req = await pendingRequest(db, parseId(c.req.param('id')));
  if (!req || req.fromId !== me.id) throw notFound('No such request');
  await db
    .update(friendRequests)
    .set({ status: 'cancelled', respondedAt: new Date() })
    .where(eq(friendRequests.id, req.id));
  // Take the stale "X sent you a request" out of their bell.
  await db
    .delete(notifications)
    .where(
      and(
        eq(notifications.userId, req.toId),
        eq(notifications.type, 'friend_request'),
        sql`${notifications.data}->>'requestId' = ${req.id}`,
      ),
    );
  return c.json<OkResponse>({ ok: true });
});

// ── Remove ─────────────────────────────────────────────────────────────────

routes.delete('/friends/:userId', async (c) => {
  const me = currentUser(c);
  const r = uuid.safeParse(c.req.param('userId'));
  if (!r.success) throw notFound('No such friend');
  await c.var.db
    .delete(friendships)
    .where(
      or(
        and(eq(friendships.userId, me.id), eq(friendships.friendId, r.data)),
        and(eq(friendships.userId, r.data), eq(friendships.friendId, me.id)),
      ),
    );
  return c.json<OkResponse>({ ok: true });
});

export default routes;
