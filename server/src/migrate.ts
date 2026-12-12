// `npm run db:migrate` / `node server/dist/migrate.js`
import { runMigrations } from './db/migrate';

runMigrations()
  .then(() => console.log('migrations: up to date'))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
