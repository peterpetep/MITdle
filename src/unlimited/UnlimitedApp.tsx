import { useCallback, useEffect, useRef, useState } from 'react';
import { Toaster } from 'sonner';
import { CircleHelp, RotateCcw } from 'lucide-react';
import Home from '../pages/Home';
import { HoldToSpeed, RevealResult } from '../components';
import { buildShareText, findClass, loadData, pickIndex, type GameData } from '../game';
import type { ClassRecord, RollView } from '../shared/types';
import { readUnlimited, recordUnlimitedRoll } from './storage';

const REPO_URL = 'https://github.com/peterpetep/MITdle';
const BASE = import.meta.env.BASE_URL; // e.g. "/MITdle/"
const DAILY_URL: string =
  import.meta.env.VITE_SITE_URL ?? (typeof location !== 'undefined' ? location.origin + BASE : BASE);
const UNLIMITED_URL = DAILY_URL.replace(/\/?$/, '/') + 'unlimited/';

function GithubMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function Header() {
  return (
    <header className="flex shrink-0 items-center justify-between border-b border-outline-subtle px-[var(--space-page-gutter)] py-3">
      <div className="flex items-center gap-2">
        <a href={BASE} className="text-xl font-bold tracking-tight text-prose">
          MITdle
        </a>
        <span className="type-meta rounded-full border border-outline bg-surface-raised px-2 py-0.5 font-bold tracking-[var(--type-label-tracking)] text-prose-2 uppercase">
          Unlimited
        </span>
      </div>
      <nav className="flex items-center gap-3 text-prose-2">
        <a href={BASE} className="type-meta font-bold tracking-[var(--type-label-tracking)] uppercase hover:text-prose">
          Daily
        </a>
        <a href={BASE + '#/about'} aria-label="About" className="hover:text-prose">
          <CircleHelp className="size-5" />
        </a>
        <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label="GitHub" className="hover:text-prose">
          <GithubMark className="size-5" />
        </a>
      </nav>
    </header>
  );
}

function RollAgainButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="type-game-action inline-flex items-center gap-2 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-prose transition hover:scale-[1.02] hover:bg-surface-raised active:scale-[0.98]"
    >
      <RotateCcw className="h-4 w-4" />
      Roll again
    </button>
  );
}

/** Same roll flow as the daily game, without the one-per-day limit. Nothing here touches "mitdle_v1". */
function UnlimitedGame() {
  const [data, setData] = useState<GameData | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<RollView | null>(null);
  const [round, setRound] = useState(0);
  const rolled = useRef<ClassRecord | null>(null);

  useEffect(() => {
    loadData().then(setData).catch((e) => {
      console.error(e);
      setFailed(true);
    });
  }, []);

  const roll = useCallback((): ClassRecord => {
    if (!data) throw new Error('data not loaded');
    // ?class=<id> previews a specific class (handy for testing).
    const forced = new URLSearchParams(location.search).get('class');
    const cls = (forced && findClass(data.classes, forced)) || data.classes[pickIndex(data.classes.length)];
    rolled.current = cls;
    return cls;
  }, [data]);

  const onRevealDone = useCallback(() => {
    const cls = rolled.current;
    if (!data || !cls) return;
    const totals = recordUnlimitedRoll(cls.id, cls.ep);
    setView({ cls, meta: data.meta, lifetimeEp: totals.lifetimeEp, msUntilNext: 0 });
  }, [data]);

  const again = useCallback(() => {
    rolled.current = null;
    setView(null);
    setRound((r) => r + 1);
    document.querySelector('main')?.scrollTo({ top: 0 });
  }, []);

  if (failed) return <p className="p-8 text-center text-prose-2">Couldn't load class data. Refresh to try again.</p>;
  if (!data) return null;

  if (view) {
    const stats = readUnlimited();
    return (
      <RevealResult
        key={round}
        view={view}
        shareText={buildShareText(view.cls, view.meta, UNLIMITED_URL, 'MITdle Unlimited')}
        lifetimeLabel={`Unlimited EP · ${stats.rolls.toLocaleString('en-US')} ${stats.rolls === 1 ? 'roll' : 'rolls'}`}
        nextAction={<RollAgainButton onClick={again} />}
      />
    );
  }
  return (
    <Home
      key={round}
      roll={roll}
      onRevealDone={onRevealDone}
      meta={data.meta}
      tagline="Unlimited rolls. Every class. How rare can you go?"
    />
  );
}

export default function UnlimitedApp() {
  return (
    <>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-site-bg text-prose select-none [-webkit-touch-callout:none]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <UnlimitedGame />
        </main>
      </div>
      <HoldToSpeed />
      <Toaster position="bottom-center" />
    </>
  );
}
