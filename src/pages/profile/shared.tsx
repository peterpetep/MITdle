// Shared bits for the profile pages (§8): class data, page chrome, nav tabs.
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { loadData, type GameData } from '../../game';
import { ApiError } from '../../api';
import type { TitleView } from '../../api';

/** classes.json + meta.json (badge labels, emoji, tiers), shared with the game. */
export function useGameData(): GameData | null {
  const [data, setData] = useState<GameData | null>(null);
  useEffect(() => {
    let live = true;
    loadData()
      .then((d) => live && setData(d))
      .catch((e) => console.error(e));
    return () => {
      live = false;
    };
  }, []);
  return data;
}

export const userPath = (name: string, sub = '') => `/u/${encodeURIComponent(name)}${sub}`;

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-2xl px-[var(--space-page-gutter)] py-8 text-left">{children}</div>;
}

export function Loading() {
  return <p className="py-16 text-center text-prose-3">Loading…</p>;
}

export function QueryError({ error }: { error: unknown }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div className="py-16 text-center">
      <p className="text-prose-2">{notFound ? "That page doesn't exist." : "Couldn't load this page. Try again."}</p>
      <Link to="/" className="mt-3 inline-block text-sm font-semibold text-prose underline">
        Back to MITdle
      </Link>
    </div>
  );
}

export function TitleTag({ title, className = '' }: { title: TitleView | null; className?: string }) {
  if (!title) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-outline bg-surface-raised px-2 py-0.5 text-xs font-semibold text-prose-2 ${className}`}
    >
      <span aria-hidden>{title.symbol}</span>
      {title.label}
    </span>
  );
}

/** Header used on every /u/:name page: name, title and section tabs. */
export function ProfileHeader({ name, title, right }: { name: string; title?: TitleView | null; right?: ReactNode }) {
  const tab = ({ isActive }: { isActive: boolean }) =>
    `border-b-2 px-1 pb-2 text-sm font-semibold ${isActive ? 'border-prose text-prose' : 'border-transparent text-prose-3 hover:text-prose-2'}`;
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="type-page-title text-prose">
          <Link to={userPath(name)}>{name}</Link>
        </h1>
        <TitleTag title={title ?? null} />
        <div className="ml-auto">{right}</div>
      </div>
      <nav className="mt-4 flex gap-5 border-b border-outline-subtle">
        <NavLink end to={userPath(name)} className={tab}>
          Profile
        </NavLink>
        <NavLink to={userPath(name, '/badges')} className={tab}>
          Badges
        </NavLink>
        <NavLink to={userPath(name, '/dex')} className={tab}>
          Dex
        </NavLink>
        <NavLink to={userPath(name, '/achievements')} className={tab}>
          Achievements
        </NavLink>
      </nav>
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-baseline justify-between">
      <h2 className="type-meta font-bold uppercase tracking-[var(--type-label-tracking)] text-prose-3">{children}</h2>
      {right}
    </div>
  );
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
