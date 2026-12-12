// OWNER: agent A (auth). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST   /auth                 AuthStartRequest → OkResponse
//   POST   /auth/hash-sign-in    HashSignInRequest → AuthCompleteResponse
//   GET    /auth/session         → SessionResponse
//   DELETE /auth                 → OkResponse
//   (GET /auth/callback?token= fallback lives in authPages below, mounted at /)
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;

/** Non-/api auth pages, mounted at the site root: GET /auth/callback?token= (server fallback). */
export const authPages = new Hono<AppEnv>();
