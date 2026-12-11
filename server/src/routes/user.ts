// OWNER: agent A (account parts) + agent D (badges/achievements/favorites). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST   /user/profile          CreateProfileRequest → MeResponse        (A)
//   PUT    /user/profile          UpdateProfileRequest → MeResponse        (A: displayName, pushEnabled; D: featured, title)
//   GET    /user/display-name?name=  → DisplayNameCheckResponse        (A)
//   POST   /user/email-change     EmailChangeRequest → OkResponse          (A)
//   DELETE /user                  DeleteAccountRequest → OkResponse        (A)
//   GET    /user/me               → MeResponse                             (A)
//   GET|PUT /user/favorite-badges FavoriteBadgesBody                       (D)
//   GET    /user/badges           → BadgeCollectionResponse                (D)
//   GET    /user/achievements     → AchievementsResponse                   (D)
//   GET    /user/rolls?cursor=    → Page<RollView>                         (B)
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import showcase from './userShowcase';

const routes = new Hono<AppEnv>();

// Agent D's badge/achievement/favorites routes.
routes.route('/', showcase);

export default routes;
