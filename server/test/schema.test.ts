// Schema contract tests against a real Postgres (skipped without TEST_DATABASE_URL).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';
import * as s from '../src/db/schema';

describe.skipIf(!hasDb)('schema', () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await testDb();
  }, 60_000);
  afterAll(() => t?.drop());
  beforeEach(() => t.truncate());

  it('display names are case-insensitively unique', async () => {
    await makeUser(t.db, { displayName: 'Beaver' });
    await expect(makeUser(t.db, { displayName: 'beaver' })).rejects.toThrow();
  });

  it('allows one roll per user per day and unique roll numbers', async () => {
    const u = await makeUser(t.db);
    await makeRoll(t.db, u.id, { day: '2026-12-10', rollNumber: 1 });
    await expect(makeRoll(t.db, u.id, { day: '2026-12-10', rollNumber: 2 })).rejects.toThrow();
    await expect(makeRoll(t.db, u.id, { day: '2026-12-11', rollNumber: 1 })).rejects.toThrow();
    await makeRoll(t.db, u.id, { day: '2026-12-11', rollNumber: 2 });
    const inserted = await t.db
      .insert(s.rolls)
      .values({ ...(await t.db.select().from(s.rolls).limit(1))[0], id: undefined, day: '2026-12-11', rollNumber: 9 })
      .onConflictDoNothing()
      .returning();
    expect(inserted).toHaveLength(0); // ON CONFLICT (user_id, day) DO NOTHING path used by POST /api/rolls
  });

  it('allows only one pending friend request per pair, in either direction', async () => {
    const a = await makeUser(t.db);
    const b = await makeUser(t.db);
    await t.db.insert(s.friendRequests).values({ fromId: a.id, toId: b.id });
    await expect(t.db.insert(s.friendRequests).values({ fromId: b.id, toId: a.id })).rejects.toThrow();
    await t.db.update(s.friendRequests).set({ status: 'declined' });
    await t.db.insert(s.friendRequests).values({ fromId: b.id, toId: a.id });
  });

  it('caps featured achievements at 3', async () => {
    await expect(makeUser(t.db, { featuredAchievements: ['a', 'b', 'c', 'd'] })).rejects.toThrow();
  });

  it('deleting a user removes every row they own', async () => {
    const a = await makeUser(t.db);
    const b = await makeUser(t.db, {});
    const ra = await makeRoll(t.db, a.id);
    const rb = await makeRoll(t.db, b.id);
    const hash = Buffer.from('x'.repeat(32));
    await t.db.insert(s.sessions).values({ userId: a.id, tokenHash: hash, expiresAt: new Date(Date.now() + 1e6) });
    await t.db.insert(s.magicLinks).values({
      tokenHash: hash,
      emailHash: hash,
      purpose: 'email_change',
      userId: a.id,
      expiresAt: new Date(Date.now() + 1e5),
    });
    await t.db.insert(s.hearts).values([
      { rollId: rb.id, userId: a.id },
      { rollId: ra.id, userId: b.id },
    ]);
    await t.db.insert(s.friendRequests).values({ fromId: a.id, toId: b.id, status: 'accepted' });
    await t.db.insert(s.friendships).values([
      { userId: a.id, friendId: b.id },
      { userId: b.id, friendId: a.id },
    ]);
    await t.db.insert(s.notifications).values([
      { userId: b.id, type: 'heart_received', actorId: a.id, rollId: rb.id },
      { userId: a.id, type: 'friend_accepted', actorId: b.id },
    ]);
    await t.db.insert(s.pushSubscriptions).values({ endpoint: 'https://push/1', userId: a.id, p256dh: 'k', auth: 'a' });
    await t.db.insert(s.userBadges).values({ userId: a.id, badgeId: 'DEPT_18', firstRollId: ra.id, lastRollId: ra.id });
    await t.db.insert(s.achievementAwards).values({ userId: a.id, definitionId: 'roller', tier: 1, rollIds: [ra.id] });
    await t.db.insert(s.achievementProgress).values({ userId: a.id, version: 1 });
    await t.db.insert(s.userTotals).values({ userId: a.id, lifetimeEp: 1 });
    const c = await makeUser(t.db, { invitedBy: a.id });

    await t.db.delete(s.users).where(eq(s.users.id, a.id));

    const count = async (q: ReturnType<typeof sql>) => Number((await t.db.execute<{ n: string }>(q))[0].n);
    const aId = a.id;
    expect(await count(sql`select count(*) n from rolls where user_id = ${aId}`)).toBe(0);
    expect(await count(sql`select count(*) n from sessions where user_id = ${aId}`)).toBe(0);
    expect(await count(sql`select count(*) n from magic_links where user_id = ${aId}`)).toBe(0);
    expect(await count(sql`select count(*) n from hearts`)).toBe(0); // given by a, and on a's roll
    expect(await count(sql`select count(*) n from friend_requests`)).toBe(0);
    expect(await count(sql`select count(*) n from friendships`)).toBe(0);
    expect(await count(sql`select count(*) n from notifications`)).toBe(0);
    expect(await count(sql`select count(*) n from push_subscriptions`)).toBe(0);
    expect(await count(sql`select count(*) n from user_badges`)).toBe(0);
    expect(await count(sql`select count(*) n from achievement_awards`)).toBe(0);
    expect(await count(sql`select count(*) n from achievement_progress`)).toBe(0);
    expect(await count(sql`select count(*) n from user_totals`)).toBe(0);
    // b's own roll survives; c survives with invited_by cleared.
    expect(await count(sql`select count(*) n from rolls where user_id = ${b.id}`)).toBe(1);
    const [cAfter] = await t.db.select().from(s.users).where(eq(s.users.id, c.id));
    expect(cAfter.invitedBy).toBeNull();
  });

  it('every foreign key to users cascades (except invited_by)', async () => {
    const rows = await t.db.execute<{ tbl: string; col: string; rule: string }>(sql`
      select tc.table_name tbl, kcu.column_name col, rc.delete_rule rule
      from information_schema.referential_constraints rc
      join information_schema.table_constraints tc on tc.constraint_name = rc.constraint_name
      join information_schema.key_column_usage kcu on kcu.constraint_name = rc.constraint_name
      join information_schema.constraint_column_usage ccu on ccu.constraint_name = rc.constraint_name
      where ccu.table_name = 'users' and tc.table_schema = 'public'`);
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) {
      const expected = r.tbl === 'users' && r.col === 'invited_by' ? 'SET NULL' : 'CASCADE';
      expect(`${r.tbl}.${r.col}:${r.rule}`).toBe(`${r.tbl}.${r.col}:${expected}`);
    }
  });

  it('migrations are idempotent under the advisory lock', async () => {
    const { runMigrations } = await import('../src/db/migrate');
    await Promise.all([runMigrations(t.url), runMigrations(t.url)]);
  });
});
