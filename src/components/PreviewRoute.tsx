import { useEffect, useState } from 'react';
import type { ClassRecord, Meta, RollView } from '../shared/types';
import { TIER_SQUARE } from '../shared/tiers';
import { ResultScreen } from './ResultScreen';
import { fmtInt, percentileText } from './format';

/** Id requested via ?preview=<id>, or null. */
export function previewId(): string | null {
  if (!import.meta.env.DEV) return null;
  return new URLSearchParams(window.location.search).get('preview');
}

function msToLocalMidnight(): number {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/** Minimal stand-in share text; the real one comes from game/share.ts. */
function roughShare(cls: ClassRecord): string {
  return `MITdle 🎲 ${cls.id}\n${cls.t}\n\n${TIER_SQUARE[cls.tr]} ${cls.tr.toUpperCase()} • ${percentileText(cls.pc, cls.bp)}\n\n${fmtInt(cls.ep)} EP · Rank #${fmtInt(cls.rk)}`;
}

/**
 * Dev-only: renders ResultScreen for a class from public/data. Wire in App as
 *   const pid = previewId(); if (pid) return <PreviewRoute id={pid} />;
 */
export function PreviewRoute({ id }: { id: string }) {
  const [state, setState] = useState<{ view?: RollView; error?: string }>({});

  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    Promise.all([
      fetch(`${base}data/classes.json`).then((r) => r.json() as Promise<ClassRecord[]>),
      fetch(`${base}data/meta.json`).then((r) => r.json() as Promise<Meta>),
    ])
      .then(([classes, meta]) => {
        const cls = classes.find((c) => c.id.toUpperCase() === id.toUpperCase());
        if (!cls) {
          setState({ error: `No class ${id}. Try: ${classes.slice(0, 5).map((c) => c.id).join(', ')}` });
          return;
        }
        setState({ view: { cls, meta, lifetimeEp: cls.ep, msUntilNext: msToLocalMidnight() } });
      })
      .catch((e) => setState({ error: String(e) }));
  }, [id]);

  if (state.error) return <div className="p-8 text-center font-mono text-sm text-prose-2">{state.error}</div>;
  if (!state.view) return null;
  return <ResultScreen view={state.view} shareText={roughShare(state.view.cls)} />;
}

export default PreviewRoute;
