import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Link, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { CircleHelp, Trophy } from 'lucide-react';
import About from './pages/About';
import LocalGame from './pages/LocalGame';
import Privacy from './pages/Privacy';
import SignIn, { SignInDialogHost, rememberInvite } from './pages/SignIn';
import AuthCallback from './pages/AuthCallback';
import Welcome from './pages/Welcome';
import Settings from './pages/Settings';
import { profileRoutes } from './pages/profile/routes';
import { HeaderAccount } from './components/HeaderAccount';
import { PreviewRoute, previewId, IntroModal, SocialBell, SocialNav } from './components';
import { ApiProvider, apiEnabled } from './api';

// Server-mode pages load on demand, so the static (Pages) bundle stays as it was.
const ServerGame = lazy(() => import('./pages/ServerGame'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Feed = lazy(() => import('./pages/Feed'));
const Friends = lazy(() => import('./pages/Friends'));

const REPO_URL = 'https://github.com/peterpetep/MITdle';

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
        {apiEnabled && (
          <Link to="/leaderboard" aria-label="Leaderboard" className="hover:text-prose">
            <Trophy className="size-5" />
          </Link>
        )}
        <Link to="/about" aria-label="About" className="hover:text-prose">
          <CircleHelp className="size-5" />
        </Link>
        <SocialNav />
        <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label="GitHub" className="hover:text-prose">
          <GithubMark className="size-5" />
        </a>
        <SocialBell />
        {apiEnabled && <HeaderAccount />}
      </nav>
    </header>
  );
}

function GameRoute() {
  const pid = previewId();
  if (pid) return <PreviewRoute id={pid} />;
  return apiEnabled ? <ServerGame /> : <LocalGame />;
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
            <Suspense fallback={null}>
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
                    <Route path="/leaderboard" element={<Leaderboard />} />
                    <Route path="/feed" element={<Feed />} />
                    <Route path="/friends" element={<Friends />} />
                    {profileRoutes}
                  </>
                )}
              </Routes>
            </Suspense>
          </main>
        </div>
        <IntroModal />
        {apiEnabled && <SignInDialogHost />}
        <Toaster position="bottom-center" />
      </Router>
    </ApiProvider>
  );
}
