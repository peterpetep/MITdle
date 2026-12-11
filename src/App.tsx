import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, HashRouter, Link, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { CircleHelp } from 'lucide-react';
import Home from './pages/Home';
import About from './pages/About';
import Privacy from './pages/Privacy';
import SignIn, { SignInDialogHost, rememberInvite } from './pages/SignIn';
import AuthCallback from './pages/AuthCallback';
import Welcome from './pages/Welcome';
import Settings from './pages/Settings';
import { HeaderAccount } from './components/HeaderAccount';
import { ApiProvider, apiEnabled } from './api';
import { ResultScreen, PreviewRoute, previewId, IntroModal, RevealResult } from './components';
import {
  AlreadyRolledError,
  buildShareText,
  getToday,
  lastRollBefore,
  loadData,
  rollToday,
  toRollView,
  useDayRollover,
  type GameData,
  type HistoryEntry,
} from './game';
import type { ClassRecord, RollView } from './shared/types';

const REPO_URL = 'https://github.com/peterpetep/MITdle';
const SITE_URL: string =
  import.meta.env.VITE_SITE_URL ?? (typeof location !== 'undefined' ? location.origin + import.meta.env.BASE_URL : '');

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
      <Link to="/" className="text-xl font-bold tracking-tight text-prose">
        MITdle
      </Link>
      <nav className="flex items-center gap-3 text-prose-2">
        <Link to="/about" aria-label="About" className="hover:text-prose">
          <CircleHelp className="size-5" />
        </Link>
        <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label="GitHub" className="hover:text-prose">
          <GithubMark className="size-5" />
        </a>
        {apiEnabled && <HeaderAccount />}
      </nav>
    </header>
  );
}

type Mode = { kind: 'loading' } | { kind: 'error' } | { kind: 'home' } | { kind: 'result'; view: RollView; animate: boolean };

function Game() {
  const [data, setData] = useState<GameData | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'loading' });
  const [homeKey, setHomeKey] = useState(0);
  const entryRef = useRef<HistoryEntry | null>(null);

  const showInitial = useCallback((d: GameData) => {
    const today = getToday();
    setMode(today ? { kind: 'result', view: toRollView(today, d.classes, d.meta), animate: false } : { kind: 'home' });
  }, []);

  useEffect(() => {
    loadData()
      .then((d) => {
        setData(d);
        showInitial(d);
      })
      .catch((e) => {
        console.error(e);
        setMode({ kind: 'error' });
      });
  }, [showInitial]);

  // Back to Home at New York midnight.
  useEffect(() => {
    if (!data) return;
    return useDayRollover(() => {
      entryRef.current = null;
      setHomeKey((k) => k + 1);
      showInitial(data);
    });
  }, [data, showInitial]);

  const roll = useCallback((): ClassRecord => {
    if (!data) throw new Error('data not loaded');
    let entry: HistoryEntry;
    try {
      entry = rollToday(data.classes, data.meta);
    } catch (e) {
      if (e instanceof AlreadyRolledError) entry = e.entry;
      else throw e;
    }
    entryRef.current = entry;
    return toRollView(entry, data.classes, data.meta).cls;
  }, [data]);

  const onRevealDone = useCallback(() => {
    if (!data || !entryRef.current) return;
    setMode({ kind: 'result', view: toRollView(entryRef.current, data.classes, data.meta), animate: true });
  }, [data]);

  const lastRoll = useMemo(() => {
    if (!data) return null;
    const e = lastRollBefore();
    return e ? toRollView(e, data.classes, data.meta).cls : null;
  }, [data, homeKey]);

  if (mode.kind === 'loading') return null;
  if (mode.kind === 'error')
    return <p className="p-8 text-center text-prose-2">Couldn't load class data. Refresh to try again.</p>;
  if (mode.kind === 'home' || !data)
    return <Home key={homeKey} roll={roll} onRevealDone={onRevealDone} lastRoll={lastRoll} meta={data?.meta ?? null} />;

  const shareText = buildShareText(mode.view.cls, mode.view.meta, SITE_URL);
  const onNewDay = () => {
    setHomeKey((k) => k + 1);
    showInitial(data);
  };
  return mode.animate ? (
    <RevealResult view={mode.view} shareText={shareText} onNewDay={onNewDay} />
  ) : (
    <ResultScreen view={mode.view} shareText={shareText} onNewDay={onNewDay} />
  );
}

function GameRoute() {
  const pid = previewId();
  return pid ? <PreviewRoute id={pid} /> : <Game />;
}

// Server mode gets real paths (/u/:name, /auth/callback…); the static Pages build keeps hashes.
const Router = apiEnabled ? BrowserRouter : HashRouter;

if (apiEnabled) rememberInvite();

export default function App() {
  return (
    <ApiProvider>
      <Router>
        <div className="flex h-[100dvh] flex-col overflow-hidden bg-site-bg text-prose">
          <Header />
          <main className="flex-1 overflow-y-auto">
            <Routes>
              <Route path="/" element={<GameRoute />} />
              <Route path="/about" element={<About />} />
              <Route path="/privacy" element={<Privacy />} />
              {apiEnabled && (
                <>
                  <Route path="/signin" element={<SignIn />} />
                  <Route path="/auth/callback" element={<AuthCallback />} />
                  <Route path="/welcome" element={<Welcome />} />
                  <Route path="/settings" element={<Settings />} />
                </>
              )}
            </Routes>
          </main>
        </div>
        <IntroModal />
        {apiEnabled && <SignInDialogHost />}
        <Toaster position="bottom-center" />
      </Router>
    </ApiProvider>
  );
}
