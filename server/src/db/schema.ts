// Full Drizzle schema (§4). This is the contract every agent builds on: change it only
// through a new migration (`npm run db:generate`), never by editing an applied one.
//
// Every table that references users uses ON DELETE CASCADE, so deleting a user row
// removes everything they own (§4 "Deleting an account").
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  char,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

/** Case-insensitive text (needs the citext extension, created in the first migration). */
export const citext = customType<{ data: string }>({ dataType: () => 'citext' });

/** Raw bytes; we store HMAC/SHA-256 digests here. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (v) => v,
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v as Uint8Array)),
});

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => tz('created_at').notNull().defaultNow();

// ── Enums ──────────────────────────────────────────────────────────────────

export const magicLinkPurpose = pgEnum('magic_link_purpose', ['sign_in', 'email_change']);
export const friendRequestStatus = pgEnum('friend_request_status', ['pending', 'accepted', 'declined', 'cancelled']);
export const notificationType = pgEnum('notification_type', [
  'heart_received',
  'friend_request',
  'friend_accepted',
  'achievement_unlocked',
]);

// ── Accounts ───────────────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    displayName: citext('display_name').notNull().unique(),
    emailHash: bytea('email_hash').notNull().unique(),
    friendCode: char('friend_code', { length: 8 }).notNull().unique(),
    invitedBy: uuid('invited_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    /** Ordered showcase badges (badge ids from meta.json). */
    favoriteBadges: text('favorite_badges').array().notNull().default(sql`'{}'::text[]`),
    /** ≤3 achievement definition ids. */
    featuredAchievements: text('featured_achievements').array().notNull().default(sql`'{}'::text[]`),
    /** `${definitionId}:${tier}` of the selected title, or null. */
    titleAward: text('title_award'),
    canAccessExperiments: boolean('can_access_experiments').notNull().default(false),
    pushEnabled: boolean('push_enabled').notNull().default(true),
    createdAt: createdAt(),
    deletedAt: tz('deleted_at'),
  },
  (t) => [
    index('users_invited_by_idx').on(t.invitedBy),
    check('users_featured_max3', sql`cardinality(${t.featuredAchievements}) <= 3`),
  ],
);

/**
 * A session is either full (user_id set) or *pending*: the magic link was valid but the
 * email has no account yet, so the user still has to choose a display name (§5).
 * Pending sessions carry the email hash and link extras until POST /api/user/profile.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: bytea('token_hash').notNull().unique(),
    pendingEmailHash: bytea('pending_email_hash'),
    pendingInviteCode: char('pending_invite_code', { length: 8 }),
    pendingGuestClaim: text('pending_guest_claim'),
    ipHash: bytea('ip_hash'),
    uaHash: bytea('ua_hash'),
    createdAt: createdAt(),
    lastSeenAt: tz('last_seen_at').notNull().defaultNow(),
    expiresAt: tz('expires_at').notNull(),
  },
  (t) => [
    index('sessions_user_idx').on(t.userId),
    index('sessions_expires_idx').on(t.expiresAt),
    check('sessions_user_or_pending', sql`${t.userId} IS NOT NULL OR ${t.pendingEmailHash} IS NOT NULL`),
  ],
);

export const magicLinks = pgTable(
  'magic_links',
  {
    tokenHash: bytea('token_hash').primaryKey(),
    /** For sign_in: the address signing in. For email_change: the NEW address. */
    emailHash: bytea('email_hash').notNull(),
    purpose: magicLinkPurpose('purpose').notNull(),
    /** Set for email_change. */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    inviteCode: char('invite_code', { length: 8 }),
    guestClaim: text('guest_claim'),
    createdAt: createdAt(),
    expiresAt: tz('expires_at').notNull(),
    usedAt: tz('used_at'),
  },
  (t) => [index('magic_links_expires_idx').on(t.expiresAt)],
);

// ── Rolls ──────────────────────────────────────────────────────────────────

/** One daily roll ("activity" in RNGdle terms). Snapshot fields are frozen at roll time. */
export const rolls = pgTable(
  'rolls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** dayKey in DAILY_RESET_TZ. */
    day: date('day', { mode: 'string' }).notNull(),
    /** 1-based per user; used in /u/:name/roll/:n. */
    rollNumber: integer('roll_number').notNull(),
    classId: text('class_id').notNull(),
    title: text('title').notNull(),
    ep: integer('ep').notNull(),
    tier: text('tier').notNull(),
    pc: real('pc').notNull(),
    bp: real('bp').notNull(),
    rk: integer('rk').notNull(),
    badges: text('badges').array().notNull(),
    scoring: text('scoring').array().notNull(),
    /** meta.generatedAt of the dataset the roll was made against. */
    dataVersion: text('data_version').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('rolls_user_day_uq').on(t.userId, t.day),
    uniqueIndex('rolls_user_number_uq').on(t.userId, t.rollNumber),
    index('rolls_day_ep_idx').on(t.day, t.ep.desc()),
    index('rolls_user_created_idx').on(t.userId, t.createdAt.desc()),
    index('rolls_created_id_idx').on(t.createdAt.desc(), t.id.desc()),
  ],
);

