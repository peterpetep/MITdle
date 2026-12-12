// OWNER: agent B (leaderboards). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET /leaderboard/public?period=&limit=  → LeaderboardResponse
//   GET /leaderboard/friends?period=        → LeaderboardResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
