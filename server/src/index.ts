// App process entry: migrate, load data, serve API + client on PORT.
import { serve } from '@hono/node-server';
import { env } from './env';
import { createApp } from './app';
import { closeDb } from './db/client';
import { runMigrations } from './db/migrate';
import { loadGameData } from './game/classes';
import { stopBoss } from './lib/jobs';

async function main() {
  if (!env.SKIP_MIGRATIONS) {
    await runMigrations();
    console.log('migrations: up to date');
  }
  const data = loadGameData();
  console.log(`data: ${data.classes.length} classes (${data.dataVersion})`);

  process.on('SIGHUP', () => {
    try {
      const d = loadGameData();
      console.log(`data reloaded: ${d.classes.length} classes (${d.dataVersion})`);
    } catch (e) {
      console.error('data reload failed; keeping the previous dataset', e);
    }
  });

  const server = serve({ fetch: createApp().fetch, port: env.PORT, hostname: '0.0.0.0' }, (info) => {
    console.log(`MITdle listening on :${info.port} (${env.APP_URL})`);
  });

  const shutdown = async (sig: string) => {
    console.log(`${sig}: shutting down`);
    server.close();
    await stopBoss().catch(() => {});
    await closeDb().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
