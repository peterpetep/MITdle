import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useFeed, useSession, type FeedItem } from '../api';
import { EpPill, HeartPill, NumberCard, TierPill, timeAgo } from '../components';
import type { BadgeMeta } from '../shared/types';
import { Avatar, PageShell, SignedOutNotice, topBadges, useBadgeMeta, UserLink } from './socialShared';

/** Friends' and your rolls and achievement unlocks, newest first, infinite scroll (§7.2). */
export default function Feed() {
  const session = useSession();
  if (session.isLoading) return null;
  if (session.data?.status !== 'signed_in') return <SignedOutNotice what="your friends' rolls" />;
  return <FeedList />;
}

function FeedList() {
  const feed = useFeed();
  const meta = useBadgeMeta();
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <PageShell title="Feed">
      {feed.isLoading ? (
        <FeedSkeleton />
      ) : feed.isError ? (
        <p className="py-10 text-center text-prose-2">Couldn't load the feed. Try again in a moment.</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-outline-subtle bg-surface p-8 text-center">
          <p className="text-prose-2">Nothing here yet.</p>
          <p className="mt-1 text-sm text-prose-3">
            Your rolls and your friends' rolls show up here.{' '}
            <Link to="/friends?tab=add" className="font-medium text-prose underline">
              Add friends
            </Link>
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={`${item.kind}:${item.id}`}>
              <FeedCard item={item} meta={meta} />
            </li>
          ))}
        </ul>
      )}
      <div ref={sentinel} />
      {isFetchingNextPage && <p className="py-4 text-center text-sm text-prose-3">Loading more…</p>}
    </PageShell>
  );
}

function FeedCard({ item, meta }: { item: FeedItem; meta: Map<string, BadgeMeta> | null }) {
  if (item.kind === 'achievement') {
    return (
      <article className="flex items-center gap-3 rounded-xl border border-outline-subtle bg-surface px-4 py-3">
        <span className="text-2xl" aria-hidden>
          {item.award.symbol}
        </span>
        <p className="min-w-0 flex-1 text-sm text-prose-body">
          <UserLink user={item.user} /> unlocked <span className="font-bold text-prose">{item.award.name}</span>
          <span className="text-prose-3"> · {item.award.tierLabel}</span>
        </p>
        <time dateTime={item.createdAt} className="shrink-0 font-mono text-xs text-prose-3">
          {timeAgo(item.createdAt)}
        </time>
      </article>
    );
  }
  const r = item.roll;
  const badges = topBadges(r.badges, meta);
  return (
    <article className="rounded-xl border border-outline-subtle bg-surface px-4 py-3">
      <header className="flex items-center gap-2">
        <Avatar name={r.user.displayName} size="sm" />
        <UserLink user={r.user} className="min-w-0 truncate" />
        {r.user.title && (
          <span className="truncate text-xs text-prose-3">
            {r.user.title.symbol} {r.user.title.label}
          </span>
        )}
        <time dateTime={r.createdAt} className="ml-auto shrink-0 font-mono text-xs text-prose-3">
          {timeAgo(r.createdAt)}
        </time>
      </header>
      <Link to={r.permalink} className="mt-3 flex items-center gap-3">
        <NumberCard id={r.classId} tier={r.tier} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-prose">{r.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <TierPill tier={r.tier} size="sm" />
            <EpPill ep={r.ep} variant="ep" size="sm" />
          </div>
        </div>
      </Link>
      <footer className="mt-3 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {badges.map((b) => (
            <span
              key={b.id}
              title={b.description}
              className="inline-flex items-center gap-1 rounded-full border border-outline bg-surface-raised px-2 py-0.5 text-xs text-prose-2"
            >
              <span aria-hidden>{b.emoji}</span>
              {b.label}
            </span>
          ))}
        </div>
        <HeartPill rollId={r.id} count={r.heartCount} hearted={r.hasHearted} />
      </footer>
    </article>
  );
}

function FeedSkeleton() {
  return (
    <ul className="flex flex-col gap-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-32 animate-pulse rounded-xl border border-outline-subtle bg-surface" />
      ))}
    </ul>
  );
}
