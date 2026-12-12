import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Link, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { BookOpen, CircleHelp, Trophy } from 'lucide-react';
import About from './pages/About';
import LocalGame from './pages/LocalGame';
import Privacy from './pages/Privacy';
import SignIn, { SignInDialogHost, rememberInvite } from './pages/SignIn';
import AuthCallback from './pages/AuthCallback';
import Welcome from './pages/Welcome';
import Settings from './pages/Settings';
import { profileRoutes } from './pages/profile/routes';
import { HeaderAccount } from './components/HeaderAccount';
import { PreviewRoute, previewId, SocialBell, SocialNav } from './components';
import { ApiProvider, apiEnabled } from './api';

// Server-mode pages load on demand, so the static (Pages) bundle stays as it was.
const ServerGame = lazy(() => import('./pages/ServerGame'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Feed = lazy(() => import('./pages/Feed'));
const Friends = lazy(() => import('./pages/Friends'));
const DexRoute = lazy(() => import('./pages/dex/DexPages').then((m) => ({ default: m.DexRoute })));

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
        <Link to="/dex" aria-label="Class dex" title="Class dex" className="hover:text-prose">
          <BookOpen className="size-5" />
        </Link>
        <Link to="/about" aria-label="About" className="hover:text-prose">
          <CircleHelp className="size-5" />
        </Link>
        <SocialNav />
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
                <Route path="/dex" element={<DexRoute />} />
                <Route path="/dex/:course" element={<DexRoute />} />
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
        {apiEnabled && <SignInDialogHost />}
        <Toaster position="bottom-center" />
      </Router>
    </ApiProvider>
  );
}
