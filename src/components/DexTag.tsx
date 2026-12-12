// "New in your dex" / "Rolled 3 times" tag on the result screen, linking to the class's course page.
import { Link } from 'react-router-dom';
import { deptOf } from '../shared/dex';

export function DexTag({ times, classId, dexBase }: { times: number; classId: string; dexBase: string }) {
  const to = `${dexBase}/${encodeURIComponent(deptOf(classId))}`;
  const isNew = times <= 1;
  return (
    <Link
      to={to}
      data-testid="dex-tag"
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold hover:underline ${
        isNew ? 'border-yellow-500 text-yellow-600 dark:text-yellow-400' : 'border-outline text-prose-2'
      }`}
    >
      {isNew ? '✨ New in your dex!' : `Rolled ${times} times · in your dex`}
    </Link>
  );
}
