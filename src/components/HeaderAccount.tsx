// Server-mode header items (§10): Settings and the avatar, or SIGN IN. Only rendered
// when apiEnabled (it needs the react-query provider).
import { Link } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { useMe, useSession } from '../api';
import { openSignIn } from '../pages/SignIn';

export function HeaderAccount() {
  const session = useSession();
  const me = useMe();
  return (
    <>
      <Link to="/settings" aria-label="Settings" className="hover:text-prose">
        <Settings className="size-5" />
      </Link>
      {session.isPending ? (
        <span className="size-7" aria-hidden />
      ) : me ? (
        <Link
          to={`/u/${encodeURIComponent(me.displayName)}`}
          aria-label={`Your profile (${me.displayName})`}
          title={me.displayName}
          className="flex size-7 items-center justify-center rounded-full bg-surface-raised font-mono text-xs font-bold text-prose uppercase ring-1 ring-outline hover:ring-outline-strong"
        >
          {me.displayName.slice(0, 2)}
        </Link>
      ) : session.data?.status === 'pending' ? (
        <Link to="/welcome" className="type-game-action text-xs text-prose hover:underline">
          Finish signup
        </Link>
      ) : (
        <button onClick={openSignIn} className="type-game-action rounded-md bg-black px-3 py-1.5 text-xs text-white dark:bg-white dark:text-black">
          Sign in
        </button>
      )}
    </>
  );
}
