// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   POST   /push-subscriptions  PushSubscribeRequest → OkResponse
//   DELETE /push-subscriptions  PushUnsubscribeRequest → OkResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
