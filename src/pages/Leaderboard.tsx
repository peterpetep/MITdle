// Leaderboard (§7.4): Today / This Week / All-Time / Badges, Global or Friends.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { BadgeChips, HeartCount, MiniNumberCard, fmtInt } from '../components';
import { loadData, type GameData } from '../game';
import { useLeaderboard, useSession } from '../api';
import type { LeaderboardEntry, LeaderboardPeriod, LeaderboardScope } from '../api';

const PERIODS: { id: LeaderboardPeriod; label: string; empty: string }[] = [
  { id: 'today', label: 'Today', empty: 'No rolls yet today. Be the first.' },
  { id: 'week', label: 'This Week', empty: 'No rolls yet this week.' },
  { id: 'all', label: 'All-Time', empty: 'No rolls yet.' },
  { id: 'badges', label: 'Badges', empty: 'No badges collected yet.' },
];
const MEDAL = ['🥇', '🥈', '🥉'];

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string; disabled?: boolean; title?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex rounded-lg border border-outline bg-surface-dim p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          type="button"
          aria-selected={value === o.id}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.id)}
          className={
            'flex-1 rounded-md px-2.5 py-1 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 ' +
            (value === o.id ? 'bg-surface text-prose shadow-sm' : 'text-prose-2 hover:text-prose')
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ e, period, isMe, meta }: { e: LeaderboardEntry; period: LeaderboardPeriod; isMe: boolean; meta: GameData['meta'] | null }) {
  const name = e.user.displayName;
  return (
    <li
      className={
        'flex items-center gap-3 border-b border-outline-subtle px-3 py-2.5 last:border-b-0 ' + (isMe ? 'bg-surface-raised' : '')
      }
    >
      <span className="w-8 shrink-0 text-center font-mono text-sm font-bold text-prose-2 tabular-nums">
        {e.rank <= 3 ? <span aria-label={`#${e.rank}`} className="text-xl">{MEDAL[e.rank - 1]}</span> : `#${e.rank}`}
      </span>
      {period === 'today' && e.roll && <MiniNumberCard id={e.roll.classId} tier={e.roll.tier} size="sm" className="w-20 text-center" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <Link to={`/u/${encodeURIComponent(name)}`} className="truncate text-sm font-semibold text-prose hover:underline">
            {name}
          </Link>
          {e.user.title && (
            <span className="type-meta truncate text-prose-3">
              {e.user.title.symbol} {e.user.title.label}
            </span>
          )}
          {isMe && <span className="type-meta text-prose-3">(you)</span>}
        </div>
        {period === 'today' && e.roll && (
          <>
            <div className="truncate text-xs text-prose-2">{e.roll.title}</div>
            {e.roll.badges.length > 0 && <BadgeChips ids={e.roll.badges} meta={meta} max={1} compact className="mt-1" />}
          </>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-mono text-sm font-bold text-prose tabular-nums">
          {period === 'badges' ? `${fmtInt(e.value)} ${e.value === 1 ? 'badge' : 'badges'}` : `${fmtInt(e.value)} EP`}
        </span>
        {period === 'today' && e.roll && (
          <Link to={e.roll.permalink} aria-label="Open roll">
            <HeartCount count={e.roll.heartCount} hearted={e.roll.hasHearted} />
          </Link>
        )}
      </div>
    </li>
  );
}

export default function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const session = useSession();
  const signedIn = session.data?.status === 'signed_in';
  const period = (PERIODS.find((p) => p.id === params.get('period'))?.id ?? 'today') as LeaderboardPeriod;
  const scope: LeaderboardScope = signedIn && params.get('scope') === 'friends' ? 'friends' : 'public';
  const lb = useLeaderboard(scope, period);
  const [meta, setMeta] = useState<GameData['meta'] | null>(null);
  useEffect(() => {
    loadData().then((d) => setMeta(d.meta), () => {});
  }, []);

  const set = (k: 'period' | 'scope', v: string) => {
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };

  const meId = signedIn && session.data?.status === 'signed_in' ? session.data.user.id : null;
  const entries = lb.data?.entries ?? [];
  const me = lb.data?.me ?? null;
  const meListed = !!me && entries.some((e) => e.user.id === me.user.id);

  return (
    <div className="mx-auto w-full max-w-lg px-[var(--space-page-gutter)] py-8">
      <h1 className="type-page-title flex items-center gap-2 text-prose">
        <Trophy className="size-6" aria-hidden /> Leaderboard
      </h1>
      <div className="mt-4 flex flex-col gap-2">
        <Segmented
          label="Scope"
          value={scope}
          onChange={(v) => set('scope', v)}
          options={[
            { id: 'public', label: 'Global' },
            { id: 'friends', label: 'Friends', disabled: !signedIn, title: signedIn ? undefined : 'Sign in to see your friends' },
          ]}
        />
        <Segmented label="Period" value={period} onChange={(v) => set('period', v)} options={PERIODS} />
      </div>

      <div className="mt-4 overflow-hidden rounded-lg border border-outline bg-surface">
        {lb.isPending ? (
          <ul aria-busy className="animate-pulse">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="h-12 border-b border-outline-subtle last:border-b-0" />
            ))}
          </ul>
        ) : lb.isError ? (
          <p className="p-6 text-center text-sm text-prose-2">Couldn't load the leaderboard. Try again in a moment.</p>
        ) : entries.length === 0 ? (
          <p className="p-6 text-center text-sm text-prose-2">
            {scope === 'friends' && period !== 'all' && period !== 'badges'
              ? 'Nobody in your friends list has rolled yet.'
              : PERIODS.find((p) => p.id === period)!.empty}
          </p>
        ) : (
          <ol>
            {entries.map((e) => (
              <Row key={e.user.id} e={e} period={period} isMe={e.user.id === meId} meta={meta} />
            ))}
            {me && !meListed && (
              <>
                <li aria-hidden className="border-b border-outline-subtle py-1 text-center text-prose-3">
                  ⋯
                </li>
                <Row e={me} period={period} isMe meta={meta} />
              </>
            )}
          </ol>
        )}
      </div>
      {!signedIn && (
        <p className="type-meta mt-3 text-center text-prose-3">
          <Link to="/signin" className="underline underline-offset-2 hover:text-prose">
            Sign in
          </Link>{' '}
          to roll on the leaderboard and compare with friends.
        </p>
      )}
      {lb.data && (
        <p className="type-meta mt-2 text-center text-prose-3">
          {period === 'week' ? 'Monday to Sunday, New York time. ' : ''}Updated{' '}
          {new Date(lb.data.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </p>
      )}
    </div>
  );
}
