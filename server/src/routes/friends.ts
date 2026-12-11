// OWNER: agent C (social). Mounted at /api by app.ts; define full paths below /api.
// Contract: request/response types live in server/src/types.ts.
//
//   GET    /friends?include_stats=true          → FriendsResponse
//   GET    /friends/requests                    → FriendRequestsResponse
//   POST   /friends/requests                    SendFriendRequestBody → SendFriendRequestResponse
//   POST   /friends/requests/:id/accept         → AcceptFriendResponse
//   POST   /friends/requests/:id/decline        → OkResponse
//   DELETE /friends/requests/:id                → OkResponse
//   DELETE /friends/:userId                     → OkResponse
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
