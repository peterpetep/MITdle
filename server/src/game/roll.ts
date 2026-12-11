// Server-authoritative daily rolls (§6.1) and guest claims (§6.3).
// OWNER: agent B.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { and, asc, count, desc, eq, isNull, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { notifications, rolls, userBadges, userTotals, type Roll } from '../db/schema';
import { env } from '../env';
import { HttpError } from '../lib/errors';
import { enqueue, JOBS } from '../lib/jobs';
import type { ClassRecord } from '../../../src/shared/types';
import type { AlreadyRolledExtra, GuestRollResponse } from '../types';
import { gameData } from './classes';
import { dayKey } from './day';
import { toRollView } from '../lib/views';

type Picker = (n: number) => number;
let picker: Picker = (n) => randomInt(n);

/** Test hook: replace the uniform picker (e.g. to force a class). Returns a restore function. */
export function setClassPicker(p: Picker): () => void {
  const prev = picker;
  picker = p;
  return () => {
    picker = prev;
  };
}

/** A uniformly random class from the loaded dataset (crypto.randomInt). */
export function pickClass(): ClassRecord {
  const { classes } = gameData();
  return classes[picker(classes.length)];
}

/** Sum of EP and number of rolls for a user, straight from `rolls` (exact). */
export async function userRollTotals(db: DB | Tx, userId: string): Promise<{ lifetimeEp: number; rollCount: number }> {
  const [r] = await db
    .select({ ep: sql<number>`coalesce(sum(${rolls.ep}), 0)::int`, n: count() })
    .from(rolls)
    .where(eq(rolls.userId, userId));
  return { lifetimeEp: Number(r?.ep ?? 0), rollCount: Number(r?.n ?? 0) };
}

export async function todayRollOf(db: DB | Tx, userId: string, day: string): Promise<Roll | null> {
  const [r] = await db.select().from(rolls).where(and(eq(rolls.userId, userId), eq(rolls.day, day))).limit(1);
  return r ?? null;
}

export async function unreadCount(db: DB | Tx, userId: string): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return Number(r?.n ?? 0);
}

/** Today's best (or, with `reverse`, worst) roll id and the day's roll count. */
export async function dayStats(db: DB | Tx, day: string, reverse = false): Promise<{ rollId: string | null; rollsToday: number }> {
  const [top] = await db
    .select({ id: rolls.id })
    .from(rolls)
    .where(eq(rolls.day, day))
    .orderBy(reverse ? asc(rolls.ep) : desc(rolls.ep), asc(rolls.createdAt), asc(rolls.id))
    .limit(1);
  const [n] = await db.select({ n: count() }).from(rolls).where(eq(rolls.day, day));
  return { rollId: top?.id ?? null, rollsToday: Number(n?.n ?? 0) };
}

/**
 * Inserts `cls` as the user's roll for `day`, with its user_badges and user_totals.
 * Returns null (and writes nothing) if the user already rolled that day.
 */
export async function insertRoll(tx: Tx, userId: string, cls: ClassRecord, day: string): Promise<Roll | null> {
  // Serialize this user's roll inserts so roll_number = max+1 can't race.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'roll:' + userId}, 0))`);
  const [{ next }] = await tx
    .select({ next: sql<number>`coalesce(max(${rolls.rollNumber}), 0)::int + 1` })
    .from(rolls)
    .where(eq(rolls.userId, userId));
  const [roll] = await tx
    .insert(rolls)
    .values({
      userId,
      day,
      rollNumber: Number(next),
      classId: cls.id,
      title: cls.t,
      ep: cls.ep,
      tier: cls.tr,
      pc: cls.pc,
      bp: cls.bp,
      rk: cls.rk,
      badges: [...cls.b],
      scoring: [...cls.s],
      dataVersion: gameData().dataVersion,
    })
    .onConflictDoNothing()
    .returning();
  if (!roll) return null;

  if (roll.badges.length) {
    await tx
      .insert(userBadges)
      .values(
        roll.badges.map((badgeId) => ({
          userId,
          badgeId,
          earnCount: 1,
          firstRollId: roll.id,
          lastRollId: roll.id,
          firstEarnedAt: roll.createdAt,
          lastEarnedAt: roll.createdAt,
        })),
      )
      .onConflictDoUpdate({
        target: [userBadges.userId, userBadges.badgeId],
        set: {
          earnCount: sql`${userBadges.earnCount} + 1`,
          lastRollId: roll.id,
          lastEarnedAt: roll.createdAt,
        },
      });
  }

  // Incremental user_totals (§7.4); the worker's totals.refresh re-derives it every minute.
  await tx
    .insert(userTotals)
    .values({
      userId,
      lifetimeEp: roll.ep,
      rolls: 1,
      badges: sql`(select count(*)::int from user_badges b where b.user_id = ${userId})`,
    })
    .onConflictDoUpdate({
      target: userTotals.userId,
      set: {
        lifetimeEp: sql`${userTotals.lifetimeEp} + excluded.lifetime_ep`,
        rolls: sql`${userTotals.rolls} + 1`,
        badges: sql`excluded.badges`,
        updatedAt: sql`now()`,
      },
    });
  return roll;
}

