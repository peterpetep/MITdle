// Rebuild achievement progress, awards and user_badges from rolls (§8.4, §11.4).
//
//   npm run reconcile -- --user <displayName>
//   npm run reconcile -- --all
//   (in the container: node server/dist/reconcile.js --all)
import { isNull } from 'drizzle-orm';
import { closeDb, getDb } from './db/client';
import { users } from './db/schema';
import { loadGameData } from './game/classes';
import { processUser } from './achievements/process';
import { userByName } from './profiles/queries';

async function main(argv: string[]) {
  const all = argv.includes('--all');
  const i = argv.indexOf('--user');
  const name = i >= 0 ? argv[i + 1] : undefined;
  if (!all && !name) {
    console.error('usage: reconcile --user <displayName> | --all');
    process.exit(2);
  }
  loadGameData();
  const db = getDb();
  const ids = all
    ? (await db.select({ id: users.id }).from(users).where(isNull(users.deletedAt))).map((u) => u.id)
    : [(await userByName(db, name!)).id];
  let changed = 0;
  for (const id of ids) {
    const r = await processUser(db, id, { reconcile: true });
    if (r.upgrades.length || r.lowered) changed++;
  }
  console.log(`reconciled ${ids.length} user(s), ${changed} changed`);
  await closeDb();
}

main(process.argv.slice(2)).catch(async (e) => {
  console.error(e);
  await closeDb().catch(() => {});
  process.exit(1);
});
