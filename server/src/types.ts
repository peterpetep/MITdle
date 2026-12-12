// ─────────────────────────────────────────────────────────────────────────────
// MITdle API contract (§13). Shared by the server (server/src/routes/*) and the
// client (src/api/*). Change it only with the lead's sign-off.
//
// Rules for this file:
//   • Types and plain constants only. No runtime imports (the client bundles it).
//   • All timestamps are ISO-8601 strings; days are `YYYY-MM-DD` in DAILY_RESET_TZ.
//   • Every non-2xx response body is `ApiErrorBody` (plus extra fields where noted).
//   • Request bodies are JSON; state-changing requests must send
//     `Content-Type: application/json` (CSRF guard).
// ─────────────────────────────────────────────────────────────────────────────

import type { Tier } from '../../src/shared/types';

export type { Tier };
export type Uuid = string;
export type IsoDateTime = string;
/** `YYYY-MM-DD` in DAILY_RESET_TZ. */
export type DayKey = string;

// ── Constants (§1) ──────────────────────────────────────────────────────────

export const LIMITS = {
  MAX_FRIENDS: 300,
  FEED_PAGE_SIZE: 20,
  NOTIFICATION_POLL_INTERVAL_MS: 30 * 60_000,
  NOTIFICATIONS_DROPDOWN: 10,
  FRIEND_CODE_LENGTH: 8,
  MAX_VISIBLE_FAVORITE_BADGES: 2,
  MAX_FEATURED_ACHIEVEMENTS: 3,
  USER_SEARCH_MIN_CHARS: 2,
  USER_SEARCH_MAX_RESULTS: 20,
  LEADERBOARD_DEFAULT_LIMIT: 50,
  MAGIC_LINK_TTL_MS: 5 * 60_000,
  SESSION_TTL_MS: 30 * 24 * 3_600_000,
  DISPLAY_NAME_MIN: 3,
  DISPLAY_NAME_MAX: 20,
} as const;

/** 3–20 chars of `[A-Za-z0-9_]`; uniqueness is case-insensitive (citext). */
export const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

/** Lower-case; compare case-insensitively. Agent A may extend it. */
export const RESERVED_DISPLAY_NAMES: readonly string[] = [
  'admin', 'mitdle', 'mit', 'root', 'support', 'api', 'u', 'og', 'auth', 'about', 'privacy', 'settings',
  'friends', 'feed', 'leaderboard', 'unlimited', 'null', 'undefined', 'me', 'system', 'moderator',
  'welcome', 'signin', 'sign_in', 'signup', 'login', 'logout', 'new', 'edit', 'badges', 'achievements',
  'notifications', 'help', 'staff', 'official', 'guest', 'anonymous', 'deleted', 'everyone',
];

/** Unambiguous friend-code alphabet: A–Z and 2–9 without 0 O 1 I L. */
export const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const SESSION_COOKIE = 'mitdle_session';

// ── Errors ─────────────────────────────────────────────────────────────────

export type ApiErrorCode =
  | 'bad_request'
  | 'validation'
  | 'unauthorized'
  | 'onboarding_required' // pending session: choose a display name first
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'already_rolled' // 409 from POST /api/rolls, body also has AlreadyRolledExtra
  | 'name_taken'
  | 'friend_limit'
  | 'rate_limited' // 429, body also has { retryAfter: seconds }
  | 'internal';

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; details?: unknown };
}

export interface OkResponse {
  ok: true;
}

/** Keyset-paged list. Pass `nextCursor` back as `?cursor=`. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// ── Shared views ───────────────────────────────────────────────────────────

/** A selected profile title, resolved for display. */
export interface TitleView {
  definitionId: string;
  tier: number; // 1-based
  /** The tier's title text, e.g. "Lifer". */
  label: string;
  symbol: string;
}

/** Compact public user, used in every social surface. */
export interface UserRef {
  id: Uuid;
  displayName: string;
  title: TitleView | null;
  /** First MAX_VISIBLE_FAVORITE_BADGES favorite badge ids. */
  favoriteBadges: string[];
}

/** A daily roll's frozen snapshot (§4 "Roll snapshot"). */
export interface RollView {
  id: Uuid;
  rollNumber: number;
  day: DayKey;
  classId: string;
  title: string;
  ep: number;
  tier: Tier;
  pc: number;
  bp: number;
  rk: number;
  badges: string[];
  scoring: string[];
  dataVersion: string;
  createdAt: IsoDateTime;
  /** Path, e.g. `/u/beaver/roll/12`. */
  permalink: string;
}

