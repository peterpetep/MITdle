import type { CSSProperties } from 'react';
import type { BadgeMeta, ClassRecord, FactKey } from '../shared/types';
import { TIER_HEX } from '../shared/palette';
import { charIndices } from '../shared/contributors';

/** Display order for fact chips. */
export const FACT_ORDER: FactKey[] = ['dept', 'level', 'terms', 'units', 'gir', 'hass', 'ci', 'prereq', 'title', 'stats'];

const MAX_FACT_LEN = 18;
const short = (s: string) => (s.length > MAX_FACT_LEN ? s.slice(0, MAX_FACT_LEN - 1) + '…' : s);

export interface ChipRowProps {
  badge: BadgeMeta;
  cls: ClassRecord;
}

const BASE_CHIP =
  'inline-flex items-center justify-center rounded border font-mono text-xs font-bold leading-none';
const IDLE_CHIP = 'bg-surface-raised text-prose-3 border-outline';

function hlStyle(badge: BadgeMeta): CSSProperties {
  const h = TIER_HEX[badge.tier].highlight;
  return { backgroundColor: h.primary, borderColor: h.border, color: '#111827' };
}

/**
 * Chip row under a badge card. 'chars' badges show one chip per character of the
 * subject number (the '.' is an unchipped dot); 'fact' badges show fact chips with
 * the relevant one highlighted; 'whole' badges highlight every char chip.
 */
export function ChipRow({ badge, cls }: ChipRowProps) {
  if (badge.contributor === 'fact') {
    const keys = FACT_ORDER.filter((k) => cls.f[k]);
    if (keys.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1">
        {keys.map((k) => {
          const on = k === badge.factKey;
          return (
            <span
              key={k}
              className={`${BASE_CHIP} h-6 px-1.5 uppercase ${on ? '' : IDLE_CHIP}`}
              style={on ? hlStyle(badge) : undefined}
              title={k}
            >
              {short(cls.f[k]!)}
            </span>
          );
        })}
      </div>
    );
  }

  // chars / whole: indices count characters of the id excluding '.'
  const lit = new Set(badge.contributor === 'whole' ? [] : charIndices(badge.id, cls.id));
  const whole = badge.contributor === 'whole';
  let idx = 0;
  return (
    <div className="flex items-center gap-1">
      {[...cls.id].map((ch, i) => {
        if (ch === '.') {
          return <span key={i} aria-hidden className="mx-0.5 h-1 w-1 rounded-full bg-prose-3" />;
        }
        const on = whole || lit.has(idx);
        idx++;
        return (
          <span
            key={i}
            className={`${BASE_CHIP} h-6 w-6 ${on ? '' : IDLE_CHIP}`}
            style={on ? hlStyle(badge) : undefined}
          >
            {ch}
          </span>
        );
      })}
    </div>
  );
}

export default ChipRow;
