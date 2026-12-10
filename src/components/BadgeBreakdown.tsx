import type { BadgeMeta, ClassRecord, Meta } from '../shared/types';
import { BadgeCard } from './BadgeCard';

export interface BadgeBreakdownProps {
  cls: ClassRecord;
  meta: Meta;
  /** During the reveal: how many badges are visible so far, counted from the bottom (least rare). */
  shown?: number;
}

/** Earned badges sorted by score desc; non-scoring (family-dominated) ones dimmed. */
export function BadgeBreakdown({ cls, meta, shown }: BadgeBreakdownProps) {
  const byId = new Map(meta.badges.map((b) => [b.id, b]));
  const badges = cls.b
    .map((id) => byId.get(id))
    .filter((b): b is BadgeMeta => !!b)
    .sort((a, b) => b.score - a.score);
  const scoring = new Set(cls.s);
  const topId = badges.find((b) => scoring.has(b.id))?.id;

  return (
    <section className="w-full">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold uppercase tracking-[var(--type-label-tracking)] text-prose">
          Badge Breakdown
        </h2>
        <span className="type-meta uppercase tracking-[var(--type-label-tracking)] text-prose-3">
          {shown ?? badges.length} {(shown ?? badges.length) === 1 ? 'Badge' : 'Badges'} Earned
        </span>
      </div>
      <div className="flex flex-col">
        {(shown === undefined ? badges : badges.slice(badges.length - shown)).map((b) => (
          <div key={b.id} className={shown === undefined ? 'pb-3' : 'badge-slot'} data-badge-slot>
            <div className={shown === undefined ? undefined : 'badge-slot-inner'}>
              <div className={shown === undefined ? undefined : 'badge-pop pb-3'}>
                <BadgeCard badge={b} cls={cls} scoring={scoring.has(b.id)} top={b.id === topId} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default BadgeBreakdown;
