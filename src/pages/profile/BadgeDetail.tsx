// /u/:name/badges/:badgeId — badge detail (§8.2).
import { Link, useParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { EpPill, TierPill } from '../../components';
import { LevelStars } from '../../components/LevelStars';
import { api, qk, useBadge, type Page, type RollView } from '../../api';
import { BADGE_LEVEL_THRESHOLDS } from '../../../server/src/types';
import { fmtDate, Loading, PageShell, ProfileHeader, QueryError, SectionTitle, useGameData, userPath } from './shared';
import { RollRow } from './RollRow';

export default function BadgeDetail() {
  const { name = '', badgeId = '' } = useParams();
  const q = useBadge(name, badgeId);
  const data = useGameData();

  if (q.isPending || !data) return <Loading />;
  if (q.isError) return <QueryError error={q.error} />;
  const d = q.data;
  const meta = data.meta.badges.find((b) => b.id === d.badgeId);
  if (!meta) return <QueryError error={null} />;
  const earned = d.earned;
  const level = earned?.level ?? 0;
  const prevAt = level > 0 ? BADGE_LEVEL_THRESHOLDS[level - 1] : 0;
  const pct = d.nextLevelAt ? Math.min(100, Math.round((((earned?.earnCount ?? 0) - prevAt) / (d.nextLevelAt - prevAt)) * 100)) : 100;

  return (
    <PageShell>
      <ProfileHeader name={d.user.displayName} title={d.user.title} />
      <Link to={userPath(d.user.displayName, '/badges')} className="text-xs font-semibold text-prose-2 hover:underline">
        ← All badges
      </Link>
      <div className={`mt-3 rounded-xl border border-outline bg-surface p-5 ${earned ? '' : 'opacity-70'}`}>
        <div className="flex items-center gap-3">
          <span aria-hidden className="text-4xl leading-none">
            {earned ? meta.emoji : '?'}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold uppercase tracking-[var(--type-label-tracking)] text-prose">{meta.label}</h2>
            <p className="type-meta uppercase tracking-[var(--type-label-tracking)] text-prose-3">{meta.description}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <TierPill tier={meta.tier} />
          <EpPill ep={meta.score} variant="ep" plus size="sm" />
          <span className="type-meta text-prose-3">{(meta.p * 100).toPrecision(2)}% of classes</span>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-sm">
            {level > 0 ? <LevelStars level={level} showLabel /> : <span className="text-prose-3">Not earned yet</span>}
            <span className="font-mono text-prose-2">
              ×{earned?.earnCount ?? 0}
              {d.nextLevelAt ? ` / ${d.nextLevelAt}` : ' · max level'}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-raised">
            <div className="h-full rounded-full bg-[var(--tier-rare)]" style={{ width: `${pct}%` }} />
          </div>
          {earned && <p className="type-meta mt-2 text-prose-3">First earned {fmtDate(earned.firstEarnedAt)} · last {fmtDate(earned.lastEarnedAt)}</p>}
        </div>
      </div>

      <SectionTitle>Rolls that earned it</SectionTitle>
      <RollsList name={name} badgeId={badgeId} first={d.rolls} />
    </PageShell>
  );
}

function RollsList({ name, badgeId, first }: { name: string; badgeId: string; first: Page<RollView> }) {
  const q = useInfiniteQuery({
    queryKey: [...qk.badge(name, badgeId), 'rolls'],
    queryFn: async ({ pageParam }) => (pageParam ? (await api.users.badge(name, badgeId, pageParam)).rolls : first),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? first.items;
  if (!items.length) return <p className="text-sm text-prose-3">No rolls yet.</p>;
  return (
    <>
      <div className="flex flex-col gap-2">
        {items.map((r) => (
          <RollRow key={r.id} roll={r} />
        ))}
      </div>
      {q.hasNextPage && (
        <button
          type="button"
          onClick={() => void q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
          className="mx-auto mt-4 block rounded-full border border-outline px-4 py-1.5 text-sm font-semibold text-prose-2 hover:bg-surface-dim"
        >
          {q.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </>
  );
}