/**
 * Per-user leaderboard totals (§7.4). Updated incrementally on each roll and
 * re-derived by the worker's `totals.refresh` job.
 */
export const userTotals = pgTable(
  'user_totals',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    lifetimeEp: integer('lifetime_ep').notNull().default(0),
    rolls: integer('rolls').notNull().default(0),
    badges: integer('badges').notNull().default(0),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('user_totals_ep_idx').on(t.lifetimeEp.desc()), index('user_totals_badges_idx').on(t.badges.desc())],
);

// ── Social ─────────────────────────────────────────────────────────────────

export const hearts = pgTable(
  'hearts',
  {
    rollId: uuid('roll_id')
      .notNull()
      .references(() => rolls.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.rollId, t.userId] }), index('hearts_user_idx').on(t.userId)],
);

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fromId: uuid('from_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toId: uuid('to_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: friendRequestStatus('status').notNull().default('pending'),
    createdAt: createdAt(),
    respondedAt: tz('responded_at'),
  },
  (t) => [
    // At most one pending request per unordered pair.
    uniqueIndex('friend_requests_pending_pair_uq')
      .on(sql`least(${t.fromId}, ${t.toId})`, sql`greatest(${t.fromId}, ${t.toId})`)
      .where(sql`${t.status} = 'pending'`),
    index('friend_requests_to_idx').on(t.toId, t.status),
    index('friend_requests_from_idx').on(t.fromId, t.status),
    check('friend_requests_not_self', sql`${t.fromId} <> ${t.toId}`),
  ],
);

/** Stored in both directions: (a,b) and (b,a). */
export const friendships = pgTable(
  'friendships',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    friendId: uuid('friend_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.friendId] }),
    index('friendships_friend_idx').on(t.friendId),
    check('friendships_not_self', sql`${t.userId} <> ${t.friendId}`),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationType('type').notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'cascade' }),
    rollId: uuid('roll_id').references(() => rolls.id, { onDelete: 'cascade' }),
    /** Type-specific extras, see NotificationData in server/src/types.ts. */
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    readAt: tz('read_at'),
  },
  (t) => [
    index('notifications_user_created_idx').on(t.userId, t.createdAt.desc()),
    index('notifications_user_unread_idx').on(t.userId).where(sql`${t.readAt} IS NULL`),
  ],
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    endpoint: text('endpoint').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: createdAt(),
    lastOkAt: tz('last_ok_at'),
  },
  (t) => [index('push_subscriptions_user_idx').on(t.userId)],
);

// ── Badges & achievements ──────────────────────────────────────────────────

export const userBadges = pgTable(
  'user_badges',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeId: text('badge_id').notNull(),
    earnCount: integer('earn_count').notNull().default(1),
    firstRollId: uuid('first_roll_id').references(() => rolls.id, { onDelete: 'set null' }),
    lastRollId: uuid('last_roll_id').references(() => rolls.id, { onDelete: 'set null' }),
    firstEarnedAt: tz('first_earned_at').notNull().defaultNow(),
    lastEarnedAt: tz('last_earned_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeId] })],
);

export const achievementAwards = pgTable(
  'achievement_awards',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    definitionId: text('definition_id').notNull(),
    /** 'lifetime', or a sub-scope such as a rarity for badge-specialist. */
    scope: text('scope').notNull().default('lifetime'),
    /** 1-based index into the definition's tiers. */
    tier: integer('tier').notNull(),
    facts: jsonb('facts').$type<Record<string, unknown>>().notNull().default({}),
    rollIds: uuid('roll_ids').array().notNull().default(sql`'{}'::uuid[]`),
    awardedAt: tz('awarded_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.definitionId, t.scope] }), index('achievement_awards_awarded_idx').on(t.awardedAt.desc())],
);

export const achievementProgress = pgTable('achievement_progress', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  state: jsonb('state').$type<Record<string, unknown>>().notNull().default({}),
  /** created_at of the last roll folded into `state`. */
  cursor: tz('cursor'),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type MagicLink = typeof magicLinks.$inferSelect;
export type Roll = typeof rolls.$inferSelect;
export type NewRoll = typeof rolls.$inferInsert;
export type Notification = typeof notifications.$inferSelect;
export type FriendRequest = typeof friendRequests.$inferSelect;
export type UserBadge = typeof userBadges.$inferSelect;
export type AchievementAward = typeof achievementAwards.$inferSelect;
