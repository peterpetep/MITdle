// Roll calendar heatmap for the current year (§8.1), one square per day colored by tier.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TIER_HEX } from '../../shared/palette';
import { TIER_LABEL } from '../../shared/tiers';
import type { CalendarDay } from '../../api';
import { userPath } from './shared';

const DAY_MS = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function RollCalendar({ name, days, year }: { name: string; days: CalendarDay[]; year: number }) {
  const byDay = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const weeks = useMemo(() => {
    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year, 11, 31));
    // Columns are weeks starting Sunday; pad the first week.
    const first = new Date(start.getTime() - start.getUTCDay() * DAY_MS);
    const cols: (string | null)[][] = [];
    for (let t = first.getTime(); t <= end.getTime(); t += 7 * DAY_MS) {
      const col: (string | null)[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(t + i * DAY_MS);
        col.push(d.getUTCFullYear() === year ? iso(d) : null);
      }
      cols.push(col);
    }
    return cols;
  }, [year]);

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex gap-[3px]" role="grid" aria-label={`${year} roll calendar`}>
        {weeks.map((col, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {col.map((day, j) => {
              if (!day) return <span key={j} className="size-2.5" />;
              const r = byDay.get(day);
              if (!r) return <span key={j} title={day} className="size-2.5 rounded-[2px] bg-surface-raised" />;
              const hex = TIER_HEX[r.tier];
              return (
                <Link
                  key={j}
                  to={userPath(name, `/roll/${r.rollNumber}`)}
                  title={`${day} · ${TIER_LABEL[r.tier]} · ${r.ep.toLocaleString('en-US')} EP`}
                  className="size-2.5 rounded-[2px] border"
                  style={{ background: hex.highlight.primary, borderColor: hex.highlight.border }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export default RollCalendar;
