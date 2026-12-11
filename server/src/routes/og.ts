// OWNER: lead (S8). Mounted at /og (not /api).
//   GET /og/u/:name.png          720×378 profile card
//   GET /og/u/:name/roll/:n.png  720×378 roll card
import { Hono } from 'hono';
import type { AppEnv } from '../context';

const routes = new Hono<AppEnv>();

export default routes;
