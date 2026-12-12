// react-query hooks over ./endpoints. Query keys live in `qk` so mutations can
// invalidate precisely. Agents add optimistic updates (hearts, friends) in their slices.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type * as T from '../../server/src/types';
import { LIMITS } from '../../server/src/types';
import { api } from './endpoints';
import { currentPushSubscription } from './push';
import { apiEnabled } from './config';

export const qk = {
  config: ['config'] as const,
  session: ['session'] as const,
  home: ['home'] as const,
  homeShowcase: ['home', 'showcase'] as const,
  globalStats: (reverse: boolean) => ['stats', 'global', reverse] as const,
  leaderboard: (scope: T.LeaderboardScope, period: T.LeaderboardPeriod) => ['leaderboard', scope, period] as const,
  friends: ['friends'] as const,
  friendRequests: ['friends', 'requests'] as const,
  userSearch: (q: string) => ['users', 'search', q] as const,
  feed: ['feed'] as const,
  activity: (rollId: string) => ['activity', rollId] as const,
  notifications: ['notifications'] as const,
  unread: ['notifications', 'unread'] as const,
  profile: (name: string) => ['users', name.toLowerCase()] as const,
  userRolls: (name: string) => ['users', name.toLowerCase(), 'rolls'] as const,
  roll: (name: string, n: number) => ['users', name.toLowerCase(), 'roll', n] as const,
  badges: (name: string) => ['users', name.toLowerCase(), 'badges'] as const,
  badge: (name: string, id: string) => ['users', name.toLowerCase(), 'badges', id] as const,
  achievements: (name: string) => ['users', name.toLowerCase(), 'achievements'] as const,
  dex: (name: string) => ['users', name.toLowerCase(), 'dex'] as const,
};

const enabled = apiEnabled;

// ── Reads ──
export const useConfig = () => useQuery({ queryKey: qk.config, queryFn: api.config, enabled, staleTime: Infinity });
export const useSession = () => useQuery({ queryKey: qk.session, queryFn: api.auth.session, enabled, staleTime: 60_000 });
export const useHome = (signedIn: boolean) =>
  useQuery<T.HomeResponse | T.HomeShowcaseResponse>({
    queryKey: signedIn ? qk.home : qk.homeShowcase,
    queryFn: signedIn ? api.home : api.homeShowcase,
    enabled,
  });
export const useGlobalStats = (reverse = false) =>
  useQuery({ queryKey: qk.globalStats(reverse), queryFn: () => api.stats.global(reverse), enabled });
export const useLeaderboard = (scope: T.LeaderboardScope, period: T.LeaderboardPeriod) =>
  useQuery({ queryKey: qk.leaderboard(scope, period), queryFn: () => api.leaderboard(scope, period), enabled, staleTime: 60_000 });
export const useFriends = () => useQuery({ queryKey: qk.friends, queryFn: () => api.friends.list(true), enabled });
export const useFriendRequests = () => useQuery({ queryKey: qk.friendRequests, queryFn: api.friends.requests, enabled });
export const useUserSearch = (q: string) =>
  useQuery({
    queryKey: qk.userSearch(q),
    queryFn: () => api.searchUsers(q),
    enabled: enabled && q.trim().length >= LIMITS.USER_SEARCH_MIN_CHARS,
  });
export const useFeed = () =>
  useInfiniteQuery({
    queryKey: qk.feed,
    queryFn: ({ pageParam }) => api.feed(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  });
export const useActivity = (rollId: string) =>
  useQuery({ queryKey: qk.activity(rollId), queryFn: () => api.activity.get(rollId), enabled });
export const useNotifications = () => useQuery({ queryKey: qk.notifications, queryFn: () => api.notifications.list(), enabled });
export const useUnreadCount = () =>
  useQuery({
    queryKey: qk.unread,
    queryFn: api.notifications.count,
    enabled,
    refetchInterval: LIMITS.NOTIFICATION_POLL_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });
export const useProfile = (name: string) =>
  useQuery({ queryKey: qk.profile(name), queryFn: () => api.users.profile(name), enabled });
export const useUserRolls = (name: string) =>
  useInfiniteQuery({
    queryKey: qk.userRolls(name),
    queryFn: ({ pageParam }) => api.users.rolls(name, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  });
export const useRoll = (name: string, n: number) =>
  useQuery({ queryKey: qk.roll(name, n), queryFn: () => api.users.roll(name, n), enabled });
export const useBadges = (name: string) =>
  useQuery({ queryKey: qk.badges(name), queryFn: () => api.users.badges(name), enabled });
export const useBadge = (name: string, badgeId: string) =>
  useQuery({ queryKey: qk.badge(name, badgeId), queryFn: () => api.users.badge(name, badgeId), enabled });
export const useAchievements = (name: string) =>
  useQuery({ queryKey: qk.achievements(name), queryFn: () => api.users.achievements(name), enabled });
/** Pass `null` to skip (e.g. before the signed-in user's name is known). */
export const useDex = (name: string | null) =>
  useQuery({ queryKey: qk.dex(name ?? ''), queryFn: () => api.users.dex(name!), enabled: enabled && !!name });

// ── Writes ──
export function useRollMutation() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.rolls.create, onSuccess: () => qc.invalidateQueries({ queryKey: qk.home }) });
}

export function useHeartMutation(rollId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (hearted: boolean) => (hearted ? api.activity.heart(rollId) : api.activity.unheart(rollId)),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.activity(rollId) }),
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // Stop pushes to this device: the server deletes the subscription with the session.
      const sub = await currentPushSubscription().catch(() => null);
      const r = await api.auth.signOut(sub ? { endpoint: sub.endpoint } : {});
      await sub?.unsubscribe().catch(() => false);
      return r;
    },
    // Not qc.clear(): mounted observers (the header) would keep showing the old session.
    onSuccess: async () => {
      await qc.cancelQueries({ queryKey: qk.session });
      qc.setQueryData<T.SessionResponse>(qk.session, { status: 'signed_out' });
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
    },
  });
}
