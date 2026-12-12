// One roll in a list: mini number card, title, tier, EP, date. Links to the permalink.
import { Link } from 'react-router-dom';
import { EpPill, NumberCard, TierPill } from '../../components';
import type { RollView } from '../../api';

export function RollRow({ roll }: { roll: RollView }) {
  return (
    <Link
      to={roll.permalink}
      className="flex items-center gap-3 rounded-lg border border-outline bg-surface px-3 py-2 hover:bg-surface-dim"
    >
      <NumberCard id={roll.classId} tier={roll.tier} size="sm" className="shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-prose">{roll.title}</div>
        <div className="type-meta mt-0.5 flex items-center gap-2 text-prose-3">
          <TierPill tier={roll.tier} size="sm" />
          <span>
            #{roll.rollNumber} · {roll.day}
          </span>
        </div>
      </div>
      <EpPill ep={roll.ep} size="sm" className="shrink-0" />
    </Link>
  );
}

export default RollRow;
