// Owner edit mode on /u/:name (§8.1): favorite badges (from earned), up to three featured
// achievements and one title (from earned tiers). The server validates all of it.
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, qk, useAchievements, useBadges, type PublicProfileResponse } from '../../api';
import { LIMITS } from '../../../server/src/types';
import { useGameData } from './shared';

const MAX_FAVORITES = 12;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
        on ? 'border-prose bg-prose text-site-bg' : 'border-outline bg-surface text-prose-2 hover:bg-surface-dim'
      }`}
    >
      {children}
    </button>
  );
}

export function ProfileEditor({ profile, onDone }: { profile: PublicProfileResponse; onDone: () => void }) {
  const name = profile.user.displayName;
  const qc = useQueryClient();
  const data = useGameData();
  const badges = useBadges(name);
  const achievements = useAchievements(name);
  const [favorites, setFavorites] = useState<string[]>(profile.favoriteBadges);
  const [featured, setFeatured] = useState<string[]>(profile.featuredAchievements.map((a) => a.definitionId));
  const [title, setTitle] = useState<string | null>(
    profile.user.title ? `${profile.user.title.definitionId}:${profile.user.title.tier}` : null,
  );

  const badgeById = useMemo(() => new Map((data?.meta.badges ?? []).map((b) => [b.id, b])), [data]);
  const earnedBadges = badges.data?.badges ?? [];

  /** Earned definitions (best tier) and every earned tier that has a title. */
  const { earnedDefs, titles } = useMemo(() => {
    const defs = new Map((achievements.data?.definitions ?? []).map((d) => [d.id, d]));
    const best = new Map<string, number>();
    for (const a of achievements.data?.awards ?? []) best.set(a.definitionId, Math.max(best.get(a.definitionId) ?? 0, a.tier));
    const earnedDefs = [...best.keys()].map((id) => defs.get(id)!).filter(Boolean);
    const titles: { key: string; label: string; symbol: string }[] = [];
    for (const [id, tier] of best) {
      const d = defs.get(id);
      d?.tiers.slice(0, tier).forEach((t, i) => t.title && titles.push({ key: `${id}:${i + 1}`, label: t.title, symbol: d.symbol }));
    }
    return { earnedDefs, titles };
  }, [achievements.data]);

  const toggle = (list: string[], id: string, max: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : list.length >= max ? list : [...list, id];

  const save = useMutation({
    mutationFn: async () => {
      await api.user.setFavoriteBadges({ badgeIds: favorites });
      await api.user.updateProfile({ featured, title });
    },
    onSuccess: () => {
      toast.success('Profile updated');
      void qc.invalidateQueries({ queryKey: qk.profile(name) });
      void qc.invalidateQueries({ queryKey: qk.session });
      onDone();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="mb-6 rounded-xl border border-outline bg-surface-dim p-4">
      <h2 className="text-sm font-bold text-prose">Favorite badges</h2>
      <p className="type-meta text-prose-3">The first two show next to your name around MITdle. Pick up to {MAX_FAVORITES}.</p>
      <div className="mt-2 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
        {earnedBadges.length === 0 && <span className="text-xs text-prose-3">Roll to earn badges.</span>}
        {earnedBadges.map((b) => {
          const m = badgeById.get(b.badgeId);
          const i = favorites.indexOf(b.badgeId);
          return (
            <Chip key={b.badgeId} on={i >= 0} onClick={() => setFavorites((f) => toggle(f, b.badgeId, MAX_FAVORITES))}>
              {i >= 0 && <span className="font-mono">{i + 1}</span>}
              <span aria-hidden>{m?.emoji}</span>
              {m?.label ?? b.badgeId}
            </Chip>
          );
        })}
      </div>

      <h2 className="mt-5 text-sm font-bold text-prose">Featured achievements</h2>
      <p className="type-meta text-prose-3">Up to {LIMITS.MAX_FEATURED_ACHIEVEMENTS}.</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {earnedDefs.length === 0 && <span className="text-xs text-prose-3">No achievements yet.</span>}
        {earnedDefs.map((d) => (
          <Chip key={d.id} on={featured.includes(d.id)} onClick={() => setFeatured((f) => toggle(f, d.id, LIMITS.MAX_FEATURED_ACHIEVEMENTS))}>
            <span aria-hidden>{d.symbol}</span>
            {d.name}
          </Chip>
        ))}
      </div>

      <h2 className="mt-5 text-sm font-bold text-prose">Title</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Chip on={title === null} onClick={() => setTitle(null)}>
          None
        </Chip>
        {titles.map((t) => (
          <Chip key={t.key} on={title === t.key} onClick={() => setTitle(t.key)}>
            <span aria-hidden>{t.symbol}</span>
            {t.label}
          </Chip>
        ))}
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-full px-4 py-1.5 text-sm font-semibold text-prose-2 hover:bg-surface">
          Cancel
        </button>
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="rounded-full bg-prose px-4 py-1.5 text-sm font-semibold text-site-bg disabled:opacity-60"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

export default ProfileEditor;
