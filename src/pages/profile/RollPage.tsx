// /u/:name/roll/:n — a roll's permalink (§1 #17).
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EpPill, HeartPill, NumberCard, TierPill } from '../../components';
import { percentileText } from '../../components/format';
import { useRoll } from '../../api';
import { Loading, PageShell, QueryError, TitleTag, useGameData, userPath } from './shared';

export default function RollPage() {
  const { name = '', n = '' } = useParams();
  const q = useRoll(name, Number(n));
  const data = useGameData();
  const badgeById = useMemo(() => new Map((data?.meta.badges ?? []).map((b) => [b.id, b])), [data]);

  if (q.isPending) return <Loading />;
  if (q.isError) return <QueryError error={q.error} />;
  const r = q.data;
  const scoring = new Set(r.scoring);

  return (
    <PageShell>
      <div className="flex flex-col items-center text-center">
        <Link to={userPath(r.user.displayName)} className="text-sm font-semibold text-prose-2 hover:underline">
          {r.user.displayName}
        </Link>
        <TitleTag title={r.user.title} className="mt-1" />
        <p className="type-meta mt-3 uppercase tracking-[var(--type-label-tracking)] text-prose-3">
          Roll #{r.rollNumber} · {r.day}
        </p>
        <NumberCard id={r.classId} tier={r.tier} className="mt-3" />
        <h1 className="mt-4 text-lg font-bold text-prose">{r.title}</h1>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <TierPill tier={r.tier} />
          <EpPill ep={r.ep} />
          <span className="type-meta font-semibold text-prose-2">{percentileText(r.pc, r.bp)}</span>
        </div>
        <HeartPill rollId={r.id} count={r.heartCount} hearted={r.hasHearted} size="md" className="mt-4" />
      </div>

      <div className="mt-8 flex flex-col gap-2">
        {r.badges.map((id) => {
          const b = badgeById.get(id);
          if (!b) return null;
          return (
            <Link
              key={id}
              to={userPath(r.user.displayName, `/badges/${encodeURIComponent(id)}`)}
              className={`flex items-center gap-2 rounded-lg border border-outline bg-surface px-3 py-2 hover:bg-surface-dim ${scoring.has(id) ? '' : 'opacity-50'}`}
            >
              <span aria-hidden className="text-lg leading-none">
                {b.emoji}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold uppercase tracking-[var(--type-label-tracking)] text-prose">
                {b.label}
              </span>
              <TierPill tier={b.tier} size="sm" />
              <EpPill ep={b.score} variant="ep" plus size="sm" />
            </Link>
          );
        })}
      </div>
    </PageShell>
  );
}
