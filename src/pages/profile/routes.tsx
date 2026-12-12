// Profile routes (§8), server mode only. Rendered inside <Routes> in App.tsx.
import { Route } from 'react-router-dom';
import Profile from './Profile';
import RollPage from './RollPage';
import Badges from './Badges';
import BadgeDetail from './BadgeDetail';
import Achievements from './Achievements';
import { UserDex } from '../dex/DexPages';

export const profileRoutes = (
  <>
    <Route path="/u/:name" element={<Profile />} />
    <Route path="/u/:name/roll/:n" element={<RollPage />} />
    <Route path="/u/:name/badges" element={<Badges />} />
    <Route path="/u/:name/badges/:badgeId" element={<BadgeDetail />} />
    <Route path="/u/:name/achievements" element={<Achievements />} />
    <Route path="/u/:name/dex" element={<UserDex />} />
    <Route path="/u/:name/dex/:course" element={<UserDex />} />
  </>
);
