import { HashRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import Home from './pages/Home';

export default function App() {
  return (
    <HashRouter>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-site-bg text-prose">
        <main className="flex-1 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Home />} />
          </Routes>
        </main>
      </div>
      <Toaster position="bottom-center" />
    </HashRouter>
  );
}
