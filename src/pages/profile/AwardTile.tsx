// A compact earned-achievement tile (featured achievements, feed).
import type { AwardView } from '../../api';

export function AwardTile({ award }: { award: AwardView }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-outline bg-surface px-3 py-2">
      <span aria-hidden className="text-2xl leading-none">
        {award.symbol}
      </span>
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-prose">{award.name}</div>
        <div className="type-meta truncate text-prose-3">
          {award.tierLabel}
          {award.title ? ` · “${award.title}”` : ''}
        </div>
      </div>
    </div>
  );
}

export default AwardTile;
