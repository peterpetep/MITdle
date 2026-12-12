import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, useSession, useToggleHeart } from '../api';
import { fmtInt } from './format';

export interface HeartPillProps {
  rollId: string;
  count: number;
  hearted: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Heart toggle with count (§7.3). Optimistic: the heart fills and pops to 125% right
 * away, then settles to the server's count. Signed-out viewers see the count only.
 */
export function HeartPill({ rollId, count, hearted, size = 'sm', className = '' }: HeartPillProps) {
  const session = useSession();
  const signedIn = session.data?.status === 'signed_in';
  const [state, setState] = useState({ count, hearted });
  const [pop, setPop] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toggle = useToggleHeart(rollId);

  // Follow fresh server data (e.g. a refetch) when we're not mid-toggle.
  useEffect(() => {
    if (!toggle.isPending) setState({ count, hearted });
  }, [count, hearted, toggle.isPending]);
  useEffect(() => () => clearTimeout(popTimer.current), []);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!signedIn) {
      toast('Sign in to heart rolls');
      return;
    }
    const prev = state;
    const next = !prev.hearted;
    setState({ count: Math.max(0, prev.count + (next ? 1 : -1)), hearted: next });
    if (next) {
      setPop(true);
      clearTimeout(popTimer.current);
      popTimer.current = setTimeout(() => setPop(false), 180);
    }
    toggle.mutate(next, {
      onSuccess: (r) => setState({ count: r.count, hearted: r.hearted }),
      onError: (err) => {
        setState(prev);
        toast.error(err instanceof ApiError ? err.message : "Couldn't update the heart");
      },
    });
  };

  const sz = size === 'md' ? 'gap-1.5 px-3 py-1 text-sm' : 'gap-1 px-2 py-0.5 text-xs';
  const icon = size === 'md' ? 'size-4' : 'size-3.5';
  const on = state.hearted;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={on ? 'Unheart this roll' : 'Heart this roll'}
      title={signedIn ? undefined : 'Sign in to heart rolls'}
      className={`inline-flex items-center rounded-full border font-mono font-bold tabular-nums transition-colors ${sz} ${
        on
          ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-400'
          : 'border-outline bg-surface-raised text-prose-2 hover:text-prose'
      } ${signedIn ? 'cursor-pointer' : 'cursor-default'} ${className}`}
    >
      <Heart
        aria-hidden
        className={`${icon} transition-transform duration-150 ease-out ${pop ? 'scale-125' : 'scale-100'} ${
          on ? 'fill-rose-500 text-rose-500' : ''
        }`}
      />
      {fmtInt(state.count)}
    </button>
  );
}

export default HeartPill;
