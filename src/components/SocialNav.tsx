import { NavLink } from 'react-router-dom';
import { Rss, Users } from 'lucide-react';
import { apiEnabled, useFriendRequests, useSession } from '../api';
import { Bell } from './Bell';

const link = ({ isActive }: { isActive: boolean }) => `relative flex items-center ${isActive ? 'text-prose' : 'hover:text-prose'}`;

/** Header icons for Feed and Friends (with a pending-requests dot). Server mode, signed in only. */
export function SocialNav() {
  // Static mode has no QueryClient, so bail out before any hook runs.
  return apiEnabled ? <ServerNav /> : null;
}

function ServerNav() {
  const session = useSession();
  return session.data?.status === 'signed_in' ? <SignedInNav /> : null;
}

function SignedInNav() {
  const requests = useFriendRequests();
  const incoming = requests.data?.incoming.length ?? 0;
  return (
    <>
      <NavLink to="/feed" aria-label="Feed" className={link}>
        <Rss className="size-5" />
      </NavLink>
      <NavLink to="/friends" aria-label={incoming ? `Friends, ${incoming} requests` : 'Friends'} className={link}>
        <Users className="size-5" />
        {incoming > 0 && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-rose-500" />}
      </NavLink>
    </>
  );
}

/** The notification bell, placed next to the account menu. Server mode, signed in only. */
export function SocialBell() {
  return apiEnabled ? <ServerBell /> : null;
}

function ServerBell() {
  const session = useSession();
  return session.data?.status === 'signed_in' ? <Bell /> : null;
}

export default SocialNav;
