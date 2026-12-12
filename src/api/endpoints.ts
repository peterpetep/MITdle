// One typed function per endpoint in server/src/types.ts. Pages call these through the
// react-query hooks in ./hooks.ts. Until an agent implements the server side, calls 404.
import type * as T from '../../server/src/types';
import { apiFetch } from './client';

const enc = encodeURIComponent;

export const api = {
  config: () => apiFetch<T.ConfigResponse>('/api/config'),
  health: () => apiFetch<T.HealthResponse>('/api/health'),

  // ── Auth & account (A) ──
  auth: {
    session: () => apiFetch<T.SessionResponse>('/api/auth/session'),
    start: (body: T.AuthStartRequest) => apiFetch<T.OkResponse>('/api/auth', { body }),
    hashSignIn: (body: T.HashSignInRequest) => apiFetch<T.AuthCompleteResponse>('/api/auth/hash-sign-in', { body }),
    /** Pass this device's push endpoint so the server drops it with the session. */
    signOut: (body: { endpoint?: string } = {}) => apiFetch<T.OkResponse>('/api/auth', { method: 'DELETE', body }),
  },
  user: {
    me: () => apiFetch<T.MeResponse>('/api/user/me'),
    createProfile: (body: T.CreateProfileRequest) => apiFetch<T.MeResponse>('/api/user/profile', { body }),
    updateProfile: (body: T.UpdateProfileRequest) => apiFetch<T.MeResponse>('/api/user/profile', { method: 'PUT', body }),
    checkDisplayName: (name: string) => apiFetch<T.DisplayNameCheckResponse>('/api/user/display-name', { query: { name } }),
    changeEmail: (body: T.EmailChangeRequest) => apiFetch<T.OkResponse>('/api/user/email-change', { body }),
    deleteAccount: (body: T.DeleteAccountRequest) => apiFetch<T.OkResponse>('/api/user', { method: 'DELETE', body }),
    favoriteBadges: () => apiFetch<T.FavoriteBadgesBody>('/api/user/favorite-badges'),
    setFavoriteBadges: (body: T.FavoriteBadgesBody) =>
      apiFetch<T.FavoriteBadgesBody>('/api/user/favorite-badges', { method: 'PUT', body }),
    badges: () => apiFetch<T.BadgeCollectionResponse>('/api/user/badges'),
    achievements: () => apiFetch<T.AchievementsResponse>('/api/user/achievements'),
    dex: () => apiFetch<T.DexResponse>('/api/user/dex'),
    rolls: (cursor?: string) => apiFetch<T.Page<T.RollView>>('/api/user/rolls', { query: { cursor } }),
  },

  // ── Rolls, home, stats, leaderboards (B) ──
  home: () => apiFetch<T.HomeResponse>('/api/home'),
  homeShowcase: () => apiFetch<T.HomeShowcaseResponse>('/api/home', { query: { view: 'showcase' } }),
  rolls: {
    /** Throws ApiError code 'already_rolled' (409) with body.roll on a second roll. */
    create: () => apiFetch<T.RollCreateResponse>('/api/rolls', { method: 'POST' }),
    guest: () => apiFetch<T.GuestRollResponse>('/api/rolls/guest', { method: 'POST' }),
  },
  stats: {
    global: (reverse = false) =>
      apiFetch<T.GlobalStatsResponse>('/api/stats/global', { query: { reverse: reverse || undefined } }),
  },
  leaderboard: (scope: T.LeaderboardScope, period: T.LeaderboardPeriod, limit?: number) =>
    apiFetch<T.LeaderboardResponse>(`/api/leaderboard/${scope}`, { query: { period, limit } }),

  // ── Social (C) ──
  friends: {
    list: (includeStats = true) =>
      apiFetch<T.FriendsResponse>('/api/friends', { query: { include_stats: includeStats || undefined } }),
    requests: () => apiFetch<T.FriendRequestsResponse>('/api/friends/requests'),
    send: (body: T.SendFriendRequestBody) => apiFetch<T.SendFriendRequestResponse>('/api/friends/requests', { body }),
    accept: (id: string) => apiFetch<T.AcceptFriendResponse>(`/api/friends/requests/${enc(id)}/accept`, { method: 'POST' }),
    decline: (id: string) => apiFetch<T.OkResponse>(`/api/friends/requests/${enc(id)}/decline`, { method: 'POST' }),
    cancel: (id: string) => apiFetch<T.OkResponse>(`/api/friends/requests/${enc(id)}`, { method: 'DELETE' }),
    remove: (userId: string) => apiFetch<T.OkResponse>(`/api/friends/${enc(userId)}`, { method: 'DELETE' }),
  },
  searchUsers: (q: string) => apiFetch<T.UserSearchResponse>('/api/users', { query: { q } }),
  feed: (cursor?: string) => apiFetch<T.FeedResponse>('/api/feed', { query: { cursor } }),
  activity: {
    get: (rollId: string) => apiFetch<T.RollActivity>(`/api/activity/${enc(rollId)}`),
    heart: (rollId: string) => apiFetch<T.HeartResponse>(`/api/activity/${enc(rollId)}/hearts`, { method: 'POST' }),
    unheart: (rollId: string) => apiFetch<T.HeartResponse>(`/api/activity/${enc(rollId)}/hearts`, { method: 'DELETE' }),
  },
  notifications: {
    list: (limit = 10) => apiFetch<T.NotificationsResponse>('/api/notifications', { query: { limit } }),
    count: () => apiFetch<T.UnreadCountResponse>('/api/notifications', { query: { count_only: true } }),
    markRead: (body: T.MarkReadRequest = {}) => apiFetch<T.UnreadCountResponse>('/api/notifications/read', { body }),
  },
  push: {
    subscribe: (body: T.PushSubscribeRequest) => apiFetch<T.OkResponse>('/api/push-subscriptions', { body }),
    unsubscribe: (body: T.PushUnsubscribeRequest) =>
      apiFetch<T.OkResponse>('/api/push-subscriptions', { method: 'DELETE', body }),
  },

  // ── Profiles, badges, achievements (D) ──
  users: {
    profile: (name: string) => apiFetch<T.PublicProfileResponse>(`/api/users/${enc(name)}`),
    rolls: (name: string, cursor?: string) =>
      apiFetch<T.Page<T.RollView>>(`/api/users/${enc(name)}/rolls`, { query: { cursor } }),
    roll: (name: string, n: number) => apiFetch<T.RollActivity>(`/api/users/${enc(name)}/roll/${n}`),
    badges: (name: string) => apiFetch<T.BadgeCollectionResponse>(`/api/users/${enc(name)}/badges`),
    /** `cursor` pages the rolls that earned the badge. */
    badge: (name: string, badgeId: string, cursor?: string) =>
      apiFetch<T.BadgeDetailResponse>(`/api/users/${enc(name)}/badges/${enc(badgeId)}`, { query: { cursor } }),
    achievements: (name: string) => apiFetch<T.AchievementsResponse>(`/api/users/${enc(name)}/achievements`),
    dex: (name: string) => apiFetch<T.DexResponse>(`/api/users/${enc(name)}/dex`),
  },
};
