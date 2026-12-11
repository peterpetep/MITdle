// Rolls, home, stats and leaderboards (agent B) against a real Postgres.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { AppEnv } from '../src/context';
import type { User } from '../src/db/schema';
import * as s from '../src/db/schema';
import { handleError } from '../src/lib/errors';
import { env } from '../src/env';
import { resetRateLimits } from '../src/lib/rateLimit';
import { gameData } from '../src/game/classes';
import { dayKey, weekStartKey } from '../src/game/day';
import { claimGuestRoll, makeGuestClaim, setClassPicker, verifyGuestClaim } from '../src/game/roll';
import home from '../src/routes/home';
import rolls from '../src/routes/rolls';
import stats from '../src/routes/stats';
import leaderboard, { clearLeaderboardCache } from '../src/routes/leaderboard';
import type {
  GlobalStatsResponse,
  GuestRollResponse,
  HomeResponse,
  HomeShowcaseResponse,
  LeaderboardResponse,
  RollCreateResponse,
} from '../src/types';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';

describe('weekStartKey', () => {
  it('returns the Monday of the Mon–Sun week', () => {
    expect(weekStartKey('2026-12-10')).toBe('2026-12-07'); // Thursday
    expect(weekStartKey('2026-12-07')).toBe('2026-12-07'); // Monday
    expect(weekStartKey('2026-12-13')).toBe('2026-12-07'); // Sunday
    expect(weekStartKey('2027-01-01')).toBe('2026-12-28'); // across a year
  });
});

describe('guest claims', () => {
  it('verifies its own claims and rejects tampering or stale days', () => {
    const id = gameData().classes[0].id;
    const today = dayKey();
    const claim = makeGuestClaim(id, today);
    expect(verifyGuestClaim(claim)).toEqual({ classId: id, day: today });
    const [body, mac] = claim.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), c: gameData().classes[1].id })).toString('base64url');
    expect(verifyGuestClaim(`${forged}.${mac}`)).toBeNull();
    expect(verifyGuestClaim(makeGuestClaim(id, '2001-01-01'))).toBeNull();
    expect(verifyGuestClaim('garbage')).toBeNull();
  });
});