/** A roll with its owner and heart state ("activity"). */
export interface RollActivity extends RollView {
  user: UserRef;
  heartCount: number;
  /** False when signed out. */
  hasHearted: boolean;
}

/** How the viewer relates to another user. */
export type Relationship = 'self' | 'friend' | 'outgoing' | 'incoming' | 'none';

// ── Config ─────────────────────────────────────────────────────────────────

/** GET /api/config — public runtime config for the client. */
export interface ConfigResponse {
  vapidPublicKey: string | null;
  guestRollClaimingEnabled: boolean;
  dailyResetTz: string;
  dataVersion: string;
}

/** GET /api/health */
export interface HealthResponse {
  ok: boolean;
  db: 'up' | 'down';
  dataVersion: string | null;
  classes: number;
  time: IsoDateTime;
}

// ── Auth & account (agent A) ───────────────────────────────────────────────

/** The signed-in user's own account. */
export interface Me {
  id: Uuid;
  displayName: string;
  friendCode: string;
  favoriteBadges: string[];
  featuredAchievements: string[];
  /** `${definitionId}:${tier}` or null. */
  titleAward: string | null;
  title: TitleView | null;
  canAccessExperiments: boolean;
  pushEnabled: boolean;
  createdAt: IsoDateTime;
}

/** GET /api/auth/session */
export type SessionResponse =
  | { status: 'signed_out' }
  /** Magic link accepted but no account yet: show "Choose a display name". */
  | { status: 'pending'; inviteCode: string | null }
  | { status: 'signed_in'; user: Me };

/** POST /api/auth — always 200 `OkResponse` (doesn't reveal whether an account exists). */
export interface AuthStartRequest {
  email: string;
  /** A friend code; becomes users.invited_by on signup. */
  inviteCode?: string;
  /** Guest-roll claim (only when GUEST_ROLL_CLAIMING_ENABLED). */
  guestClaim?: string;
}

/** POST /api/auth/hash-sign-in — token from `/auth/callback#token=…`. */
export interface HashSignInRequest {
  token: string;
}
export type AuthCompleteResponse =
  | { status: 'pending' }
  | { status: 'signed_in'; user: Me; emailChanged: boolean };

// DELETE /api/auth → OkResponse (signs out, deletes the session and its push subscriptions)
// GET /auth/callback?token=… → 302 to `/` or `/welcome` (server-side fallback)

/** POST /api/user/profile — finish onboarding from a pending session. 409 name_taken. */
export interface CreateProfileRequest {
  displayName: string;
}
export interface MeResponse {
  user: Me;
}

/** GET /api/user/display-name?name= */
export interface DisplayNameCheckResponse {
  available: boolean;
  reason?: 'invalid' | 'reserved' | 'taken';
}

/**
 * PUT /api/user/profile → MeResponse. Every field optional.
 * featured: ≤3 distinct earned achievement definition ids; title: an earned tier's
 * `${definitionId}:${tier}` that has a title, or null to clear (§8.1).
 */
export interface UpdateProfileRequest {
  displayName?: string;
  featured?: string[];
  title?: string | null;
  pushEnabled?: boolean;
}

/** POST /api/user/email-change → OkResponse (magic link to the new address). */
export interface EmailChangeRequest {
  newEmail: string;
}

/** DELETE /api/user → OkResponse. Immediate, irreversible; body must confirm. */
export interface DeleteAccountRequest {
  confirmDisplayName: string;
}

/** GET/PUT /api/user/favorite-badges. PUT ids must be earned; order is kept. */
export interface FavoriteBadgesBody {
  badgeIds: string[];
}

// GET /api/user/badges       → BadgeCollectionResponse (self)
// GET /api/user/achievements → AchievementsResponse (self)
// GET /api/user/rolls?cursor → Page<RollView>

// ── Rolls, home, stats (agent B) ──────────────────────────────────────────

/** GET /api/home (signed in, or signed out → todayRoll null, lifetimeEp 0). */
export interface HomeResponse {
  day: DayKey;
  msUntilNext: number;
  todayRoll: RollView | null;
  lifetimeEp: number;
  rollCount: number;
  todayBestRoll: RollActivity | null;
  rollsToday: number;
  unreadNotifications: number;
}

/** GET /api/home?view=showcase — public parts only, for signed-out visitors. */
export interface HomeShowcaseResponse {
  day: DayKey;
  msUntilNext: number;
  todayBestRoll: RollActivity | null;
  rollsToday: number;
}

/** POST /api/rolls (no body: send `{}`) → 201. */
export interface RollCreateResponse {
  roll: RollView;
  lifetimeEp: number;
  rollNumber: number;
  permalink: string;
}

