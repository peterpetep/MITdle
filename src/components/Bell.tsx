import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell as BellIcon, Heart, Trophy, UserCheck, UserPlus } from 'lucide-react';
import { api, qk, useMarkNotificationsRead, useUnreadCount, type NotificationData, type NotificationView } from '../api';
import { LIMITS } from '../../server/src/types';
import { timeAgo } from './timeAgo';

/** One-line text for the dropdown. */
export function notificationLine(n: NotificationView): string {
  const who = n.actor?.displayName ?? 'Someone';
  switch (n.type) {
    case 'heart_received': {
      const count = (n.data as NotificationData['heart_received']).count ?? 1;
      const others = count > 1 ? ` and ${count - 1} other${count > 2 ? 's' : ''}` : '';
      return `${who}${others} hearted your ${n.roll ? n.roll.classId : 'roll'}`;
    }
    case 'friend_request':
      return `${who} sent you a friend request`;
    case 'friend_accepted':
      return `${who} accepted your friend request`;
    case 'achievement_unlocked':
      return 'You unlocked an achievement';
  }
}

const ICON = {
  heart_received: <Heart className="size-4 fill-rose-500 text-rose-500" />,
  friend_request: <UserPlus className="size-4 text-sky-500" />,
  friend_accepted: <UserCheck className="size-4 text-emerald-500" />,
  achievement_unlocked: <Trophy className="size-4 text-amber-500" />,
} as const;

/**
 * Header bell (§7.5): unread count polled every 30 min and on focus; the dropdown lists
 * the 10 newest and marks them read when it opens.
 */
export function Bell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const unread = useUnreadCount();
  const markRead = useMarkNotificationsRead();
  const list = useQuery({
    queryKey: qk.notifications,
    queryFn: () => api.notifications.list(LIMITS.NOTIFICATIONS_DROPDOWN),
    enabled: open,
    staleTime: 0,
  });

  // Opening refetches; once loaded, mark what's shown as read (dots stay until closed).
  const items = list.data?.items ?? [];
  const unreadIds = items.filter((n) => !n.readAt).map((n) => n.id);
  const unreadKey = unreadIds.join(',');
  useEffect(() => {
    if (open && list.isFetched && !list.isFetching && unreadIds.length) markRead.mutate(unreadIds);
  }, [open, list.isFetched, list.isFetching, unreadKey]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (open) void qc.invalidateQueries({ queryKey: qk.notifications });
    setOpen((o) => !o);
  };

  const count = unread.data?.unread ?? 0;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        aria-expanded={open}
        className="relative flex items-center rounded-md hover:text-prose"
      >
        <BellIcon className="size-5" />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[0.625rem] leading-none font-bold text-white">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute top-full right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-outline bg-surface shadow-lg">
          <div className="border-b border-outline-subtle px-4 py-2 text-sm font-bold text-prose">Notifications</div>
          {list.isLoading ? (
            <p className="px-4 py-6 text-center text-sm text-prose-3">Loading…</p>
          ) : list.isError ? (
            <p className="px-4 py-6 text-center text-sm text-prose-3">Couldn't load notifications.</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-prose-3">Nothing yet. Hearts and friend requests show up here.</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(n.url);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-surface-raised"
                  >
                    <span className="mt-0.5 shrink-0">{ICON[n.type]}</span>
                    <span className="min-w-0 flex-1 text-sm text-prose-body">{notificationLine(n)}</span>
                    <span className="shrink-0 font-mono text-xs text-prose-3">{timeAgo(n.createdAt)}</span>
                    {!n.readAt && <span aria-label="unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-rose-500" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default Bell;
