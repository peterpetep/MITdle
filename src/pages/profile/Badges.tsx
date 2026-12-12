// /u/:name/badges — badge collection grid (§8.2).
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TierPill } from '../../components';
import { LevelStars } from '../../components/LevelStars';
import { useBadges, type UserBadgeView } from '../../api';
import { TIERS, type BadgeMeta, type Tier } from '../../shared/types';
import { TIER_LABEL } from '../../shared/tiers';
import { Loading, PageShell, ProfileHeader, QueryError, useGameData, userPath } from './shared';

type Filter = { kind: 'all' } | { kind: 'earned' } | { kind: 'set'; id: string } | { kind: 'rarity'; tier: Tier };

function BadgeTile({ name, meta, earned }: { name: string; meta: BadgeMeta; earned: UserBadgeView | undefined }) {
  const body = earned ? (
    <>
      <div className="flex items-start justify-between gap-2">
        <span aria-hidden className="text-2xl leading-none">
          {meta.emoji}
        </span>
        <TierPill tier={meta.tier} size="sm" />
      </div>
      <div className="mt-2 truncate text-xs font-bold uppercase tracking-[var(--type-label-tracking)] text-prose">{meta.label}</div>
      <div className="mt-1 flex items-center justify-between">
        <LevelStars level={earned.level} />
        <span className="type-meta font-mono text-prose-3">×{earned.earnCount}</span>
      </div>
    </>
  ) : (
    <>
      <div className="flex items-start justify-between gap-2">
        <span aria-hidden className="text-2xl leading-none text-prose-3">
          ?
        </span>
        <TierPill tier={meta.tier} size="sm" className="opacity-50" />
      </div>
      <div className="mt-2 truncate text-xs font-bold uppercase tracking-[var(--type-label-tracking)] text-prose-3">
        {meta.label}
      </div>
      <div className="type-meta mt-1 text-prose-3">Not earned</div>
    </>
  );
  return (
    <Link
      to={userPath(name, `/badges/${encodeURIComponent(meta.id)}`)}
      className={`block rounded-lg border border-outline bg-surface p-3 hover:bg-surface-dim ${earned ? '' : 'opacity-60 grayscale'}`}
      data-badge={meta.id}
    >
      {body}
    </Link>
  );
}

export default function Badges() {
  const { name = '' } = useParams();
  const q = useBadges(name);
  const data = useGameData();
  const [filter, setFilter] = useState<Filter>({ kind: 'all' });

  const earned = useMemo(() => new Map((q.data?.badges ?? []).map((b) => [b.badgeId, b])), [q.data]);
  const all = data?.meta.badges ?? [];
  const shown = useMemo(() => {
    const set = filter.kind === 'set' ? q.data?.sets.find((s) => s.id === filter.id) : undefined;
    const list = all.filter((b) => {
      if (filter.kind === 'earned') return earned.has(b.id);
      if (filter.kind === 'rarity') return b.tier === filter.tier;
      if (set) return set.badgeIds.includes(b.id);
      return true;
    });
    // Earned first (rarest first), then unearned.
    const rank = (t: Tier) => -TIERS.indexOf(t);
    return list.sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id)) || rank(a.tier) - rank(b.tier));
  }, [all, earned, filter, q.data]);

  if (q.isPending || !data) return <Loading />;
  if (q.isError) return <QueryError error={q.error} />;
  const c = q.data;
  const key = filter.kind === 'set' ? `set:${filter.id}` : filter.kind === 'rarity' ? `rarity:${filter.tier}` : filter.kind;
  const select = (v: string) => {
    if (v === 'all' || v === 'earned') setFilter({ kind: v });
    else if (v.startsWith('set:')) setFilter({ kind: 'set', id: v.slice(4) });
    else setFilter({ kind: 'rarity', tier: v.slice(7) as Tier });
  };

  return (
    <PageShell>
      <ProfileHeader name={c.user.displayName} title={c.user.title} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-prose-2">
          <span className="font-mono font-bold text-prose">{earned.size}</span> / {all.length} badges ·{' '}
          <span className="font-mono font-bold text-prose">{c.sets.filter((s) => s.complete).length}</span> / {c.sets.length} sets
        </p>
        <select
          value={key}
          onChange={(e) => select(e.target.value)}
          className="ml-auto rounded-md border border-outline bg-surface px-2 py-1 text-sm text-prose"
          aria-label="Filter badges"
        >
          <option value="all">All</option>
          <option value="earned">Earned</option>
          <optgroup label="Sets">
            {c.sets.map((s) => (
              <option key={s.id} value={`set:${s.id}`}>
                {s.emoji} {s.name} ({s.earned}/{s.badgeIds.length})
              </option>
            ))}
          </optgroup>
          <optgroup label="Rarity">
            {TIERS.filter((t) => t !== 'trash').map((t) => (
              <option key={t} value={`rarity:${t}`}>
                {TIER_LABEL[t]}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      {filter.kind === 'set' && (
        <SetBanner set={c.sets.find((s) => s.id === filter.id)} />
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {shown.map((b) => (
          <BadgeTile key={b.id} name={c.user.displayName} meta={b} earned={earned.get(b.id)} />
        ))}
      </div>
    </PageShell>
  );
}

function SetBanner({ set }: { set: { emoji: string; name: string; earned: number; badgeIds: string[]; complete: boolean } | undefined }) {
  if (!set) return null;
  const pct = Math.round((set.earned / set.badgeIds.length) * 100);
  return (
    <div className="mb-4 rounded-lg border border-outline bg-surface p-3">
      <div className="flex items-center justify-between text-sm font-semibold text-prose">
        <span>
          {set.emoji} {set.name}
        </span>
        <span className="font-mono">{set.complete ? 'Complete' : `${set.earned}/${set.badgeIds.length}`}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-raised">
        <div className="h-full rounded-full bg-[var(--tier-uncommon)]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
