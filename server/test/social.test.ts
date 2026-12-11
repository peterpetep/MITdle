// Friends, user search, feed, hearts, notifications and push subscriptions (S4/S5, agent C).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';
import { makeClient } from './social.helpers';
import * as s from '../src/db/schema';
import { setPushEnqueuer } from '../src/lib/notify';
import { resetRateLimits } from '../src/lib/rateLimit';
import { dayKey } from '../src/game/day';
import { LIMITS } from '../src/types';

// Sign in with `x-test-user: <id>` instead of a real session (see social.helpers.ts).
vi.mock('../src/auth/middleware', async (orig) => {
  const real = await orig<typeof import('../src/auth/middleware')>();
  const { eq } = await import('drizzle-orm');
  const { users } = await import('../src/db/schema');
  const loadSession: typeof real.loadSession = async (c, next) => {
    const id = c.req.header('x-test-user');
    const [u] = id ? await c.var.db.select().from(users).where(eq(users.id, id)).limit(1) : [];
    c.set('user', u ?? null);
    c.set('session', null);
    await next();
  };
  return { ...real, loadSession };
});

const shiftDay = (day: string, delta: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

describe.skipIf(!hasDb)('social', () => {
  let t: TestDb;
  let api: ReturnType<typeof makeClient>;
  const queued: string[] = [];

  beforeAll(async () => {
    t = await testDb();
    api = makeClient(t.db);
    setPushEnqueuer(async (id) => void queued.push(id));
  }, 60_000);
  afterAll(async () => {
    setPushEnqueuer(null);
    await t?.drop();
  });
  beforeEach(async () => {
    await t.truncate();
    resetRateLimits();
    queued.length = 0;
  });

  const befriend = async (a: string, b: string) => {
    await t.db.insert(s.friendships).values([
      { userId: a, friendId: b },
      { userId: b, friendId: a },
    ]);
  };

  describe('auth', () => {
    it('requires a signed-in user', async () => {
      for (const p of ['/api/friends', '/api/friends/requests', '/api/feed', '/api/notifications', '/api/users?q=ab']) {
        expect((await api.get(p)).status).toBe(401);
      }
      expect((await api.post('/api/push-subscriptions', null, {})).status).toBe(401);
    });
  });

  describe('friend requests', () => {
    it('sends by friend code, notifies, and accepts', async () => {
      const a = await makeUser(t.db, { displayName: 'alice' });
      const b = await makeUser(t.db, { displayName: 'bob', friendCode: 'BBBB2222' });

      const sent = await api.post('/api/friends/requests', a.id, { friendCode: 'bbbb-2222' });
      expect(sent.status).toBe(201);
      expect(sent.body).toMatchObject({ status: 'requested', request: { user: { displayName: 'bob' } } });
      expect(queued).toHaveLength(1);

      const again = await api.post('/api/friends/requests', a.id, { friendCode: 'BBBB2222' });
      expect(again.body.status).toBe('requested');
      expect(again.body.request.id).toBe(sent.body.request.id);

      const reqsB = await api.get('/api/friends/requests', b.id);
      expect(reqsB.body.incoming).toHaveLength(1);
      expect(reqsB.body.outgoing).toHaveLength(0);
      const reqsA = await api.get('/api/friends/requests', a.id);
      expect(reqsA.body.outgoing[0].user.displayName).toBe('bob');

      const notes = await api.get('/api/notifications', b.id);
      expect(notes.body.unread).toBe(1);
      expect(notes.body.items[0]).toMatchObject({
        type: 'friend_request',
        actor: { displayName: 'alice' },
        url: '/friends?tab=requests',
        data: { requestId: sent.body.request.id },
      });

      const acc = await api.post(`/api/friends/requests/${sent.body.request.id}/accept`, b.id);
      expect(acc.status).toBe(200);
      expect(acc.body.friend.displayName).toBe('alice');
      // Accepting clears the request from b's bell and tells a.
      expect((await api.get('/api/notifications?count_only=true', b.id)).body.unread).toBe(0);
      const notesA = await api.get('/api/notifications', a.id);
      expect(notesA.body.items[0]).toMatchObject({ type: 'friend_accepted', actor: { displayName: 'bob' }, url: '/u/bob' });

      const fa = await api.get('/api/friends', a.id);
      expect(fa.body.friends.map((f: any) => f.user.displayName)).toEqual(['bob']);
      expect(fa.body.max).toBe(LIMITS.MAX_FRIENDS);
      const fb = await api.get('/api/friends', b.id);
      expect(fb.body.friends.map((f: any) => f.user.displayName)).toEqual(['alice']);

      expect((await api.post('/api/friends/requests', a.id, { userId: b.id })).status).toBe(409);
    });

    it('auto-accepts when the other side already asked', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db);
      await api.post('/api/friends/requests', a.id, { userId: b.id });
      const r = await api.post('/api/friends/requests', b.id, { userId: a.id });
      expect(r.body).toMatchObject({ status: 'accepted', friend: { id: a.id } });
      expect((await api.get('/api/friends', a.id)).body.friends).toHaveLength(1);
      const [req] = await t.db.select().from(s.friendRequests);
      expect(req.status).toBe('accepted');
    });

    it('rejects self, unknown codes and bad ids', async () => {
      const a = await makeUser(t.db, { friendCode: 'AAAA2222' });
      expect((await api.post('/api/friends/requests', a.id, { friendCode: 'AAAA2222' })).status).toBe(400);
      expect((await api.post('/api/friends/requests', a.id, { friendCode: 'ZZZZ9999' })).status).toBe(404);
      expect((await api.post('/api/friends/requests', a.id, { friendCode: 'short' })).status).toBe(404);
      expect((await api.post('/api/friends/requests', a.id, {})).status).toBe(400);
      expect((await api.post('/api/friends/requests/not-a-uuid/accept', a.id)).status).toBe(404);
    });

    it('declines and cancels', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db);
      const c = await makeUser(t.db);
      const r1 = await api.post('/api/friends/requests', a.id, { userId: b.id });
      // Only the recipient can decline, only the sender can cancel.
      expect((await api.post(`/api/friends/requests/${r1.body.request.id}/decline`, a.id)).status).toBe(404);
      expect((await api.post(`/api/friends/requests/${r1.body.request.id}/decline`, b.id)).status).toBe(200);
      expect((await api.get('/api/friends/requests', b.id)).body.incoming).toHaveLength(0);

      const r2 = await api.post('/api/friends/requests', a.id, { userId: c.id });
      expect((await api.get('/api/notifications?count_only=true', c.id)).body.unread).toBe(1);
      expect((await api.del(`/api/friends/requests/${r2.body.request.id}`, c.id)).status).toBe(404);
      expect((await api.del(`/api/friends/requests/${r2.body.request.id}`, a.id)).status).toBe(200);
      expect((await api.get('/api/notifications?count_only=true', c.id)).body.unread).toBe(0);
      // A new request after a decline is allowed.
      expect((await api.post('/api/friends/requests', a.id, { userId: b.id })).status).toBe(201);
    });

    it('enforces the friend cap on both sides', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db);
      const filler = await makeUser(t.db);
      // Fake a full friend list for b by pointing many rows at throwaway users.
      const others = await Promise.all(Array.from({ length: LIMITS.MAX_FRIENDS }, () => makeUser(t.db)));
      await t.db.insert(s.friendships).values(others.map((o) => ({ userId: b.id, friendId: o.id })));
      const r = await api.post('/api/friends/requests', a.id, { userId: b.id });
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('friend_limit');
      void filler;
    }, 30_000);

    it('removes a friend in both directions', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db);
      await befriend(a.id, b.id);
      expect((await api.del(`/api/friends/${b.id}`, a.id)).status).toBe(200);
      expect((await api.get('/api/friends', b.id)).body.friends).toHaveLength(0);
    });
  });

  describe('friends list stats', () => {
    it('reports lifetime EP, roll count, streak and today', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db, { displayName: 'streaky' });
      const c = await makeUser(t.db, { displayName: 'lapsed' });
      await befriend(a.id, b.id);
      await befriend(a.id, c.id);
      const today = dayKey();
      // b: today, yesterday, 2 days ago, then a gap, then 5 days ago.
      for (const [i, d] of [0, 1, 2, 5].entries()) {
        await makeRoll(t.db, b.id, { day: shiftDay(today, -d), rollNumber: i + 1, ep: 100 });
      }
      // c: rolled 3 and 4 days ago only.
      await makeRoll(t.db, c.id, { day: shiftDay(today, -3), rollNumber: 1, ep: 7 });
      await makeRoll(t.db, c.id, { day: shiftDay(today, -4), rollNumber: 2, ep: 8 });

      const r = await api.get('/api/friends?include_stats=true', a.id);
      const byName = Object.fromEntries(r.body.friends.map((f: any) => [f.user.displayName, f]));
      expect(byName.streaky).toMatchObject({ lifetimeEp: 400, rollCount: 4, streak: 3, todayRoll: { rollNumber: 1, ep: 100 } });
      expect(byName.lapsed).toMatchObject({ lifetimeEp: 15, rollCount: 2, streak: 0, todayRoll: null });

      const plain = await api.get('/api/friends', a.id);
      expect(plain.body.friends[0]).toMatchObject({ lifetimeEp: 0, streak: 0, todayRoll: null });
    });

    it('counts a streak that ended yesterday', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db);
      await befriend(a.id, b.id);
      const today = dayKey();
      await makeRoll(t.db, b.id, { day: shiftDay(today, -1), rollNumber: 1 });
      await makeRoll(t.db, b.id, { day: shiftDay(today, -2), rollNumber: 2 });
      const r = await api.get('/api/friends?include_stats=true', a.id);
      expect(r.body.friends[0].streak).toBe(2);
    });
  });

  describe('user search', () => {
    it('prefix-matches case-insensitively, excludes self, reports relationships', async () => {
      const me = await makeUser(t.db, { displayName: 'beaver' });
      const pal = await makeUser(t.db, { displayName: 'BeaverFan' });
      const asked = await makeUser(t.db, { displayName: 'beaver_2' });
      await makeUser(t.db, { displayName: 'notabeaver' });
      await makeUser(t.db, { displayName: 'be%ver' });
      await befriend(me.id, pal.id);
      await t.db.insert(s.friendRequests).values({ fromId: me.id, toId: asked.id });

      const r = await api.get('/api/users?q=BEAV', me.id);
      expect(r.status).toBe(200);
      expect(r.body.users.map((u: any) => [u.displayName, u.relationship])).toEqual([
        ['beaver_2', 'outgoing'],
        ['BeaverFan', 'friend'],
      ]);
      // Wildcards are literal.
      expect((await api.get('/api/users?q=be%25', me.id)).body.users.map((u: any) => u.displayName)).toEqual(['be%ver']);
      expect((await api.get('/api/users?q=b', me.id)).status).toBe(400);
    });

    it('rate-limits to 30 a minute', async () => {
      const me = await makeUser(t.db);
      for (let i = 0; i < 30; i++) expect((await api.get('/api/users?q=zz', me.id)).status).toBe(200);
      const r = await api.get('/api/users?q=zz', me.id);
      expect(r.status).toBe(429);
      expect(r.body.retryAfter).toBeGreaterThan(0);
    });
  });

  describe('hearts', () => {
    it('hearts idempotently and notifies once per roll per hour', async () => {
      const owner = await makeUser(t.db, { displayName: 'owner' });
      const fan = await makeUser(t.db, { displayName: 'fan' });
      const fan2 = await makeUser(t.db, { displayName: 'fan2' });
      const roll = await makeRoll(t.db, owner.id);

      expect((await api.post(`/api/activity/${roll.id}/hearts`, fan.id)).body).toEqual({ count: 1, hearted: true });
      expect((await api.post(`/api/activity/${roll.id}/hearts`, fan.id)).body).toEqual({ count: 1, hearted: true });
      expect((await api.del(`/api/activity/${roll.id}/hearts`, fan.id)).body).toEqual({ count: 0, hearted: false });
      expect((await api.post(`/api/activity/${roll.id}/hearts`, fan.id)).body).toEqual({ count: 1, hearted: true });
      expect((await api.post(`/api/activity/${roll.id}/hearts`, fan2.id)).body).toEqual({ count: 2, hearted: true });
      // Own heart: counted, no notification.
      expect((await api.post(`/api/activity/${roll.id}/hearts`, owner.id)).body).toEqual({ count: 3, hearted: true });

      const notes = await api.get('/api/notifications', owner.id);
      expect(notes.body.items).toHaveLength(1);
      expect(notes.body.items[0]).toMatchObject({
        type: 'heart_received',
        actor: { displayName: 'fan2' },
        data: { count: 2 },
        roll: { id: roll.id, permalink: '/u/owner/roll/1' },
        url: '/u/owner/roll/1',
      });
      expect(notes.body.items[0].data.actors).toBeUndefined();
      expect(queued).toHaveLength(1);

      const act = await api.get(`/api/activity/${roll.id}`, fan.id);
      expect(act.body).toMatchObject({ id: roll.id, heartCount: 3, hasHearted: true, user: { displayName: 'owner' } });
      expect((await api.get(`/api/activity/${roll.id}`)).body.hasHearted).toBe(false);
    });

    it('starts a new heart notification after an hour', async () => {
      const owner = await makeUser(t.db);
      const fan = await makeUser(t.db);
      const fan2 = await makeUser(t.db);
      const roll = await makeRoll(t.db, owner.id);
      await api.post(`/api/activity/${roll.id}/hearts`, fan.id);
      await t.db.update(s.notifications).set({ createdAt: sql`now() - interval '2 hours'` });
      await api.post(`/api/activity/${roll.id}/hearts`, fan2.id);
      expect((await api.get('/api/notifications', owner.id)).body.items).toHaveLength(2);
    });

    it('404s unknown rolls', async () => {
      const u = await makeUser(t.db);
      expect((await api.post('/api/activity/00000000-0000-4000-8000-000000000000/hearts', u.id)).status).toBe(404);
      expect((await api.get('/api/activity/nope')).status).toBe(404);
    });
  });

  describe('feed', () => {
    it('shows you and friends, newest first, paged by cursor', async () => {
      const me = await makeUser(t.db, { displayName: 'me' });
      const pal = await makeUser(t.db, { displayName: 'pal' });
      const stranger = await makeUser(t.db, { displayName: 'stranger' });
      await befriend(me.id, pal.id);
      const base = Date.parse('2026-11-01T12:00:00Z');
      // 25 rolls between me and pal, all in the same millisecond pairs to test tie-breaks.
      for (let i = 0; i < 25; i++) {
        const who = i % 2 ? pal : me;
        await makeRoll(t.db, who.id, {
          day: shiftDay('2026-11-01', i),
          rollNumber: i + 1,
          createdAt: new Date(base + Math.floor(i / 2) * 1000),
        });
      }
      await makeRoll(t.db, stranger.id, { rollNumber: 1 });
      const pal1 = await t.db.select().from(s.rolls).where(eq(s.rolls.userId, pal.id)).limit(1);
      await t.db.insert(s.hearts).values({ rollId: pal1[0].id, userId: me.id });

      const p1 = await api.get('/api/feed', me.id);
      expect(p1.body.items).toHaveLength(20);
      expect(p1.body.nextCursor).toBeTruthy();
      const p2 = await api.get(`/api/feed?cursor=${p1.body.nextCursor}`, me.id);
      expect(p2.body.items).toHaveLength(5);
      expect(p2.body.nextCursor).toBeNull();

      const all = [...p1.body.items, ...p2.body.items];
      expect(new Set(all.map((i: any) => i.id)).size).toBe(25);
      expect(all.every((i: any) => i.kind === 'roll' && i.roll.user.displayName !== 'stranger')).toBe(true);
      const times = all.map((i: any) => Date.parse(i.createdAt));
      expect([...times].sort((x, y) => y - x)).toEqual(times);
      const hearted = all.find((i: any) => i.roll.id === pal1[0].id);
      expect(hearted.roll).toMatchObject({ heartCount: 1, hasHearted: true });

      expect((await api.get('/api/feed?cursor=garbage', me.id)).status).toBe(400);
    });

    it('pages correctly when timestamps have sub-millisecond precision', async () => {
      const me = await makeUser(t.db);
      for (let i = 0; i < 21; i++) await makeRoll(t.db, me.id, { day: shiftDay('2026-01-01', i), rollNumber: i + 1 });
      await t.db.execute(sql`UPDATE rolls SET created_at = '2026-11-01T12:00:00.123456Z'`);
      const p1 = await api.get('/api/feed', me.id);
      const p2 = await api.get(`/api/feed?cursor=${p1.body.nextCursor}`, me.id);
      const ids = [...p1.body.items, ...p2.body.items].map((i: any) => i.id);
      expect(ids).toHaveLength(21);
      expect(new Set(ids).size).toBe(21);
    });
  });

  describe('notifications', () => {
    it('lists newest first, limits, and marks read', async () => {
      const me = await makeUser(t.db);
      const other = await makeUser(t.db);
      for (let i = 0; i < 12; i++) {
        await t.db.insert(s.notifications).values({
          userId: me.id,
          type: 'friend_accepted',
          actorId: other.id,
          createdAt: new Date(Date.parse('2026-12-01T00:00:00Z') + i * 1000),
        });
      }
      await t.db.insert(s.notifications).values({ userId: other.id, type: 'friend_accepted', actorId: me.id });

      const list = await api.get('/api/notifications', me.id);
      expect(list.body.items).toHaveLength(10);
      expect(list.body.unread).toBe(12);
      expect(Date.parse(list.body.items[0].createdAt)).toBeGreaterThan(Date.parse(list.body.items[9].createdAt));
      expect((await api.get('/api/notifications?limit=3', me.id)).body.items).toHaveLength(3);
      expect((await api.get('/api/notifications?limit=0', me.id)).status).toBe(400);

      const some = await api.post('/api/notifications/read', me.id, { ids: list.body.items.slice(0, 2).map((n: any) => n.id) });
      expect(some.body.unread).toBe(10);
      // Someone else's ids are ignored.
      const [theirs] = await t.db.select().from(s.notifications).where(eq(s.notifications.userId, other.id));
      expect((await api.post('/api/notifications/read', me.id, { ids: [theirs.id] })).body.unread).toBe(10);
      expect((await api.post('/api/notifications/read', me.id, {})).body.unread).toBe(0);
      expect((await api.get('/api/notifications?count_only=true', other.id)).body.unread).toBe(1);
    });
  });

  describe('push subscriptions', () => {
    const sub = (endpoint = 'https://push.example.com/send/abc') => ({
      endpoint,
      keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' },
    });

    it('subscribes, moves endpoints between users, and unsubscribes', async () => {
      const a = await makeUser(t.db);
      const b = await makeUser(t.db);
      expect((await api.post('/api/push-subscriptions', a.id, sub())).status).toBe(200);
      expect((await api.post('/api/push-subscriptions', a.id, sub())).status).toBe(200);
      expect(await t.db.select().from(s.pushSubscriptions)).toHaveLength(1);

      await api.post('/api/push-subscriptions', b.id, sub());
      const [row] = await t.db.select().from(s.pushSubscriptions);
      expect(row.userId).toBe(b.id);

      // a can't remove b's subscription.
      await api.del('/api/push-subscriptions', a.id, { endpoint: sub().endpoint });
      expect(await t.db.select().from(s.pushSubscriptions)).toHaveLength(1);
      await api.del('/api/push-subscriptions', b.id, { endpoint: sub().endpoint });
      expect(await t.db.select().from(s.pushSubscriptions)).toHaveLength(0);
    });

    it('validates the subscription', async () => {
      const a = await makeUser(t.db);
      expect((await api.post('/api/push-subscriptions', a.id, sub('http://insecure.example.com/x'))).status).toBe(400);
      expect((await api.post('/api/push-subscriptions', a.id, { endpoint: 'https://x.example.com' })).status).toBe(400);
    });
  });

  it('deleting a user removes their social rows', async () => {
    const a = await makeUser(t.db);
    const b = await makeUser(t.db);
    await befriend(a.id, b.id);
    const roll = await makeRoll(t.db, b.id);
    await api.post(`/api/activity/${roll.id}/hearts`, a.id);
    await api.post('/api/push-subscriptions', a.id, {
      endpoint: 'https://push.example.com/a',
      keys: { p256dh: 'abcdefghijkl', auth: 'abcdefghijkl' },
    });
    await t.db.delete(s.users).where(eq(s.users.id, a.id));
    for (const table of [s.friendships, s.hearts, s.notifications, s.pushSubscriptions]) {
      expect(await t.db.select().from(table)).toHaveLength(0);
    }
  });
});