/** Extra fields on the 409 `already_rolled` error from POST /api/rolls. */
export interface AlreadyRolledExtra {
  roll: RollView;
  lifetimeEp: number;
}

/** POST /api/rolls/guest (only when GUEST_ROLL_CLAIMING_ENABLED, else 404). */
export interface GuestRollResponse {
  day: DayKey;
  classId: string;
  title: string;
  ep: number;
  tier: Tier;
  pc: number;
  bp: number;
  rk: number;
  badges: string[];
  scoring: string[];
  dataVersion: string;
  /** HMAC(ROLL_CLAIM_SECRET, classId|day|nonce) plus the nonce; pass to POST /api/auth. */
  claim: string;
}

/** GET /api/stats/global[?reverse=true] — reverse gives the day's lowest-EP roll. */
export interface GlobalStatsResponse {
  day: DayKey;
  rollsToday: number;
  roll: RollActivity | null;
}

// ── Leaderboards (agent B) ────────────────────────────────────────────────

export type LeaderboardPeriod = 'today' | 'week' | 'all' | 'badges';
export type LeaderboardScope = 'public' | 'friends';

export interface LeaderboardEntry {
  rank: number;
  user: UserRef;
  /** EP for today/week/all, distinct badge count for badges. */
  value: number;
  /** Only for period=today. */
  roll?: RollActivity;
}

/**
 * GET /api/leaderboard/public?period=&limit=
 * GET /api/leaderboard/friends?period=  (signed in; friends + you)
 */
export interface LeaderboardResponse {
  period: LeaderboardPeriod;
  scope: LeaderboardScope;
  entries: LeaderboardEntry[];
  /** Your entry even when outside the list; null if signed out or unranked. */
  me: LeaderboardEntry | null;
  generatedAt: IsoDateTime;
}

// ── Friends, feed, hearts (agent C) ───────────────────────────────────────

export interface FriendTodayRoll {
  rollId: Uuid;
  rollNumber: number;
  classId: string;
  tier: Tier;
  ep: number;
}

export interface FriendView {
  user: UserRef;
  lifetimeEp: number;
  rollCount: number;
  /** Consecutive days with a roll, ending today or yesterday. */
  streak: number;
  todayRoll: FriendTodayRoll | null;
  friendsSince: IsoDateTime;
}

/** GET /api/friends?include_stats=true (without it, stats fields are 0/null). */
export interface FriendsResponse {
  friends: FriendView[];
  max: number;
}

export interface FriendRequestView {
  id: Uuid;
  user: UserRef; // the other party
  createdAt: IsoDateTime;
}

/** GET /api/friends/requests */
export interface FriendRequestsResponse {
  incoming: FriendRequestView[];
  outgoing: FriendRequestView[];
}

/** POST /api/friends/requests — one of the two. */
export type SendFriendRequestBody = { friendCode: string } | { userId: Uuid };
/** Auto-accepts if the other user already requested you. */
export type SendFriendRequestResponse =
  | { status: 'requested'; request: FriendRequestView }
  | { status: 'accepted'; friend: UserRef };

// POST /api/friends/requests/:id/accept  → { friend: UserRef }
// POST /api/friends/requests/:id/decline → OkResponse
// DELETE /api/friends/requests/:id       → OkResponse (cancel your outgoing request)
// DELETE /api/friends/:userId            → OkResponse
export interface AcceptFriendResponse {
  friend: UserRef;
}

/** GET /api/users?q= (min 2 chars, prefix match, ≤20, excludes self, 30/min). */
export interface UserSearchResponse {
  users: (UserRef & { relationship: Relationship })[];
}

export type FeedItem =
  | { kind: 'roll'; id: Uuid; createdAt: IsoDateTime; roll: RollActivity }
  | { kind: 'achievement'; id: string; createdAt: IsoDateTime; user: UserRef; award: AwardView };

/** GET /api/feed?cursor= → Page<FeedItem>, 20 per page, you + friends. */
export type FeedResponse = Page<FeedItem>;

/** POST|DELETE /api/activity/:rollId/hearts (idempotent). */
export interface HeartResponse {
  count: number;
  hearted: boolean;
}

// GET /api/activity/:rollId → RollActivity

// ── Notifications & push (agent C) ────────────────────────────────────────

export type NotificationType = 'heart_received' | 'friend_request' | 'friend_accepted' | 'achievement_unlocked';

/** Stored in notifications.data, by type. */
export interface NotificationData {
  heart_received: { count?: number };
  friend_request: { requestId: Uuid };
  friend_accepted: Record<string, never>;
  achievement_unlocked: { definitionId: string; scope: string; tier: number };
}

