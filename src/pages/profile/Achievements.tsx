// /u/:name/achievements — every definition with tier, progress and unlock date (§8.4).
import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useAchievements, type AchievementDefinitionView, type AchievementProgressView, type AwardView } from '../../api';
import { fmtDate, Loading, PageShell, ProfileHeader, QueryError } from './shared';

const SCOPE_LABEL: Record<string, string> = {
  lifetime: '',
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  anomaly: 'Anomaly',
  mythic: 'Mythic',
};

/** Definitions whose value is a run get "Personal best · N / Current streak · M". */
const RUNS = new Set(['common-ground', 'hot-streak']);
/** Lower is better. */
const MIN = new Set(['small-numbers']);

function progressText(def: AchievementDefinitionView, p: AchievementProgressView | undefined): string | null {
  if (!p) return null;
  if (RUNS.has(def.id)) return `Personal best · ${p.best} in a row / Current streak · ${p.current}`;
  if (MIN.has(def.id)) return `Best · ${p.best}`;
  if (def.tiers.length === 1 && def.tiers[0]!.value === 1) return null;
  return `Progress · ${p.best.toLocaleString('en-US')}`;
}

function nextTarget(def: AchievementDefinitionView, tier: number): string | null {
  const t = def.tiers[tier];
  return t ? `Next: ${t.label}` : null;
}

function AchievementCard({
  def,
  scope,
  award,
  progress,
}: {
  def: AchievementDefinitionView;
  scope: string;
  award: AwardView | undefined;
  progress: AchievementProgressView | undefined;
}) {
  const tier = award?.tier ?? 0;
  const scopeLabel = SCOPE_LABEL[scope] ?? scope;
  const prog = progressText(def, progress);
  return (
    <div className={`rounded-lg border border-outline bg-surface p-3 ${tier ? '' : 'opacity-70'}`} data-achievement={def.id}>
      <div className="flex items-start gap-3">
        <span aria-hidden className={`text-2xl leading-none ${tier ? '' : 'grayscale'}`}>
          {def.symbol}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="truncate text-sm font-bold text-prose">
              {def.name}
              {scopeLabel && <span className="font-medium text-prose-3"> · {scopeLabel}</span>}
            </h3>
            {award && <span className="type-meta shrink-0 text-prose-3">{fmtDate(award.awardedAt)}</span>}
          </div>
          <p className="type-meta mt-0.5 text-prose-2">{def.description}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {def.tiers.map((t, i) => {
          const got = i < tier;
          return (
            <span
              key={i}
              title={t.title ? `Title: ${t.title}` : undefined}
              className={`rounded-full border px-2 py-px text-[0.6875rem] font-semibold ${
                got ? 'border-[var(--ep-outline)] bg-[var(--ep-surface)] text-[var(--ep-text)]' : 'border-outline text-prose-3'
              }`}
            >
              {t.label}
              {t.title ? ` · ${t.title}` : ''}
            </span>
          );
        })}
      </div>
      {(prog || (tier < def.tiers.length && tier > 0)) && (
        <p className="type-meta mt-2 text-prose-3">
          {[prog, tier > 0 ? nextTarget(def, tier) : null].filter(Boolean).join(' · ')}
        </p>
      )}
    </div>
  );
}

export default function Achievements() {
  const { name = '' } = useParams();
  const q = useAchievements(name);
  const rows = useMemo(() => {
    if (!q.data) return [];
    const awards = new Map(q.data.awards.map((a) => [`${a.definitionId}|${a.scope}`, a]));
    const progress = new Map(q.data.progress.map((p) => [`${p.definitionId}|${p.scope}`, p]));
    return q.data.definitions.flatMap((def) =>
      (def.scopes ?? ['lifetime']).map((scope) => ({
        def,
        scope,
        award: awards.get(`${def.id}|${scope}`),
        progress: progress.get(`${def.id}|${scope}`),
      })),
    );
  }, [q.data]);

  if (q.isPending) return <Loading />;
  if (q.isError) return <QueryError error={q.error} />;
  const unlocked = rows.filter((r) => r.award).length;

  return (
    <PageShell>
      <ProfileHeader name={q.data.user.displayName} title={q.data.user.title} />
      <p className="mb-4 text-sm text-prose-2">
        <span className="font-mono font-bold text-prose">{unlocked}</span> / {rows.length} unlocked
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((r) => (
          <AchievementCard key={`${r.def.id}|${r.scope}`} {...r} />
        ))}
      </div>
    </PageShell>
  );
}
