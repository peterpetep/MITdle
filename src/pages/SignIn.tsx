// Magic-link sign-in (§10): email → "Check your email". Used as a modal anywhere
// (`openSignIn()`) and as the /signin page.
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Mail, X } from 'lucide-react';
import { ApiError, getGuestClaim, useStartSignIn } from '../api';
import { LIMITS } from '../../server/src/types';

const OPEN_EVENT = 'mitdle:signin';
const INVITE_KEY = 'mitdle_invite';

/** Open the sign-in modal from anywhere (e.g. "Sign up to save future rolls"). */
export function openSignIn(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Remember `?invite=CODE` from any landing URL so the signup that follows credits the inviter. */
export function rememberInvite(search: string = typeof location !== 'undefined' ? location.search : ''): void {
  const code = new URLSearchParams(search).get('invite');
  if (!code) return;
  try {
    localStorage.setItem(INVITE_KEY, code.trim().toUpperCase());
  } catch {
    /* ignore */
  }
}

function storedInvite(): string | undefined {
  try {
    return localStorage.getItem(INVITE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Extra fields for POST /api/auth. Agent B's guest-claim helper plugs in here once it
 * lands (`guestClaim` when config.guestRollClaimingEnabled).
 */
function extraFields(): { inviteCode?: string; guestClaim?: string } {
  return { inviteCode: storedInvite(), guestClaim: getGuestClaim() ?? undefined };
}

export function SignInForm({ autoFocus = true }: { autoFocus?: boolean }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const start = useStartSignIn();

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const addr = email.trim();
    if (!addr) return;
    start.mutate({ email: addr, ...extraFields() }, { onSuccess: () => setSentTo(addr) });
  };

  const error =
    start.error instanceof ApiError
      ? start.error.code === 'rate_limited'
        ? 'Too many links requested. Wait a minute and try again.'
        : start.error.message
      : start.error
        ? "Couldn't reach MITdle. Check your connection."
        : null;

  if (sentTo) {
    const minutes = Math.round(LIMITS.MAGIC_LINK_TTL_MS / 60_000);
    return (
      <div className="text-center">
        <Mail className="mx-auto size-10 text-prose-2" aria-hidden />
        <h2 className="type-section-title mt-3 text-prose">Check your email</h2>
        <p className="mt-2 text-prose-body">
          We sent a sign-in link to <span className="font-semibold break-all text-prose">{sentTo}</span>. It expires in{' '}
          {minutes} minutes.
        </p>
        <div className="mt-6 flex justify-center gap-4 text-sm">
          <button className="text-prose-2 underline hover:text-prose disabled:opacity-50" onClick={() => submit()} disabled={start.isPending}>
            Resend
          </button>
          <button
            className="text-prose-2 underline hover:text-prose"
            onClick={() => {
              setSentTo(null);
              start.reset();
            }}
          >
            Use a different email
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-[var(--status-danger-text)]">{error}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="text-left">
      <h2 className="type-section-title text-prose">Sign in</h2>
      <p className="mt-2 text-prose-body">Save your rolls, climb the leaderboard and add friends. No password: we email you a link.</p>
      <label htmlFor="signin-email" className="type-meta mt-5 block font-medium text-prose-2 uppercase">
        Email
      </label>
      <input
        id="signin-email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        autoFocus={autoFocus}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="tim@mit.edu"
        className="mt-1 w-full rounded-lg border border-outline bg-surface-dim px-3 py-2.5 text-prose outline-none focus:border-outline-strong"
      />
      {error && <p className="mt-2 text-sm text-[var(--status-danger-text)]">{error}</p>}
      <button
        type="submit"
        disabled={start.isPending || !email.trim()}
        className="type-game-action mt-5 w-full rounded-lg bg-black py-3 text-white hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100 dark:bg-white dark:text-black"
      >
        {start.isPending ? 'Sending…' : 'Send magic link'}
      </button>
      <p className="type-meta mt-4 text-center text-prose-3">
        We store only a hash of your email.{' '}
        <Link to="/privacy" className="underline hover:text-prose-2">
          Privacy
        </Link>
      </p>
    </form>
  );
}

/** Mounted once in App; opens on `openSignIn()`. */
export function SignInDialogHost() {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);

  useEffect(() => {
    const onOpen = () => {
      setN((k) => k + 1); // fresh form each time
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sign in"
        className="animate-fade-in-up relative w-full max-w-sm rounded-xl border border-outline bg-surface p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={() => setOpen(false)} aria-label="Close" className="absolute top-3 right-3 text-prose-3 hover:text-prose">
          <X className="size-5" />
        </button>
        <SignInForm key={n} />
      </div>
    </div>
  );
}

/** /signin */
export default function SignIn() {
  useEffect(() => rememberInvite(), []);
  return (
    <div className="mx-auto max-w-sm px-[var(--space-page-gutter)] py-10">
      <SignInForm />
    </div>
  );
}
