// notify.push delivery: payloads, prefs, dead-subscription pruning (S5, agent C).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { WebPushError } from 'web-push';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';
import * as s from '../src/db/schema';
import { createNotification, setPushEnqueuer } from '../src/lib/notify';
import { sendNotificationPush, type PushSender, type PushTarget } from '../src/lib/push';
import type { PushPayload } from '../src/types';

describe.skipIf(!hasDb)('push delivery', () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await testDb();
    setPushEnqueuer(async () => {});
  }, 60_000);
  afterAll(async () => {
    setPushEnqueuer(null);
    await t?.drop();
  });
  beforeEach(() => t.truncate());

  const recorder = (fail: Record<string, number> = {}) => {
    const sent: { target: PushTarget; payload: PushPayload }[] = [];
    const sender: PushSender = async (target, payload) => {
      const code = fail[target.endpoint];
      if (code) throw new WebPushError('nope', code, {}, '', target.endpoint);
      sent.push({ target, payload });
      return 201;
    };
    return { sent, sender };
  };

  const subscribe = (userId: string, endpoint: string) =>
    t.db.insert(s.pushSubscriptions).values({ endpoint, userId, p256dh: 'p256dh-key', auth: 'auth-key' });

  it('sends a heart push with title, url and a per-roll tag', async () => {
    const owner = await makeUser(t.db, { displayName: 'owner' });
    const fan = await makeUser(t.db, { displayName: 'fan' });
    const roll = await makeRoll(t.db, owner.id, { classId: '8.01', title: 'Physics I', ep: 4321 });
    await subscribe(owner.id, 'https://push.example.com/1');
    await subscribe(owner.id, 'https://push.example.com/2');
    const n = await createNotification(t.db, {
      userId: owner.id,
      type: 'heart_received',
      actorId: fan.id,
      rollId: roll.id,
      data: { count: 1 },
    });

    const { sent, sender } = recorder();
    const r = await sendNotificationPush(t.db, n.id, { sender });
    expect(r).toMatchObject({ sent: 2, removed: 0, failed: 0 });
    expect(sent[0].payload).toEqual({
      title: 'fan hearted your roll',
      body: '8.01 Physics I · 4,321 EP',
      url: '/u/owner/roll/1',
      tag: `heart:${roll.id}`,
    });
    const subs = await t.db.select().from(s.pushSubscriptions);
    expect(subs.every((x) => x.lastOkAt)).toBe(true);
  });

  it('prunes 404/410 subscriptions and reports other failures', async () => {
    const u = await makeUser(t.db);
    const a = await makeUser(t.db, { displayName: 'asker' });
    await subscribe(u.id, 'https://push.example.com/gone');
    await subscribe(u.id, 'https://push.example.com/missing');
    await subscribe(u.id, 'https://push.example.com/flaky');
    await subscribe(u.id, 'https://push.example.com/ok');
    const n = await createNotification(t.db, { userId: u.id, type: 'friend_request', actorId: a.id, data: { requestId: a.id } });
    const { sent, sender } = recorder({
      'https://push.example.com/gone': 410,
      'https://push.example.com/missing': 404,
      'https://push.example.com/flaky': 500,
    });
    const r = await sendNotificationPush(t.db, n.id, { sender });
    expect(r).toMatchObject({ sent: 1, removed: 2, failed: 1 });
    expect(sent[0].payload).toMatchObject({ title: 'asker sent you a friend request', url: '/friends?tab=requests' });
    const left = (await t.db.select().from(s.pushSubscriptions)).map((x) => x.endpoint).sort();
    expect(left).toEqual(['https://push.example.com/flaky', 'https://push.example.com/ok']);
  });

  it('skips users with push off, read notifications, and no subscriptions', async () => {
    const u = await makeUser(t.db, { pushEnabled: false });
    const v = await makeUser(t.db);
    const w = await makeUser(t.db);
    await subscribe(u.id, 'https://push.example.com/u');
    await subscribe(v.id, 'https://push.example.com/v');
    const { sent, sender } = recorder();

    const n1 = await createNotification(t.db, { userId: u.id, type: 'friend_accepted', actorId: v.id, data: {} });
    expect((await sendNotificationPush(t.db, n1.id, { sender })).skipped).toBe('disabled');

    const n2 = await createNotification(t.db, { userId: v.id, type: 'friend_accepted', actorId: u.id, data: {} });
    await t.db.update(s.notifications).set({ readAt: new Date() }).where(eq(s.notifications.id, n2.id));
    expect((await sendNotificationPush(t.db, n2.id, { sender })).skipped).toBe('read');

    const n3 = await createNotification(t.db, { userId: w.id, type: 'friend_accepted', actorId: u.id, data: {} });
    expect((await sendNotificationPush(t.db, n3.id, { sender })).skipped).toBe('no_subscriptions');
    expect((await sendNotificationPush(t.db, '00000000-0000-4000-8000-000000000000', { sender })).skipped).toBe('missing');
    expect(sent).toHaveLength(0);
  });

  it('is a no-op without VAPID keys', async () => {
    const u = await makeUser(t.db);
    const n = await createNotification(t.db, { userId: u.id, type: 'friend_accepted', data: {} });
    expect((await sendNotificationPush(t.db, n.id)).skipped).toBe('no_vapid');
  });
});