export interface NotificationView<T extends NotificationType = NotificationType> {
  id: Uuid;
  type: T;
  createdAt: IsoDateTime;
  readAt: IsoDateTime | null;
  actor: UserRef | null;
  roll: RollView | null;
  data: NotificationData[T];
  /** Where clicking it goes, e.g. `/friends?tab=requests`. */
  url: string;
}

/** GET /api/notifications?limit=10 */
export interface NotificationsResponse {
  items: NotificationView[];
  unread: number;
}
/** GET /api/notifications?count_only=true, and POST /api/notifications/read. */
export interface UnreadCountResponse {
  unread: number;
}
/** POST /api/notifications/read — no ids marks all read. */
export interface MarkReadRequest {
  ids?: Uuid[];
}

/** POST /api/push-subscriptions → OkResponse */
export interface PushSubscribeRequest {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
/** DELETE /api/push-subscriptions → OkResponse */
export interface PushUnsubscribeRequest {
  endpoint: string;
}

/** Payload the worker sends with web-push; public/sw.js shows it. */
export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

// ── Profiles, badges, achievements (agent D) ──────────────────────────────

export interface CalendarDay {
  day: DayKey;
  tier: Tier;
  ep: number;
  rollNumber: number;
}

/** GET /api/users/:name */
export interface PublicProfileResponse {
  user: UserRef & { createdAt: IsoDateTime };
  relationship: Relationship;
  lifetimeEp: number;
  rollCount: number;
  badgeCount: number;
  /** Full ordered list (UserRef has only the first two). */
  favoriteBadges: string[];
  featuredAchievements: AwardView[];
  /** Current calendar year. */
  calendar: CalendarDay[];
  recentRolls: Page<RollView>;
}

// GET /api/users/:name/rolls?cursor= → Page<RollView>
// GET /api/users/:name/roll/:n        → RollActivity

export interface UserBadgeView {
  badgeId: string;
  earnCount: number;
  /** 1–20 from BADGE_LEVEL_THRESHOLDS. */
  level: number;
  firstEarnedAt: IsoDateTime;
  lastEarnedAt: IsoDateTime;
  firstRollId: Uuid | null;
}

export interface BadgeSetView {
  id: string;
  name: string;
  emoji: string;
  badgeIds: string[];
  earned: number;
  complete: boolean;
}

/** GET /api/users/:name/badges and GET /api/user/badges. Unearned badges come from meta.json. */
export interface BadgeCollectionResponse {
  user: UserRef;
  badges: UserBadgeView[];
  sets: BadgeSetView[];
}

/** One collected class in the dex: every roll of it, oldest first. */
export interface DexEntryView {
  /** The class id as rolled (may be an alias or retired number in a later dataset). */
  classId: string;
  /** Roll numbers (`/u/:name/roll/:n`) of every roll of this class, ascending. */
  rollNumbers: number[];
  firstCollectedAt: IsoDateTime;
}

/** GET /api/users/:name/dex and GET /api/user/dex. Uncollected slots come from classes.json. */
export interface DexResponse {
  user: UserRef;
  entries: DexEntryView[];
}

/** GET /api/users/:name/badges/:badgeId */
export interface BadgeDetailResponse {
  user: UserRef;
  badgeId: string;
  earned: UserBadgeView | null;
  /** Earn count needed for the next level, or null at max. */
  nextLevelAt: number | null;
  rolls: Page<RollView>;
}

/** §8.2: level = number of thresholds ≤ earn count. */
export const BADGE_LEVEL_THRESHOLDS = [
  1, 2, 4, 7, 12, 20, 33, 54, 88, 143, 232, 376, 609, 986, 1596, 2583, 4180, 6764, 10945, 17710,
] as const;

export interface AchievementTier {
  value: number;
  label: string;
  title?: string;
}

export interface AchievementDefinitionView {
  id: string;
  name: string;
  symbol: string;
  description: string;
  tiers: AchievementTier[];
  /** Sub-scopes such as rarities for badge-specialist; absent means just 'lifetime'. */
  scopes?: string[];
}

export interface AwardView {
  definitionId: string;
  scope: string;
  tier: number; // 1-based
  name: string;
  symbol: string;
  tierLabel: string;
  title: string | null;
  awardedAt: IsoDateTime;
}

export interface AchievementProgressView {
  definitionId: string;
  scope: string;
  /** e.g. current streak. */
  current: number;
  /** e.g. personal best. */
  best: number;
}

/** GET /api/users/:name/achievements and GET /api/user/achievements. */
export interface AchievementsResponse {
  user: UserRef;
  definitions: AchievementDefinitionView[];
  awards: AwardView[];
  progress: AchievementProgressView[];
}