describe.skipIf(!hasDb)('rolls, home, stats, leaderboards', () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await testDb();
  }, 60_000);
  afterAll(() => t?.drop());
  beforeEach(async () => {
    await t.truncate();
    resetRateLimits();
    clearLeaderboardCache(t.db);
  });
  let restore: (() => void) | null = null;
  afterEach(() => {
    restore?.();
    restore = null;
  });

  /** The B routes behind a fake session, since loadSession belongs to agent A. */
  function appAs(user: User | null) {
    const app = new Hono<AppEnv>();
    app.onError(handleError);
    app.use('*', async (c, next) => {
      c.set('db', t.db);
      c.set('user', user);
      c.set('session', null);
      await next();
    });
    for (const r of [home, rolls, stats, leaderboard]) app.route('/api', r);
    return app;
  }
  const post = (app: Hono<AppEnv>, path: string) =>
    app.request(path, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
  const forceClass = (id: string) => {
    const i = gameData().classes.findIndex((c) => c.id === id);
    restore = setClassPicker(() => i);
    return gameData().classes[i];
  };
  const today = () => dayKey();
  const yesterday = () => {
    const d = new Date(`${today()}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  };

  it('POST /rolls rolls once per day, then 409s with the existing roll', async () => {
    const u = await makeUser(t.db, { displayName: 'beaver' });
    const cls = forceClass(gameData().classes[3].id);
    const app = appAs(u);

    const r1 = await post(app, '/api/rolls');
    expect(r1.status).toBe(201);
    const b1 = (await r1.json()) as RollCreateResponse;
    expect(b1.roll).toMatchObject({ classId: cls.id, ep: cls.ep, tier: cls.tr, rollNumber: 1, day: today() });
    expect(b1.rollNumber).toBe(1);
    expect(b1.permalink).toBe('/u/beaver/roll/1');
    expect(b1.lifetimeEp).toBe(cls.ep);

    const r2 = await post(app, '/api/rolls');
    expect(r2.status).toBe(409);
    const b2 = (await r2.json()) as { error: { code: string }; roll: { id: string }; lifetimeEp: number };
    expect(b2.error.code).toBe('already_rolled');
    expect(b2.roll.id).toBe(b1.roll.id);
    expect(b2.lifetimeEp).toBe(cls.ep);

    const badges = await t.db.select().from(s.userBadges).where(eq(s.userBadges.userId, u.id));
    expect(badges.map((b) => b.badgeId).sort()).toEqual([...cls.b].sort());
    expect(badges.every((b) => b.earnCount === 1 && b.firstRollId === b1.roll.id)).toBe(true);
    const [tot] = await t.db.select().from(s.userTotals).where(eq(s.userTotals.userId, u.id));
    expect(tot).toMatchObject({ lifetimeEp: cls.ep, rolls: 1, badges: cls.b.length });
  });

  it('numbers rolls per user and accumulates lifetime EP and badge counts', async () => {
    const u = await makeUser(t.db);
    const cls = gameData().classes[5];
    await makeRoll(t.db, u.id, { day: yesterday(), rollNumber: 1, ep: 100, badges: cls.b });
    await t.db.insert(s.userBadges).values(cls.b.map((badgeId) => ({ userId: u.id, badgeId })));
    forceClass(cls.id);
    const r = await post(appAs(u), '/api/rolls');
    const b = (await r.json()) as RollCreateResponse;
    expect(b.rollNumber).toBe(2);
    expect(b.lifetimeEp).toBe(100 + cls.ep);
    const ub = await t.db.select().from(s.userBadges).where(eq(s.userBadges.userId, u.id));
    expect(ub.every((x) => x.earnCount === 2 && x.lastRollId === b.roll.id)).toBe(true);
  });

  it('POST /rolls needs a signed-in user', async () => {
    const r = await post(appAs(null), '/api/rolls');
    expect(r.status).toBe(401);
  });

  it('POST /rolls/guest is 404 while guest claiming is disabled', async () => {
    const r = await post(appAs(null), '/api/rolls/guest');
    expect(r.status).toBe(404);
  });

  it('claimGuestRoll is a no-op while the flag is off', async () => {
    const u = await makeUser(t.db);
    const claim = makeGuestClaim(gameData().classes[0].id, today());
    expect(await claimGuestRoll(t.db, u.id, claim)).toBeNull();
  });

  it('with guest claiming on, a guest roll can be claimed once at signup', async () => {
    env.GUEST_ROLL_CLAIMING_ENABLED = true;
    try {
      const cls = forceClass(gameData().classes[7].id);
      const g = await post(appAs(null), '/api/rolls/guest');
      expect(g.status).toBe(200);
      const body = (await g.json()) as GuestRollResponse;
      expect(body).toMatchObject({ classId: cls.id, day: today(), ep: cls.ep });
      const u = await makeUser(t.db);
      const roll = await t.db.transaction((tx) => claimGuestRoll(tx, u.id, body.claim));
      expect(roll).toMatchObject({ classId: cls.id, rollNumber: 1, day: today() });
      expect(await claimGuestRoll(t.db, u.id, body.claim)).toBeNull(); // already rolled today
      expect((await post(appAs(u), '/api/rolls')).status).toBe(409);
    } finally {
      env.GUEST_ROLL_CLAIMING_ENABLED = false;
    }
  });

  it('GET /home returns your roll, totals, the best roll and the roll count', async () => {
    const a = await makeUser(t.db, { displayName: 'alice' });
    const b = await makeUser(t.db, { displayName: 'bob' });
    await makeRoll(t.db, a.id, { day: yesterday(), rollNumber: 1, ep: 50 });
    const aToday = await makeRoll(t.db, a.id, { day: today(), rollNumber: 2, ep: 500 });
    const bToday = await makeRoll(t.db, b.id, { day: today(), rollNumber: 1, ep: 9000 });
    await t.db.insert(s.hearts).values({ rollId: bToday.id, userId: a.id });
    await t.db.insert(s.notifications).values({ userId: a.id, type: 'friend_accepted', actorId: b.id });

    const h = (await (await appAs(a).request('/api/home')).json()) as HomeResponse;
    expect(h.day).toBe(today());
    expect(h.todayRoll?.id).toBe(aToday.id);
    expect(h.todayRoll?.permalink).toBe('/u/alice/roll/2');
    expect(h.lifetimeEp).toBe(550);
    expect(h.rollCount).toBe(2);
    expect(h.rollsToday).toBe(2);
    expect(h.unreadNotifications).toBe(1);
    expect(h.todayBestRoll).toMatchObject({ id: bToday.id, heartCount: 1, hasHearted: true, user: { displayName: 'bob' } });
    expect(h.msUntilNext).toBeGreaterThan(0);

    const out = (await (await appAs(null).request('/api/home')).json()) as HomeResponse;
    expect(out).toMatchObject({ todayRoll: null, lifetimeEp: 0, rollCount: 0, rollsToday: 2 });
    expect(out.todayBestRoll?.hasHearted).toBe(false);

    const show = (await (await appAs(null).request('/api/home?view=showcase')).json()) as HomeShowcaseResponse;
    expect(Object.keys(show).sort()).toEqual(['day', 'msUntilNext', 'rollsToday', 'todayBestRoll']);
  });

  it('GET /stats/global gives the best roll, or the worst with reverse=true', async () => {
    const a = await makeUser(t.db);
    const b = await makeUser(t.db);
    await makeRoll(t.db, a.id, { day: today(), ep: 10 });
    await makeRoll(t.db, b.id, { day: today(), ep: 20 });
    const best = (await (await appAs(null).request('/api/stats/global')).json()) as GlobalStatsResponse;
    expect(best.rollsToday).toBe(2);
    expect(best.roll?.ep).toBe(20);
    const worst = (await (await appAs(null).request('/api/stats/global?reverse=true')).json()) as GlobalStatsResponse;
    expect(worst.roll?.ep).toBe(10);
  });

  describe('leaderboards', () => {
    async function seed() {
      const [a, b, c, d] = [await makeUser(t.db, { displayName: 'aa' }), await makeUser(t.db, { displayName: 'bb' }), await makeUser(t.db, { displayName: 'cc' }), await makeUser(t.db, { displayName: 'dd' })];
      // Today: b 300, a 300 (later roll), c 100. d rolled only last year.
      await makeRoll(t.db, b.id, { day: today(), rollNumber: 2, ep: 300, createdAt: new Date(Date.now() - 60_000) });
      await makeRoll(t.db, a.id, { day: today(), rollNumber: 2, ep: 300 });
      await makeRoll(t.db, c.id, { day: today(), rollNumber: 1, ep: 100 });
      await makeRoll(t.db, a.id, { day: '2020-01-01', rollNumber: 1, ep: 5000 });
      await makeRoll(t.db, b.id, { day: '2020-01-02', rollNumber: 1, ep: 10 });
      await makeRoll(t.db, d.id, { day: '2020-01-03', rollNumber: 1, ep: 1 });
      await t.db.insert(s.userTotals).values([
        { userId: a.id, lifetimeEp: 5300, rolls: 2, badges: 3 },
        { userId: b.id, lifetimeEp: 310, rolls: 2, badges: 7 },
        { userId: c.id, lifetimeEp: 100, rolls: 1, badges: 3 },
        { userId: d.id, lifetimeEp: 1, rolls: 1, badges: 1 },
      ]);
      return { a, b, c, d };
    }
    const board = async (app: Hono<AppEnv>, path: string) => {
      const r = await app.request(path);
      expect(r.status).toBe(200);
      return (await r.json()) as LeaderboardResponse;
    };

    it('today ranks by EP with ties to the earlier roll, with roll activity', async () => {
      const { a, b, c } = await seed();
      const lb = await board(appAs(c), '/api/leaderboard/public?period=today');
      expect(lb.entries.map((e) => [e.rank, e.user.id, e.value])).toEqual([
        [1, b.id, 300],
        [2, a.id, 300],
        [3, c.id, 100],
      ]);
      expect(lb.entries[0].roll).toMatchObject({ ep: 300, heartCount: 0, hasHearted: false, user: { displayName: 'bb' } });
      expect(lb.me?.rank).toBe(3);
    });

    it('week sums this week; all-time and badges use user_totals with shared ranks', async () => {
      const { a, b, d } = await seed();
      const week = await board(appAs(null), '/api/leaderboard/public?period=week');
      expect(week.entries.map((e) => e.value)).toEqual([300, 300, 100]);
      expect(week.entries.map((e) => e.rank)).toEqual([1, 1, 3]);
      expect(week.me).toBeNull();

      const all = await board(appAs(d), '/api/leaderboard/public?period=all&limit=2');
      expect(all.entries.map((e) => [e.user.id, e.value])).toEqual([
        [a.id, 5300],
        [b.id, 310],
      ]);
      expect(all.me).toMatchObject({ rank: 4, value: 1 });

      const badges = await board(appAs(null), '/api/leaderboard/public?period=badges');
      expect(badges.entries.map((e) => [e.rank, e.value])).toEqual([
        [1, 7],
        [2, 3],
        [2, 3],
        [4, 1],
      ]);
    });

    it('friends board is you plus friends, and needs sign-in', async () => {
      const { a, b, c } = await seed();
      await t.db.insert(s.friendships).values([
        { userId: c.id, friendId: a.id },
        { userId: a.id, friendId: c.id },
      ]);
      const lb = await board(appAs(c), '/api/leaderboard/friends?period=today');
      expect(lb.scope).toBe('friends');
      expect(lb.entries.map((e) => [e.rank, e.user.id])).toEqual([
        [1, a.id],
        [2, c.id],
      ]);
      expect(lb.entries.some((e) => e.user.id === b.id)).toBe(false);
      expect(lb.me?.rank).toBe(2);
      expect((await appAs(null).request('/api/leaderboard/friends')).status).toBe(401);
    });

    it('caches for 60 s, personalizes hearts, and refreshes after a new roll', async () => {
      const { a, b } = await seed();
      const first = await board(appAs(a), '/api/leaderboard/public?period=today');
      await t.db.insert(s.hearts).values({ rollId: first.entries[0].roll!.id, userId: a.id });
      const again = await board(appAs(a), '/api/leaderboard/public?period=today');
      expect(again.generatedAt).toBe(first.generatedAt); // cached
      expect(again.entries[0].roll?.hasHearted).toBe(true); // but hasHearted is per viewer
      expect((await board(appAs(b), '/api/leaderboard/public?period=today')).entries[0].roll?.hasHearted).toBe(false);

      const newbie = await makeUser(t.db);
      const big = [...gameData().classes].sort((x, y) => y.ep - x.ep)[0];
      forceClass(big.id);
      expect((await post(appAs(newbie), '/api/rolls')).status).toBe(201);
      const after = await board(appAs(newbie), '/api/leaderboard/public?period=today');
      expect(after.entries[0].user.id).toBe(newbie.id);
      expect(after.me?.rank).toBe(1);
    });

    it('rejects a bad period', async () => {
      expect((await appAs(null).request('/api/leaderboard/public?period=year')).status).toBe(400);
    });
  });
});
