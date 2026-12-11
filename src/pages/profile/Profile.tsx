// /u/:name — public profile (§8.1).
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Pencil, UserPlus } from 'lucide-react';
import { fmtInt } from '../../components/format';
import { api, qk, useProfile, useUserRolls, type PublicProfileResponse, type Relationship } from '../../api';
import type { BadgeMeta } from '../../shared/types';
import { RollCalendar } from './Calendar';
import { RollRow } from './RollRow';
import { AwardTile } from './AwardTile';
import { ProfileEditor } from './ProfileEditor';
import { Loading, PageShell, ProfileHeader, QueryError, SectionTitle, useGameData, userPath } from './shared';

function FriendButton({ profile }: { profile: PublicProfileResponse }) {
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: () => api.friends.send({ userId: profile.user.id }),
    onSuccess: (r) => {
      toast.success(r.status === 'accepted' ? 'You are now friends' : 'Friend request sent');
      void qc.invalidateQueries({ queryKey: qk.profile(profile.user.displayName) });
      void qc.invalidateQueries({ queryKey: qk.friends });
    },
    onError: (e) => toast.error(e.message),
  });
  const rel: Relationship = profile.relationship;
  const cls = 'inline-flex items-center gap-1.5 rounded-full border border-outline px-3 py-1 text-sm font-semibold';
  if (rel === 'friend')
    return (
      <span className={`${cls} text-prose-2`}>
        <Check className="size-4" /> Friends
      </span>
    );
  if (rel === 'outgoing') return <span className={`${cls} text-prose-3`}>Pending</span>;
  if (rel === 'incoming')
    return (
      <Link to="/friends?tab=requests" className={`${cls} text-prose`}>
        Respond to request
      </Link>
    );
  if (rel === 'none')
    return (
      <button type="button" disabled={send.isPending} onClick={() => send.mutate()} className={`${cls} text-prose hover:bg-surface-dim`}>
        <UserPlus className="size-4" /> Add friend
      </button>
    );
  return null;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-outline bg-surface px-3 py-2">
      <div className="type-meta uppercase tracking-[var(--type-label-tracking)] text-prose-3">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-prose">{value}</div>
    </div>
  );
}

export function FavoriteBadgeChip({ badge }: { badge: BadgeMeta | undefined; id: string }) {
  if (!badge) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-surface px-2.5 py-1 text-xs font-semibold uppercase tracking-[var(--type-label-tracking)] text-prose">
      <span aria-hidden className="text-base leading-none">
        {badge.emoji}
      </span>
      {badge.label}
    </span>
  );
}

export default function Profile() {
  const { name = '' } = useParams();
  const profile = useProfile(name);
  const rolls = useUserRolls(name);
  const data = useGameData();
  const [editing, setEditing] = useState(false);
  const badgeById = useMemo(() => new Map((data?.meta.badges ?? []).map((b) => [b.id, b])), [data]);

  if (profile.isPending) return <Loading />;
  if (profile.isError) return <QueryError error={profile.error} />;
  const p = profile.data;
  const displayName = p.user.displayName;
  const isSelf = p.relationship === 'self';
  const year = Number(p.calendar[0]?.day.slice(0, 4) ?? new Date().getFullYear());
  const items = rolls.data?.pages.flatMap((pg) => pg.items) ?? p.recentRolls.items;

  return (
    <PageShell>
      <ProfileHeader
        name={displayName}
        title={p.user.title}
        right={
          isSelf ? (
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="inline-flex items-center gap-1.5 rounded-full border border-outline px-3 py-1 text-sm font-semibold text-prose hover:bg-surface-dim"
            >
              <Pencil className="size-4" /> {editing ? 'Done' : 'Edit'}
            </button>
          ) : (
            <FriendButton profile={p} />
          )
        }
      />

      {editing && isSelf && <ProfileEditor profile={p} onDone={() => setEditing(false)} />}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Lifetime EP" value={fmtInt(p.lifetimeEp)} />
        <Stat label="Rolls" value={fmtInt(p.rollCount)} />
        <Stat label="Badges" value={fmtInt(p.badgeCount)} />
        <Stat label="Member since" value={new Date(p.user.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })} />
      </div>

      {p.favoriteBadges.length > 0 && (
        <>
          <SectionTitle>Favorite badges</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {p.favoriteBadges.map((id) => (
              <Link key={id} to={userPath(displayName, `/badges/${encodeURIComponent(id)}`)}>
                <FavoriteBadgeChip id={id} badge={badgeById.get(id)} />
              </Link>
            ))}
          </div>
        </>
      )}

      {p.featuredAchievements.length > 0 && (
        <>
          <SectionTitle right={<Link to={userPath(displayName, '/achievements')} className="text-xs font-semibold text-prose-2 hover:underline">All achievements</Link>}>
            Featured achievements
          </SectionTitle>
          <div className="grid gap-2 sm:grid-cols-3">
            {p.featuredAchievements.map((a) => (
              <AwardTile key={`${a.definitionId}:${a.scope}`} award={a} />
            ))}
          </div>
        </>
      )}

      <SectionTitle>{year} calendar</SectionTitle>
      <RollCalendar name={displayName} days={p.calendar} year={year} />

      <SectionTitle right={<Link to={userPath(displayName, '/badges')} className="text-xs font-semibold text-prose-2 hover:underline">Badge collection</Link>}>
        Recent rolls
      </SectionTitle>
      {items.length === 0 ? (
        <p className="text-sm text-prose-3">No rolls yet.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((r) => (
            <RollRow key={r.id} roll={r} />
          ))}
        </div>
      )}
      {rolls.hasNextPage && (
        <button
          type="button"
          onClick={() => void rolls.fetchNextPage()}
          disabled={rolls.isFetchingNextPage}
          className="mx-auto mt-4 block rounded-full border border-outline px-4 py-1.5 text-sm font-semibold text-prose-2 hover:bg-surface-dim"
        >
          {rolls.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </PageShell>
  );
}
