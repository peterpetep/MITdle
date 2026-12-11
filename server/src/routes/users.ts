// OWNER: agent C (search) + agent D (profiles). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /users?q=                         → UserSearchResponse      (C)
//   GET /users/:name                      → PublicProfileResponse   (D)
//   GET /users/:name/rolls?cursor=        → Page<RollView>          (D)
//   GET /users/:name/roll/:n              → RollActivity            (D)
//   GET /users/:name/badges               → BadgeCollectionResponse (D)
//   GET /users/:name/badges/:badgeId      → BadgeDetailResponse     (D)
//   GET /users/:name/achievements         → AchievementsResponse    (D)
import { Hono } from 'hono';
import type { AppEnv } from '../context';
import profiles from './profiles';

const routes = new Hono<AppEnv>();

// Agent D's profile routes (GET /users/:name/...).
routes.route('/', profiles);

export default routes;
