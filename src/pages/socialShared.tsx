// Small pieces shared by the Feed and Friends pages.
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { loadData } from '../game';
import type { BadgeMeta } from '../shared/types';
import type { UserRef } from '../api';

/** Badge metadata by id, from the same meta.json the game uses. */
export function useBadgeMeta(): Map<string, BadgeMeta> | null {
  const q = useQuery({ queryKey: ['gameData'], queryFn: loadData, staleTime: Infinity });
  if (!q.data) return null;
  return new Map(q.data.meta.badges.map((b) => [b.id, b]));
}

/** Top `n` badges by EP. */
export function topBadges(ids: string[], meta: Map<string, BadgeMeta> | null, n = 3): BadgeMeta[] {
  if (!meta) return [];
  return ids
    .flatMap((id) => {
      const b = meta.get(id);
      return b ? [b] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

export function UserLink({ user, className = '' }: { user: UserRef; className?: string }) {
  return (
    <Link to={`/u/${encodeURIComponent(user.displayName)}`} className={`font-bold text-prose hover:underline ${className}`}>
      {user.displayName}
    </Link>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const sz = size === 'md' ? 'size-9 text-sm' : 'size-7 text-xs';
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full border border-outline bg-surface-raised font-bold text-prose-2 uppercase ${sz}`}
    >
      {name.slice(0, 1)}
    </span>
  );
}

export function SignedOutNotice({ what }: { what: string }) {
  return (
    <div className="mx-auto max-w-md px-[var(--space-page-gutter)] py-16 text-center">
      <p className="text-prose-2">Sign in to see {what}.</p>
    </div>
  );
}

export function PageShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl px-[var(--space-page-gutter)] py-6">
      <h1 className="type-page-title mb-4 text-prose">{title}</h1>
      {children}
    </div>
  );
}
