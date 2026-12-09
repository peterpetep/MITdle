import { useEffect, useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { hydrantUrl, loadHydrant, pickHydrantSubject, type HydrantIndex } from '../game/hydrant';

export interface HydrantButtonProps {
  id: string;
  aliases: string[];
  className?: string;
}

/** "Open in Hydrant" link, styled like ShareButton. Hidden unless Hydrant lists the class this term. */
export function HydrantButton({ id, aliases, className = '' }: HydrantButtonProps) {
  const [index, setIndex] = useState<HydrantIndex | null>(null);
  useEffect(() => {
    let live = true;
    void loadHydrant().then((i) => { if (live) setIndex(i); });
    return () => { live = false; };
  }, []);

  const subject = index ? pickHydrantSubject(id, aliases, index.offered) : null;
  if (!index || !subject) return null;

  const title = `Opens ${subject} in Hydrant (${index.termName}) as a new, unsaved schedule`;
  return (
    <a
      href={hydrantUrl(subject)}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      aria-label="Open in Hydrant"
      className={`type-game-action inline-flex items-center gap-2 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-prose transition hover:scale-[1.02] hover:bg-surface-raised active:scale-[0.98] ${className}`}
    >
      <CalendarPlus className="h-4 w-4" />
      <span className="hidden sm:inline">Hydrant</span>
    </a>
  );
}

export default HydrantButton;
