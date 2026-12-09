import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const KEY = 'mitdle_intro_seen';

function seen(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

/** First-visit popup explaining the project. Dismissal is remembered per browser. */
export function IntroModal() {
  const [open, setOpen] = useState(() => !seen());

  const close = () => {
    setOpen(false);
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="intro-title"
        className="animate-fade-in-up relative w-full max-w-sm rounded-xl border border-outline bg-surface p-6 text-left shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={close} aria-label="Close" className="absolute top-3 right-3 text-prose-3 hover:text-prose">
          <X className="size-5" />
        </button>
        <h2 id="intro-title" className="type-section-title text-prose">Welcome to MITdle</h2>
        <p className="mt-3 text-prose-body">
          Finals week is about studying, but it's also about planning for the future!
        </p>
        <p className="mt-3 text-prose-body">
          I am particularly interested in the wide range of classes offered at MIT and classes potentially for my next
          semester. This game helps with that by RNGdle-ifiying MIT's vast catalog in a fun way!
        </p>
        <button
          onClick={close}
          className="type-game-action mt-6 w-full rounded-lg bg-black py-3 text-white hover:scale-[1.02] active:scale-[0.98] dark:bg-white dark:text-black"
        >
          Let's roll
        </button>
      </div>
    </div>
  );
}

export default IntroModal;
