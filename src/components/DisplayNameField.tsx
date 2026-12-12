// Display-name input with a live availability check. Used by Welcome and Settings.
import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useDisplayNameCheck } from '../api';
import { LIMITS } from '../../server/src/types';

const MESSAGES = {
  empty: `${LIMITS.DISPLAY_NAME_MIN}–${LIMITS.DISPLAY_NAME_MAX} characters: letters, numbers, underscores.`,
  invalid: `${LIMITS.DISPLAY_NAME_MIN}–${LIMITS.DISPLAY_NAME_MAX} characters: letters, numbers, underscores.`,
  checking: 'Checking…',
  available: 'Available',
  reserved: 'That name is reserved',
  taken: 'That name is taken',
} as const;

/** Debounce so typing doesn't fire a request per keystroke. */
function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function DisplayNameField({
  id,
  value,
  onChange,
  /** The user's current name: shown as available without a "taken" flash. */
  current,
  onValidChange,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  current?: string;
  onValidChange?: (ok: boolean) => void;
  autoFocus?: boolean;
}) {
  const debounced = useDebounced(value);
  const check = useDisplayNameCheck(debounced);
  const same = current !== undefined && value.trim().toLowerCase() === current.toLowerCase();
  const state = same ? 'available' : value !== debounced ? 'checking' : check.state;
  const ok = state === 'available';

  useEffect(() => onValidChange?.(ok), [ok, onValidChange]);

  return (
    <div>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s/g, ''))}
        maxLength={LIMITS.DISPLAY_NAME_MAX}
        autoComplete="username"
        autoCapitalize="off"
        spellCheck={false}
        autoFocus={autoFocus}
        className="w-full rounded-lg border border-outline bg-surface-dim px-3 py-2.5 font-mono text-prose outline-none focus:border-outline-strong"
      />
      <p
        className={`type-meta mt-1 flex items-center gap-1 ${
          ok ? 'text-[var(--status-success-text)]' : state === 'reserved' || state === 'taken' ? 'text-[var(--status-danger-text)]' : 'text-prose-3'
        }`}
        aria-live="polite"
      >
        {ok && <Check className="size-3.5" aria-hidden />}
        {(state === 'reserved' || state === 'taken') && <X className="size-3.5" aria-hidden />}
        {same ? (value === current ? 'Your current name' : 'Available') : MESSAGES[state]}
      </p>
    </div>
  );
}
