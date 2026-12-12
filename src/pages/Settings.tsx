// /settings (§10): display name, email, theme, sign out, delete account. Push lives here
// too once agent C adds it.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Copy } from 'lucide-react';
import { ApiError, useChangeEmail, useDeleteAccount, useMe, useSession, useSignOut, useUpdateProfile } from '../api';
import { PushToggle } from '../components/PushToggle';
import { DisplayNameField } from '../components/DisplayNameField';
import { openSignIn } from './SignIn';

type Theme = 'system' | 'light' | 'dark';
const THEME_KEY = 'mitdle_theme';

function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

/** Same rule as the inline script in index.html. */
export function applyTheme(t: Theme): void {
  try {
    if (t === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {
    /* ignore */
  }
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : e ? 'Something went wrong. Try again.' : null);

const btn =
  'rounded-lg border border-outline bg-surface px-4 py-2 text-sm font-semibold text-prose hover:bg-surface-raised disabled:opacity-50';
const input =
  'w-full rounded-lg border border-outline bg-surface-dim px-3 py-2.5 text-prose outline-none focus:border-outline-strong';

function Section({ title, children, danger }: { title: string; children: ReactNode; danger?: boolean }) {
  return (
    <section className={`mt-8 rounded-xl border p-5 ${danger ? 'border-[var(--status-danger-text)]/40' : 'border-outline'}`}>
      <h2 className={`text-lg font-bold ${danger ? 'text-[var(--status-danger-text)]' : 'text-prose'}`}>{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ThemeSection() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  return (
    <Section title="Theme">
      <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-lg border border-outline p-0.5">
        {(['system', 'light', 'dark'] as const).map((t) => (
          <button
            key={t}
            role="radio"
            aria-checked={theme === t}
            onClick={() => {
              setTheme(t);
              applyTheme(t);
            }}
            className={`rounded-md px-3 py-1.5 text-sm capitalize ${theme === t ? 'bg-surface-raised font-semibold text-prose' : 'text-prose-2 hover:text-prose'}`}
          >
            {t}
          </button>
        ))}
      </div>
    </Section>
  );
}

function NameSection({ current }: { current: string }) {
  const [name, setName] = useState(current);
  const [ok, setOk] = useState(true);
  const update = useUpdateProfile();
  useEffect(() => setName(current), [current]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate({ displayName: name.trim() }, { onSuccess: () => toast.success('Display name updated') });
  };
  return (
    <Section title="Display name">
      <form onSubmit={submit}>
        <DisplayNameField id="settings-name" value={name} onChange={setName} current={current} onValidChange={setOk} />
        {update.error && <p className="mt-2 text-sm text-[var(--status-danger-text)]">{errMsg(update.error)}</p>}
        <button type="submit" className={`${btn} mt-3`} disabled={!ok || name.trim() === current || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </button>
      </form>
    </Section>
  );
}

function EmailSection() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const change = useChangeEmail();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const addr = email.trim();
    change.mutate(addr, { onSuccess: () => setSentTo(addr) });
  };
  return (
    <Section title="Email">
      {sentTo ? (
        <p className="text-prose-body">
          We sent a confirmation link to <span className="font-semibold break-all text-prose">{sentTo}</span>. Your email
          changes when you open it.{' '}
          <button className="text-prose-2 underline hover:text-prose" onClick={() => setSentTo(null)}>
            Use a different address
          </button>
        </p>
      ) : (
        <form onSubmit={submit}>
          <p className="mb-3 text-sm text-prose-2">We only keep a hash of your email, so we can't show it here. Enter a new one to switch.</p>
          <label htmlFor="settings-email" className="sr-only">
            New email
          </label>
          <input
            id="settings-email"
            type="email"
            autoComplete="email"
            placeholder="New email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
          {change.error && <p className="mt-2 text-sm text-[var(--status-danger-text)]">{errMsg(change.error)}</p>}
          <button type="submit" className={`${btn} mt-3`} disabled={!email.trim() || change.isPending}>
            {change.isPending ? 'Sending…' : 'Send confirmation link'}
          </button>
        </form>
      )}
    </Section>
  );
}

function DeleteSection({ displayName }: { displayName: string }) {
  const [confirm, setConfirm] = useState('');
  const del = useDeleteAccount();
  const navigate = useNavigate();
  const matches = confirm.trim().toLowerCase() === displayName.toLowerCase();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    del.mutate(confirm.trim(), {
      onSuccess: () => {
        toast('Your account was deleted');
        navigate('/', { replace: true });
      },
    });
  };
  return (
    <Section title="Delete account" danger>
      <p className="text-sm text-prose-body">
        This immediately and permanently deletes your account, every roll, badge, achievement, friend and heart. It can't be
        undone.
      </p>
      <form onSubmit={submit} className="mt-3">
        <label htmlFor="settings-delete" className="mb-1 block text-sm text-prose-2">
          Type <span className="font-mono font-semibold text-prose">{displayName}</span> to confirm
        </label>
        <input
          id="settings-delete"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className={`${input} font-mono`}
        />
        {del.error && <p className="mt-2 text-sm text-[var(--status-danger-text)]">{errMsg(del.error)}</p>}
        <button
          type="submit"
          disabled={!matches || del.isPending}
          className="mt-3 rounded-lg bg-[var(--status-danger-text)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {del.isPending ? 'Deleting…' : 'Delete my account'}
        </button>
      </form>
    </Section>
  );
}

export default function Settings() {
  const session = useSession();
  const me = useMe();
  const signOut = useSignOut();
  const navigate = useNavigate();

  useEffect(() => {
    // GET /auth/callback?token= fallback lands here after an email change.
    const p = new URLSearchParams(location.search);
    if (p.get('emailChanged')) {
      toast.success('Email updated');
      history.replaceState(null, '', location.pathname);
    }
  }, []);

  return (
    <div className="mx-auto max-w-md px-[var(--space-page-gutter)] py-10 text-left">
      <h1 className="type-page-title text-prose">Settings</h1>

      {session.isPending ? null : me ? (
        <>
          <Section title="Friend code">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-bold tracking-widest text-prose">{me.friendCode}</span>
              <button
                className="text-prose-3 hover:text-prose"
                aria-label="Copy friend code"
                onClick={() => {
                  void navigator.clipboard?.writeText(me.friendCode).then(() => toast.success('Copied'));
                }}
              >
                <Copy className="size-4" />
              </button>
            </div>
          </Section>
          <NameSection current={me.displayName} />
          <EmailSection />
          <Section title="Notifications">
            <PushToggle pushEnabled={me.pushEnabled} />
          </Section>
          <ThemeSection />
          <Section title="Sign out">
            <button
              className={btn}
              disabled={signOut.isPending}
              onClick={() =>
                signOut.mutate(undefined, {
                  onSuccess: () => {
                    toast('Signed out');
                    navigate('/', { replace: true });
                  },
                })
              }
            >
              Sign out
            </button>
          </Section>
          <DeleteSection displayName={me.displayName} />
        </>
      ) : (
        <>
          <Section title="Account">
            <p className="text-prose-body">Sign in to change your display name, email or delete your account.</p>
            <button className={`${btn} mt-3`} onClick={openSignIn}>
              Sign in
            </button>
          </Section>
          <ThemeSection />
        </>
      )}

      <p className="type-meta mt-8 text-prose-3">
        <Link to="/privacy" className="underline hover:text-prose-2">
          Privacy
        </Link>
      </p>
    </div>
  );
}
