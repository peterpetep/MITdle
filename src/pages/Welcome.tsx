// /welcome — "Choose a display name" after a new email's first magic link (§5).
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError, useCreateProfile, useSession } from '../api';
import { DisplayNameField } from '../components/DisplayNameField';

export default function Welcome() {
  const session = useSession();
  const create = useCreateProfile();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [ok, setOk] = useState(false);

  if (session.isPending) return null;
  if (session.data?.status === 'signed_in') return <Navigate to="/" replace />;
  if (session.data?.status !== 'pending') return <Navigate to="/signin" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(name.trim(), {
      onSuccess: (r) => {
        toast.success(`Welcome to MITdle, ${r.user.displayName}!`);
        navigate('/', { replace: true });
      },
    });
  };

  return (
    <div className="mx-auto max-w-sm px-[var(--space-page-gutter)] py-10 text-left">
      <h1 className="type-page-title text-prose">Choose a display name</h1>
      <p className="mt-3 text-prose-body">This is how friends and the leaderboard see you. You can change it later in Settings.</p>
      <form onSubmit={submit} className="mt-6">
        <label htmlFor="welcome-name" className="type-meta mb-1 block font-medium text-prose-2 uppercase">
          Display name
        </label>
        <DisplayNameField id="welcome-name" value={name} onChange={setName} onValidChange={setOk} autoFocus />
        {create.error && (
          <p className="mt-2 text-sm text-[var(--status-danger-text)]">
            {create.error instanceof ApiError ? create.error.message : 'Something went wrong. Try again.'}
          </p>
        )}
        <button
          type="submit"
          disabled={!ok || create.isPending}
          className="type-game-action mt-6 w-full rounded-lg bg-black py-3 text-white hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100 dark:bg-white dark:text-black"
        >
          {create.isPending ? 'Creating…' : 'Create account'}
        </button>
      </form>
    </div>
  );
}
