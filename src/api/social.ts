// Social react-query mutations with optimistic updates (§10): hearts and friends.
// Read hooks (useFriends, useFeed, useNotifications…) live in ./hooks.
import { useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import type * as T from '../../server/src/types';
import { api } from './endpoints';
import { qk } from './hooks';

/** Rewrites one roll's heart state wherever it is cached (feed pages, activity). */
export function patchRollHearts(qc: QueryClient, rollId: string, state: T.HeartResponse) {
  const patch = <R extends { id: string; heartCount: number; hasHearted: boolean }>(r: R): R =>
    r.id === rollId ? { ...r, heartCount: state.count, hasHearted: state.hearted } : r;
  qc.setQueryData<InfiniteData<T.FeedResponse>>(qk.feed, (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            items: p.items.map((i) => (i.kind === 'roll' ? { ...i, roll: patch(i.roll) } : i)),
          })),
        }
      : old,
  );
  qc.setQueryData<T.RollActivity>(qk.activity(rollId), (old) => (old ? patch(old) : old));
}

export function useToggleHeart(rollId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (heart: boolean) => (heart ? api.activity.heart(rollId) : api.activity.unheart(rollId)),
    onSuccess: (state) => patchRollHearts(qc, rollId, state),
  });
}

function useFriendsInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.friends });
    void qc.invalidateQueries({ queryKey: ['users', 'search'] });
    void qc.invalidateQueries({ queryKey: qk.feed });
    void qc.invalidateQueries({ queryKey: ['leaderboard', 'friends'] });
  };
}

export function useSendFriendRequest() {
  const done = useFriendsInvalidate();
  return useMutation({ mutationFn: api.friends.send, onSuccess: done });
}

/** Accept/decline/cancel drop the request from the cached list right away. */
function useRequestAction(kind: 'accept' | 'decline' | 'cancel') {
  const qc = useQueryClient();
  const done = useFriendsInvalidate();
  return useMutation({
    mutationFn: async (id: string): Promise<unknown> =>
      kind === 'accept' ? api.friends.accept(id) : kind === 'decline' ? api.friends.decline(id) : api.friends.cancel(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.friendRequests });
      const prev = qc.getQueryData<T.FriendRequestsResponse>(qk.friendRequests);
      if (prev) {
        qc.setQueryData<T.FriendRequestsResponse>(qk.friendRequests, {
          incoming: prev.incoming.filter((r) => r.id !== id),
          outgoing: prev.outgoing.filter((r) => r.id !== id),
        });
      }
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.friendRequests, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.friendRequests });
      void qc.invalidateQueries({ queryKey: qk.unread });
      done();
    },
  });
}

export const useAcceptFriend = () => useRequestAction('accept');
export const useDeclineFriend = () => useRequestAction('decline');
export const useCancelFriendRequest = () => useRequestAction('cancel');

export function useRemoveFriend() {
  const qc = useQueryClient();
  const done = useFriendsInvalidate();
  return useMutation({
    mutationFn: api.friends.remove,
    onMutate: async (userId: string) => {
      await qc.cancelQueries({ queryKey: qk.friends });
      const prev = qc.getQueryData<T.FriendsResponse>(qk.friends);
      if (prev) qc.setQueryData<T.FriendsResponse>(qk.friends, { ...prev, friends: prev.friends.filter((f) => f.user.id !== userId) });
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.friends, ctx.prev);
    },
    onSettled: done,
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api.notifications.markRead(ids ? { ids } : {}),
    onSuccess: (r) => qc.setQueryData<T.UnreadCountResponse>(qk.unread, r),
  });
}
