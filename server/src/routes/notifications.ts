// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET  /notifications?limit=10        → NotificationsResponse
//   GET  /notifications?count_only=true → UnreadCountResponse
//   POST /notifications/read           MarkReadRequest → UnreadCountResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
