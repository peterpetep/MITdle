// Profiles, badges and the achievement engine against Postgres (§8). Skipped without TEST_DATABASE_URL.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';
import * as s from '../src/db/schema';
import { createApp } from '../src/app';
import type { AppEnv } from '../src/context';
import { handleError } from '../src/lib/errors';
import { gameData } from '../src/game/classes';
import { recordRollBadges } from '../src/badges/collection';
import { processUser } from '../src/achievements/process';
import { applyShowcase } from '../src/achievements/showcase';
import showcaseRoutes from '../src/routes/userShowcase';
import type * as T from '../src/types';

describe.skipIf(!hasDb)('profiles & achievements', () => {
  let t: TestDb;
  let app: ReturnType<typeof createApp>;
  beforeAll(async () => {
    t = await testDb();
    app = createApp({ db: t.db, distDir: '/nonexistent' });
  }, 60_000);
  afterAll(() => t?.drop());
  beforeEach(() => t.truncate());

  /** A roll of a real class, with user_badges recorded like POST /api/rolls does. */
  async function rollClass(userId: string, classId: string, n: number, day: string) {
    const c = gameData().byId.get(classId)!;
    const r = await makeRoll(t.db, userId, {
      classId,
      title: c.t,
      ep: c.ep,
      tier: c.tr,
      pc: c.pc,
      bp: c.bp,
      rk: c.rk,
      badges: c.b,
      scoring: c.s,
      rollNumber: n,
      day,
      createdAt: new Date(`${day}T15:00:00Z`),
    });
    await recordRollBadges(t.db, r);
    return r;
  }

  const get = async <R>(path: string) => {
    const r = await app.request(path);
    return { status: r.status, body: (await r.json()) as R };
  };

  it('records user_badges per roll', async () => {
    const u = await makeUser(t.db);
    const r1 = await rollClass(u.id, '18.01', 1, '2026-12-01');
    const r2 = await rollClass(u.id, '18.02', 2, '2026-12-02');
    const [dept] = await t.db.select().from(s.userBadges).where(eq(s.userBadges.badgeId, 'DEPT_18'));
    expect(dept).toMatchObject({ earnCount: 2, firstRollId: r1.id, lastRollId: r2.id });
  });

  it('processes rolls incrementally, notifies once, and is idempotent', async () => {
    const u = await makeUser(t.db);
    await rollClass(u.id, '18.01', 1, '2026-12-01');
    const pushed: string[] = [];
    const first = await processUser(t.db, u.id, { onNotification: (id) => void pushed.push(id) });
    expect(first.rebuilt).toBe(false);
    expect(first.upgrades.map((x) => x.definitionId)).toContain('roller');
    expect(pushed).toHaveLength(first.upgrades.length);
    pushed.length = 0;

    await rollClass(u.id, '18.01', 2, '2026-12-02');
    const second = await processUser(t.db, u.id, { onNotification: (id) => void pushed.push(id) });
    expect(second.folded).toBe(1);
    expect(second.upgrades.map((x) => x.definitionId)).toContain('deja-vu');
    expect(pushed.length).toBe(second.upgrades.length);
    const notes = await t.db.select().from(s.notifications).where(eq(s.notifications.userId, u.id));
    expect(notes.some((x) => x.type === 'achievement_unlocked' && x.data.definitionId === 'deja-vu')).toBe(true);

    const again = await processUser(t.db, u.id);
    expect(again).toMatchObject({ folded: 0, upgrades: [] });

    const [award] = await t.db.select().from(s.achievementAwards).where(eq(s.achievementAwards.definitionId, 'deja-vu'));
    expect(award!.rollIds).toHaveLength(1);
  });

  it('Plus One counts friend-code signups without any roll', async () => {
    const inviter = await makeUser(t.db);
    await makeUser(t.db, { invitedBy: inviter.id });
    await processUser(t.db, inviter.id, { onNotification: () => {} });
    await makeUser(t.db, { invitedBy: inviter.id });
    await makeUser(t.db, { invitedBy: inviter.id });
    const r = await processUser(t.db, inviter.id, { onNotification: () => {} });
    expect(r.upgrades).toEqual([{ definitionId: 'plus-one', scope: 'lifetime', tier: 2, previousTier: 1 }]);
    expect(r.notificationIds).toHaveLength(1);
  });

  it('reconcile rebuilds badges and lowers awards the rolls no longer support', async () => {
    const u = await makeUser(t.db, { featuredAchievements: ['trash-debut'], titleAward: 'trash-debut:3' });
    await rollClass(u.id, '18.01', 1, '2026-12-01');
    await t.db.insert(s.achievementAwards).values({ userId: u.id, definitionId: 'trash-debut', tier: 3 });
    await t.db.update(s.userBadges).set({ earnCount: 99 });
    const r = await processUser(t.db, u.id, { reconcile: true });
    expect(r.lowered).toBe(1);
    expect(r.notificationIds).toHaveLength(0);
    const awards = await t.db.select().from(s.achievementAwards).where(eq(s.achievementAwards.userId, u.id));
    expect(awards.some((a) => a.definitionId === 'trash-debut')).toBe(false);
    expect(awards.some((a) => a.definitionId === 'roller')).toBe(true);
    const [user] = await t.db.select().from(s.users).where(eq(s.users.id, u.id));
    expect(user).toMatchObject({ featuredAchievements: [], titleAward: null });
    const badges = await t.db.select().from(s.userBadges).where(eq(s.userBadges.userId, u.id));
    expect(badges.every((b) => b.earnCount === 1)).toBe(true);
    expect(badges.map((b) => b.badgeId).sort()).toEqual([...gameData().byId.get('18.01')!.b].sort());
  });

  it('validates the showcase (featured ≤3 earned, title must be earned and titled)', async () => {
    const u = await makeUser(t.db);
    await t.db.insert(s.achievementAwards).values([
      { userId: u.id, definitionId: 'roller', tier: 5 },
      { userId: u.id, definitionId: 'deja-vu', tier: 1 },
    ]);
    expect(await applyShowcase(t.db, u, { featured: ['roller', 'deja-vu'], title: 'roller:5' })).toEqual({
      featuredAchievements: ['roller', 'deja-vu'],
      titleAward: 'roller:5',
    });
    expect(await applyShowcase(t.db, u, { title: null })).toEqual({ titleAward: null });
    await expect(applyShowcase(t.db, u, { featured: ['mythic'] })).rejects.toThrow(/not earned/);
    await expect(applyShowcase(t.db, u, { featured: ['roller', 'roller'] })).rejects.toThrow(/different/);
    await expect(applyShowcase(t.db, u, { featured: ['a', 'b', 'c', 'd'] })).rejects.toThrow(/at most/);
    await expect(applyShowcase(t.db, u, { title: 'roller:1' })).rejects.toThrow(/no title/);
    await expect(applyShowcase(t.db, u, { title: 'mythic:3' })).rejects.toThrow(/not earned/);
  });

  it('serves the public profile, roll pages, permalink, badges and achievements', async () => {
    const u = await makeUser(t.db, { displayName: 'Beaver', favoriteBadges: ['DEPT_18', 'LEGEND', 'GIR'] });
    for (let i = 1; i <= 23; i++) await rollClass(u.id, i % 2 ? '18.01' : '8.01', i, `2026-11-${String(i).padStart(2, '0')}`);
    await t.db.insert(s.achievementAwards).values({ userId: u.id, definitionId: 'roller', tier: 2 });
    await t.db.update(s.users).set({ featuredAchievements: ['roller'], titleAward: null }).where(eq(s.users.id, u.id));
    await processUser(t.db, u.id);

    const p = await get<T.PublicProfileResponse>('/api/users/beaver');
    expect(p.status).toBe(200);
    expect(p.body.user).toMatchObject({ displayName: 'Beaver', favoriteBadges: ['DEPT_18', 'LEGEND'] });
    expect(p.body.favoriteBadges).toHaveLength(3);
    expect(p.body.rollCount).toBe(23);
    expect(p.body.relationship).toBe('none');
    expect(p.body.featuredAchievements.map((a) => a.definitionId)).toEqual(['roller']);
    expect(p.body.recentRolls.items).toHaveLength(20);
    expect(p.body.recentRolls.items[0]!.rollNumber).toBe(23);

    const next = await get<T.Page<T.RollView>>(`/api/users/Beaver/rolls?cursor=${p.body.recentRolls.nextCursor}`);
    expect(next.body.items.map((r) => r.rollNumber)).toEqual([3, 2, 1]);
    expect(next.body.nextCursor).toBeNull();

    const roll = await get<T.RollActivity>('/api/users/beaver/roll/2');
    expect(roll.body).toMatchObject({ classId: '8.01', rollNumber: 2, permalink: '/u/Beaver/roll/2', heartCount: 0 });
    expect((await get('/api/users/beaver/roll/99')).status).toBe(404);
    expect((await get('/api/users/nobody')).status).toBe(404);

    const badges = await get<T.BadgeCollectionResponse>('/api/users/beaver/badges');
    const legend = badges.body.badges.find((b) => b.badgeId === 'LEGEND')!;
    expect(legend).toMatchObject({ earnCount: 23, level: 6 });
    expect(badges.body.sets).toHaveLength(11);

    const detail = await get<T.BadgeDetailResponse>('/api/users/beaver/badges/DEPT_8');
    expect(detail.body.earned).toMatchObject({ earnCount: 11, level: 4 });
    expect(detail.body.nextLevelAt).toBe(12);
    expect(detail.body.rolls.items.every((r) => r.classId === '8.01')).toBe(true);
    expect((await get('/api/users/beaver/badges/NOPE')).status).toBe(404);

    const ach = await get<T.AchievementsResponse>('/api/users/beaver/achievements');
    expect(ach.body.definitions.length).toBeGreaterThan(20);
    expect(ach.body.awards.find((a) => a.definitionId === 'legend-hunter')).toMatchObject({ tier: 1 });
    expect(ach.body.progress.find((x) => x.definitionId === 'roller')).toMatchObject({ best: 23 });
  });

  it('serves the dex: one entry per class with every roll number', async () => {
    const u = await makeUser(t.db, { displayName: 'Beaver' });
    await rollClass(u.id, '8.01', 1, '2026-12-01');
    await rollClass(u.id, '18.01', 2, '2026-12-02');
    await rollClass(u.id, '8.01', 3, '2026-12-03');

    const dex = await get<T.DexResponse>('/api/users/beaver/dex');
    expect(dex.status).toBe(200);
    expect(dex.body.user.displayName).toBe('Beaver');
    expect(dex.body.entries).toEqual([
      { classId: '8.01', rollNumbers: [1, 3], firstCollectedAt: '2026-12-01T15:00:00.000Z' },
      { classId: '18.01', rollNumbers: [2], firstCollectedAt: '2026-12-02T15:00:00.000Z' },
    ]);
    expect((await get('/api/users/nobody/dex')).status).toBe(404);

    const other = await makeUser(t.db, { displayName: 'Empty' });
    expect((await get<T.DexResponse>(`/api/users/${other.displayName}/dex`)).body.entries).toEqual([]);
  });

  it('favorite badges must be earned; self routes need a user', async () => {
    const u = await makeUser(t.db);
    await rollClass(u.id, '18.01', 1, '2026-12-01');
    const signedIn = (user: s.User | null) => {
      const a = new Hono<AppEnv>();
      a.onError(handleError);
      a.use('*', async (c, next) => {
        c.set('db', t.db);
        c.set('user', user);
        c.set('session', null);
        await next();
      });
      a.route('/', showcaseRoutes);
      return a;
    };
    const put = (a: Hono<AppEnv>, badgeIds: string[]) =>
      a.request('/user/favorite-badges', { method: 'PUT', body: JSON.stringify({ badgeIds }), headers: { 'content-type': 'application/json' } });

    expect((await signedIn(null).request('/user/badges')).status).toBe(401);
    expect((await signedIn(null).request('/user/dex')).status).toBe(401);
    const a = signedIn(u);
    const mine = (await (await a.request('/user/dex')).json()) as T.DexResponse;
    expect(mine.entries.map((e) => e.classId)).toEqual(['18.01']);
    expect((await put(a, ['LEGEND', 'DEPT_18'])).status).toBe(200);
    const [row] = await t.db.select().from(s.users).where(eq(s.users.id, u.id));
    expect(row!.favoriteBadges).toEqual(['LEGEND', 'DEPT_18']);
    expect((await put(a, ['NICE'])).status).toBe(400);
    expect((await put(a, ['LEGEND', 'LEGEND'])).status).toBe(400);
    expect((await a.request('/user/achievements')).status).toBe(200);
  });
});