function afterRoll(userId: string, rollId: string) {
  if (env.NODE_ENV === 'test') return;
  enqueue(JOBS.achievementsProcess, { userId, rollId, reason: 'roll' }).catch((e) =>
    console.error('[rolls] enqueue achievements.process failed', e),
  );
}

export async function alreadyRolled(db: DB | Tx, existing: Roll, displayName: string): Promise<HttpError> {
  const { lifetimeEp } = await userRollTotals(db, existing.userId);
  const extra: AlreadyRolledExtra = { roll: toRollView(existing, displayName), lifetimeEp };
  return new HttpError(409, 'already_rolled', 'Already rolled today', extra as unknown as Record<string, unknown>);
}

/** POST /api/rolls core: today's roll for the user, or a 409 already_rolled HttpError. */
export async function createDailyRoll(db: DB, user: { id: string; displayName: string }, now = new Date()) {
  const day = dayKey(now);
  const existing = await todayRollOf(db, user.id, day);
  if (existing) throw await alreadyRolled(db, existing, user.displayName);

  const cls = pickClass();
  const roll = await db.transaction((tx) => insertRoll(tx, user.id, cls, day));
  if (!roll) {
    const raced = await todayRollOf(db, user.id, day);
    if (raced) throw await alreadyRolled(db, raced, user.displayName);
    throw new HttpError(500, 'internal', 'Roll failed');
  }
  afterRoll(user.id, roll.id);
  return roll;
}

// ── Guest claims (§6.3) ─────────────────────────────────────────────────────

interface ClaimPayload {
  c: string; // class id
  d: string; // day
  n: string; // nonce
}

function sign(p: ClaimPayload): string {
  return createHmac('sha256', env.ROLL_CLAIM_SECRET).update(`${p.c}|${p.d}|${p.n}`).digest('base64url');
}

/** `base64url(JSON{c,d,n}).HMAC(ROLL_CLAIM_SECRET, classId|day|nonce)`. */
export function makeGuestClaim(classId: string, day: string): string {
  const p: ClaimPayload = { c: classId, d: day, n: randomBytes(12).toString('base64url') };
  return `${Buffer.from(JSON.stringify(p)).toString('base64url')}.${sign(p)}`;
}

/** The claimed class and day if `claim` is authentic and from today, else null. */
export function verifyGuestClaim(claim: string, now = new Date()): { classId: string; day: string } | null {
  const [body, mac] = claim.split('.');
  if (!body || !mac) return null;
  let p: ClaimPayload;
  try {
    p = JSON.parse(Buffer.from(body, 'base64url').toString());
  } catch {
    return null;
  }
  if (typeof p?.c !== 'string' || typeof p.d !== 'string' || typeof p.n !== 'string') return null;
  const want = Buffer.from(sign(p));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (p.d !== dayKey(now)) return null;
  if (!gameData().byId.has(p.c)) return null;
  return { classId: p.c, day: p.d };
}

export function guestRoll(now = new Date()): GuestRollResponse {
  const cls = pickClass();
  const day = dayKey(now);
  return {
    day,
    classId: cls.id,
    title: cls.t,
    ep: cls.ep,
    tier: cls.tr,
    pc: cls.pc,
    bp: cls.bp,
    rk: cls.rk,
    badges: [...cls.b],
    scoring: [...cls.s],
    dataVersion: gameData().dataVersion,
    claim: makeGuestClaim(cls.id, day),
  };
}

/**
 * For agent A at signup (POST /api/user/profile) when the session carries a guest claim:
 * turns a valid claim from today into the new user's roll for today. No-op (null) when
 * claiming is disabled, the claim is invalid or stale, or the user already rolled today.
 * Call it inside the account-creation transaction, or with `db` right after it.
 */
export async function claimGuestRoll(db: DB | Tx, userId: string, claim: string | null | undefined, now = new Date()) {
  if (!env.GUEST_ROLL_CLAIMING_ENABLED || !claim) return null;
  const v = verifyGuestClaim(claim, now);
  if (!v) return null;
  const cls = gameData().byId.get(v.classId)!;
  const run = (tx: Tx) => insertRoll(tx, userId, cls, v.day);
  const roll = 'rollback' in db ? await run(db as Tx) : await (db as DB).transaction(run);
  if (roll) afterRoll(userId, roll.id);
  return roll;
}
