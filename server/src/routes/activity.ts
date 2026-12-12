// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET         /activity/:rollId         → RollActivity
//   POST|DELETE /activity/:rollId/hearts  → HeartResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
