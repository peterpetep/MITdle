// The Hono app (§3). Exported as a factory so tests can inject a DB and dist dir.
import { Hono } from 'hono';
import type { AppEnv } from './context';
import type { DB } from './db/client';
import { getDb } from './db/client';
import { csrf } from './lib/csrf';
import { canonicalHost } from './lib/proxy';
import { errorBody, handleError } from './lib/errors';
import { loadSession } from './auth/middleware';
import { spa } from './spa';

import config from './routes/config';
import auth, { authPages } from './routes/auth';
import user from './routes/user';
import users from './routes/users';
import home from './routes/home';
import rolls from './routes/rolls';
import stats from './routes/stats';
import leaderboard from './routes/leaderboard';
import friends from './routes/friends';
import feed from './routes/feed';
import activity from './routes/activity';
import notifications from './routes/notifications';
import push from './routes/push';
import og from './routes/og';

export interface AppOptions {
  db?: DB;
  distDir?: string;
}

export function createApp(opts: AppOptions = {}) {
  const app = new Hono<AppEnv>();
  const db = opts.db ?? getDb();

  app.onError(handleError);
  app.use('*', canonicalHost());
  app.use('*', async (c, next) => {
    c.set('db', db);
    await next();
  });

  // ── API ──
  const api = new Hono<AppEnv>();
  api.use('*', csrf());
  api.use('*', loadSession);
  api.use('*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });
  for (const r of [config, auth, user, users, home, rolls, stats, leaderboard, friends, feed, activity, notifications, push]) {
    api.route('/', r);
  }
  api.all('*', (c) => c.json(errorBody('not_found', `No route for ${c.req.method} ${c.req.path}`), 404));
  app.route('/api', api);

  // ── Non-API server routes ──
  app.route('/og', og);
  app.use('/auth/*', loadSession);
  app.route('/', authPages);

  // ── Client ──
  app.route('/', spa(opts.distDir));

  return app;
}
