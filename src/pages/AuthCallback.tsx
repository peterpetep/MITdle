// /auth/callback#token=… — the magic link lands here. The token stays in the URL hash so
// it never reaches server logs; we POST it to /api/auth/hash-sign-in (§5).
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError, useHashSignIn } from '../api';
import { openSignIn } from './SignIn';

const ERRORS: Record<string, string> = {
  invalid: 'This link is invalid, expired or already used.',
  email_taken: 'That email already belongs to another MITdle account.',
};

function readToken(): string | null {
  const m = location.hash.match(/token=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const signIn = useHashSignIn();
  const started = useRef(false);
  const [error, setError] = useState<string | null>(() => {
    const code = new URLSearchParams(location.search).get('error');
    return code ? (ERRORS[code] ?? ERRORS.invalid) : null;
  });

  useEffect(() => {
    if (started.current || error) return;
    started.current = true;
    const token = readToken();
    // Drop the token from the address bar and history right away.
    history.replaceState(null, '', location.pathname);
    if (!token) {
      setError(ERRORS.invalid);
      return;
    }
    signIn.mutate(token, {
      onSuccess: (r) => {
        if (r.status === 'pending') navigate('/welcome', { replace: true });
        else if (r.emailChanged) {
          toast.success('Email updated');
          navigate('/settings', { replace: true });
        } else {
          toast.success(`Signed in as ${r.user.displayName}`);
          navigate('/', { replace: true });
        }
      },
      onError: (e) => setError(e instanceof ApiError && e.status === 409 ? ERRORS.email_taken : ERRORS.invalid),
    });
  }, [error, navigate, signIn]);

  return (
    <div className="mx-auto max-w-sm px-[var(--space-page-gutter)] py-16 text-center">
      {error ? (
        <>
          <h1 className="type-section-title text-prose">Couldn't sign you in</h1>
          <p className="mt-3 text-prose-body">{error}</p>
          <div className="mt-6 flex justify-center gap-4 text-sm">
            <button className="text-prose-2 underline hover:text-prose" onClick={openSignIn}>
              Get a new link
            </button>
            <Link className="text-prose-2 underline hover:text-prose" to="/">
              Home
            </Link>
          </div>
        </>
      ) : (
        <p className="text-prose-2">Signing you in…</p>
      )}
    </div>
  );
}
