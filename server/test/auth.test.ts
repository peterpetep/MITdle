// Agent A: magic links, sessions, onboarding, account settings, deletion (§5).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

vi.mock('../src/lib/jobs', async (orig) => ({
  ...(await orig<typeof import('../src/lib/jobs')>()),
  enqueue: vi.fn(async () => 'job-id'),
}));

import { createApp } from '../src/app';
import { enqueue, JOBS } from '../src/lib/jobs';
import { captureMail } from '../src/lib/mailer';
import { resetRateLimits } from '../src/lib/rateLimit';
import { emailHash, tokenHash } from '../src/auth/hash';
import { displayNameProblem, newFriendCode, normalizeFriendCode } from '../src/auth/account';
import { ROLL_EVERY_MS } from '../src/auth/session';
import { magicLinks, pushSubscriptions, sessions, users } from '../src/db/schema';
import { FRIEND_CODE_ALPHABET, SESSION_COOKIE } from '../src/types';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';

const ORIGIN = 'http://localhost:8080';

describe('account rules (no DB)', () => {
  it('validates display names', () => {
    expect(displayNameProblem('beaver_42')).toBeNull();
    expect(displayNameProblem('ab')).toBe('invalid');
    expect(displayNameProblem('a'.repeat(21))).toBe('invalid');
    expect(displayNameProblem('has space')).toBe('invalid');
    expect(displayNameProblem('ADMIN')).toBe('reserved');
    expect(displayNameProblem('Settings')).toBe('reserved');
  });

  it('makes unambiguous friend codes and normalizes typed ones', () => {
    for (let i = 0; i < 200; i++) {
      const c = newFriendCode();
      expect(c).toHaveLength(8);
      for (const ch of c) expect(FRIEND_CODE_ALPHABET).toContain(ch);
      expect(c).not.toMatch(/[01OIL]/);
    }
    expect(normalizeFriendCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(normalizeFriendCode('ABCDEFG0')).toBeNull();
    expect(normalizeFriendCode('short')).toBeNull();
    expect(normalizeFriendCode(undefined)).toBeNull();
  });
});

describe.skipIf(!hasDb)('auth & accounts (DB)', () => {
  let t: TestDb;
  let app: ReturnType<typeof createApp>;
  const mail = captureMail();

  beforeAll(async () => {
    t = await testDb();
    app = createApp({ db: t.db, distDir: '/nonexistent' });
  });
  afterAll(async () => {
    mail.restore();
    await t?.drop();
  });
  beforeEach(async () => {
    await t.truncate();
    resetRateLimits();
    mail.messages.length = 0;
    vi.mocked(enqueue).mockClear();
  });

  /** A tiny cookie jar around app.request. */
  function client(ip = '203.0.113.7') {
    let cookie: string | null = null;
    async function req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
      const h: Record<string, string> = { 'x-forwarded-for': ip, 'user-agent': 'vitest', ...headers };
      if (cookie) h.cookie = `${SESSION_COOKIE}=${cookie}`;
      if (method !== 'GET') {
        h['content-type'] = 'application/json';
        h.origin = ORIGIN;
      }
      const res = await app.request(path, { method, headers: h, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
      const set = res.headers.get('set-cookie');
      if (set?.startsWith(`${SESSION_COOKIE}=`)) {
        const v = set.slice(SESSION_COOKIE.length + 1).split(';')[0];
        cookie = v && !/max-age=0/i.test(set) ? v : null;
      }
      return res;
    }
    return {
      req,
      get cookie() {
        return cookie;
      },
      json: async <T = any>(method: string, path: string, body?: unknown) => {
        const r = await req(method, path, body);
        return { status: r.status, body: (await r.json()) as T, res: r };
      },
    };
  }

  const tokenFromMail = () => {
    const m = mail.last();
    const match = m.text.match(/#token=([A-Za-z0-9_-]{43})/);
    if (!match) throw new Error('no token in email');
    return match[1];
  };

  async function signUp(c: ReturnType<typeof client>, email: string, name: string, extra: object = {}) {
    expect((await c.json('POST', '/api/auth', { email, ...extra })).status).toBe(200);
    const done = await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() });
    expect(done.body).toEqual({ status: 'pending' });
    const p = await c.json('POST', '/api/user/profile', { displayName: name });
    expect(p.status).toBe(200);
    return p.body.user;
  }

  it('sends a magic link without storing the address', async () => {
    const c = client();
    const r = await c.json('POST', '/api/auth', { email: '  Tim.Beaver@MIT.edu ' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
    expect(mail.messages).toHaveLength(1);
    expect(mail.last().to).toBe('Tim.Beaver@MIT.edu');
    expect(mail.last().html).toContain('/auth/callback#token=');

    const [link] = await t.db.select().from(magicLinks);
    expect(link.emailHash.equals(emailHash('tim.beaver@mit.edu'))).toBe(true);
    expect(link.tokenHash.equals(tokenHash(tokenFromMail()))).toBe(true);
    expect(link.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(5 * 60_000);
    // Nothing in the DB holds the plaintext address.
    const dump = JSON.stringify(await t.sql`select * from magic_links`);
    expect(dump.toLowerCase()).not.toContain('beaver');
  });

  it('rejects bad emails', async () => {
    const r = await client().json('POST', '/api/auth', { email: 'not-an-email' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('validation');
  });

  it('rate limits per IP and per email', async () => {
    const c = client('198.51.100.1');
    for (let i = 0; i < 5; i++) expect((await c.json('POST', '/api/auth', { email: `a${i}@x.com` })).status).toBe(200);
    const sixth = await c.json('POST', '/api/auth', { email: 'a9@x.com' });
    expect(sixth.status).toBe(429);
    expect(sixth.res.headers.get('retry-after')).toBeTruthy();

    resetRateLimits();
    for (let i = 0; i < 5; i++) {
      expect((await client(`198.51.100.${10 + i}`).json('POST', '/api/auth', { email: 'same@x.com' })).status).toBe(200);
    }
    expect((await client('198.51.100.99').json('POST', '/api/auth', { email: 'SAME@x.com' })).status).toBe(429);
  });

  it('signs up a new user through a pending session', async () => {
    const c = client();
    expect((await c.json('GET', '/api/auth/session')).body).toEqual({ status: 'signed_out' });
    await c.json('POST', '/api/auth', { email: 'new@mit.edu' });
    const done = await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() });
    expect(done.body).toEqual({ status: 'pending' });
    expect(c.cookie).toBeTruthy();
    expect(done.res.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    expect(done.res.headers.get('set-cookie')).toMatch(/SameSite=Lax/i);

    expect((await c.json('GET', '/api/auth/session')).body).toEqual({ status: 'pending', inviteCode: null });
    // Pending sessions can't use account routes yet.
    expect((await c.json('GET', '/api/user/me')).body.error.code).toBe('onboarding_required');

    expect((await c.json('GET', '/api/user/display-name?name=admin')).body).toEqual({ available: false, reason: 'reserved' });
    expect((await c.json('GET', '/api/user/display-name?name=x')).body).toEqual({ available: false, reason: 'invalid' });
    expect((await c.json('GET', '/api/user/display-name?name=Beaver')).body).toEqual({ available: true });

    const p = await c.json('POST', '/api/user/profile', { displayName: 'Beaver' });
    expect(p.status).toBe(200);
    expect(p.body.user).toMatchObject({ displayName: 'Beaver', title: null, pushEnabled: true });
    expect(p.body.user.friendCode).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);

    const s = await c.json('GET', '/api/auth/session');
    expect(s.body).toMatchObject({ status: 'signed_in', user: { displayName: 'Beaver' } });
    expect((await c.json('GET', '/api/user/me')).body.user.displayName).toBe('Beaver');
    const [sess] = await t.db.select().from(sessions);
    expect(sess.pendingEmailHash).toBeNull();
    expect(sess.ipHash).toBeTruthy();
  });

  it('refuses taken names case-insensitively', async () => {
    await makeUser(t.db, { displayName: 'Beaver' });
    const c = client();
    await c.json('POST', '/api/auth', { email: 'x@mit.edu' });
    await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() });
    expect((await c.json('GET', '/api/user/display-name?name=bEAVER')).body).toEqual({ available: false, reason: 'taken' });
    const r = await c.json('POST', '/api/user/profile', { displayName: 'BEAVER' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('name_taken');
  });

  it('signs an existing user straight in, and links are single-use', async () => {
    const a = client();
    await signUp(a, 'me@mit.edu', 'Returning');
    const b = client();
    await b.json('POST', '/api/auth', { email: 'ME@mit.edu' });
    const token = tokenFromMail();
    const r = await b.json('POST', '/api/auth/hash-sign-in', { token });
    expect(r.body).toMatchObject({ status: 'signed_in', emailChanged: false, user: { displayName: 'Returning' } });
    const again = await client().json('POST', '/api/auth/hash-sign-in', { token });
    expect(again.status).toBe(400);
  });

  it('refuses expired links', async () => {
    const c = client();
    await c.json('POST', '/api/auth', { email: 'late@mit.edu' });
    await t.db.update(magicLinks).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() })).status).toBe(400);
    expect((await c.json('POST', '/api/auth/hash-sign-in', { token: 'garbage' })).status).toBe(400);
  });

  it('GET /auth/callback?token= fallback sets the cookie and redirects', async () => {
    const c = client();
    await c.json('POST', '/api/auth', { email: 'fallback@mit.edu' });
    const r = await c.req('GET', `/auth/callback?token=${tokenFromMail()}`);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/welcome');
    expect(c.cookie).toBeTruthy();
    const bad = await client().req('GET', '/auth/callback?token=nope');
    expect(bad.headers.get('location')).toBe('/auth/callback?error=invalid');
  });

  it('records the inviter and queues Plus One', async () => {
    const inviter = await makeUser(t.db, { friendCode: 'ABCD2345' });
    const c = client();
    await c.json('POST', '/api/auth', { email: 'invited@mit.edu', inviteCode: 'abcd-2345' });
    await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() });
    expect((await c.json('GET', '/api/auth/session')).body).toEqual({ status: 'pending', inviteCode: 'ABCD2345' });
    const me = (await c.json('POST', '/api/user/profile', { displayName: 'Invitee' })).body.user;
    const [row] = await t.db.select().from(users).where(eq(users.id, me.id));
    expect(row.invitedBy).toBe(inviter.id);
    expect(enqueue).toHaveBeenCalledWith(JOBS.achievementsProcess, { userId: inviter.id, reason: 'signup' });
  });

  it('ignores an unknown invite code', async () => {
    const c = client();
    const me = await signUp(c, 'solo@mit.edu', 'Solo', { inviteCode: 'ZZZZZZZZ' });
    const [row] = await t.db.select().from(users).where(eq(users.id, me.id));
    expect(row.invitedBy).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('renames, re-cases and toggles push', async () => {
    await makeUser(t.db, { displayName: 'Taken' });
    const c = client();
    await signUp(c, 'r@mit.edu', 'Renamer');
    expect((await c.json('PUT', '/api/user/profile', { displayName: 'taken' })).body.error.code).toBe('name_taken');
    expect((await c.json('PUT', '/api/user/profile', { displayName: 'root' })).status).toBe(400);
    expect((await c.json('GET', '/api/user/display-name?name=RENAMER')).body).toEqual({ available: true });
    expect((await c.json('PUT', '/api/user/profile', { displayName: 'RENAMER' })).body.user.displayName).toBe('RENAMER');
    const r = await c.json('PUT', '/api/user/profile', { displayName: 'Fresh_Name', pushEnabled: false });
    expect(r.body.user).toMatchObject({ displayName: 'Fresh_Name', pushEnabled: false });
    // Showcase fields go through agent D's applyShowcase (stub: nothing earned yet).
    expect((await c.json('PUT', '/api/user/profile', { featured: [], title: null })).status).toBe(200);
    expect((await c.json('PUT', '/api/user/profile', { featured: ['roller'] })).status).toBe(400);
  });

  it('changes email via a link to the new address', async () => {
    const c = client();
    const me = await signUp(c, 'old@mit.edu', 'Mover');
    expect((await c.json('POST', '/api/user/email-change', { newEmail: 'OLD@mit.edu' })).status).toBe(400);
    expect((await c.json('POST', '/api/user/email-change', { newEmail: 'new@mit.edu' })).status).toBe(200);
    expect(mail.last().to).toBe('new@mit.edu');
    expect(mail.last().subject).toMatch(/new/i);
    const before = c.cookie;
    const r = await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() });
    expect(r.body).toMatchObject({ status: 'signed_in', emailChanged: true, user: { id: me.id } });
    expect(c.cookie).toBe(before); // same browser keeps its session
    const [row] = await t.db.select().from(users).where(eq(users.id, me.id));
    expect(row.emailHash.equals(emailHash('new@mit.edu'))).toBe(true);

    // Signing in with the new address finds the same account.
    const d = client();
    await d.json('POST', '/api/auth', { email: 'new@mit.edu' });
    expect((await d.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() })).body.user.id).toBe(me.id);
  });

  it("won't move an email onto an address another account uses", async () => {
    await makeUser(t.db, { emailHash: emailHash('used@mit.edu') });
    const c = client();
    await signUp(c, 'mine@mit.edu', 'Owner');
    expect((await c.json('POST', '/api/user/email-change', { newEmail: 'used@mit.edu' })).status).toBe(200);
    const r = await c.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() });
    expect(r.status).toBe(409);
  });

  it('signs out and removes this device’s push subscription', async () => {
    const c = client();
    const me = await signUp(c, 'out@mit.edu', 'Leaver');
    await t.db.insert(pushSubscriptions).values([
      { endpoint: 'https://push.example/1', userId: me.id, p256dh: 'k', auth: 'a' },
      { endpoint: 'https://push.example/2', userId: me.id, p256dh: 'k', auth: 'a' },
    ]);
    const r = await c.json('DELETE', '/api/auth', { endpoint: 'https://push.example/1' });
    expect(r.status).toBe(200);
    expect(c.cookie).toBeNull();
    expect(await t.db.select().from(sessions)).toHaveLength(0);
    expect((await t.db.select().from(pushSubscriptions)).map((s) => s.endpoint)).toEqual(['https://push.example/2']);
    expect((await c.json('GET', '/api/auth/session')).body).toEqual({ status: 'signed_out' });
  });

  it('clears a stale cookie and treats it as signed out', async () => {
    const c = client();
    await signUp(c, 'stale@mit.edu', 'Stale');
    await t.db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    const r = await c.json('GET', '/api/auth/session');
    expect(r.body).toEqual({ status: 'signed_out' });
    expect(c.cookie).toBeNull();
  });

  it('rolls the 30-day expiry forward', async () => {
    const c = client();
    await signUp(c, 'roll@mit.edu', 'Roller');
    const old = new Date(Date.now() - ROLL_EVERY_MS - 1000);
    await t.db.update(sessions).set({ lastSeenAt: old, expiresAt: new Date(Date.now() + 86_400_000) });
    const r = await c.req('GET', '/api/auth/session');
    expect(r.headers.get('set-cookie')).toContain(SESSION_COOKIE);
    const [s] = await t.db.select().from(sessions);
    expect(s.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  it('deletes the account and everything it owns', async () => {
    const c = client();
    const me = await signUp(c, 'bye@mit.edu', 'Goodbye');
    await makeRoll(t.db, me.id);
    const other = await makeUser(t.db);
    await makeRoll(t.db, other.id);
    expect((await c.json('DELETE', '/api/user', { confirmDisplayName: 'nope' })).status).toBe(400);
    const r = await c.json('DELETE', '/api/user', { confirmDisplayName: 'goodbye' });
    expect(r.status).toBe(200);
    expect(c.cookie).toBeNull();
    expect(await t.db.select().from(users).where(eq(users.id, me.id))).toHaveLength(0);
    const counts = await t.sql`select (select count(*) from rolls)::int rolls, (select count(*) from sessions)::int sessions`;
    expect(counts[0]).toEqual({ rolls: 1, sessions: 0 });
    // Same email can start over.
    const again = client();
    await again.json('POST', '/api/auth', { email: 'bye@mit.edu' });
    expect((await again.json('POST', '/api/auth/hash-sign-in', { token: tokenFromMail() })).body).toEqual({ status: 'pending' });
  });

  it('requires a session for account routes', async () => {
    const c = client();
    expect((await c.json('GET', '/api/user/me')).status).toBe(401);
    expect((await c.json('POST', '/api/user/profile', { displayName: 'Nobody' })).status).toBe(401);
    expect((await c.json('DELETE', '/api/user', { confirmDisplayName: 'x' })).status).toBe(401);
  });
});
