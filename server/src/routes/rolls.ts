// OWNER: agent B (rolls). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST /rolls        {} → 201 RollCreateResponse | 409 already_rolled + AlreadyRolledExtra
//   POST /rolls/guest  {} → GuestRollResponse (404 unless GUEST_ROLL_CLAIMING_ENABLED)
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
