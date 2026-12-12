// Runs pending Drizzle migrations under a Postgres advisory lock (§11.2), so two
// replicas booting at once can't migrate concurrently.
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../env';

/** Arbitrary constant; any process migrating MITdle takes this lock. */
const LOCK_KEY = 727_2026;

export function migrationsFolder(): string {
  // server/drizzle in both the repo and the Docker image (cwd = repo/app root).
  const here = import.meta.dirname ?? '.';
  // server/src/db → ../../drizzle; bundled server/dist → ../drizzle
  const candidates = [resolve('server/drizzle'), resolve(here, '../../drizzle'), resolve(here, '../drizzle')];
  const found = candidates.find((p) => existsSync(resolve(p, 'meta/_journal.json')));
  if (!found) throw new Error(`Migrations folder not found (looked in ${candidates.join(', ')})`);
  return found;
}

export async function runMigrations(url: string = env.DATABASE_URL): Promise<void> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`select pg_advisory_lock(${LOCK_KEY})`;
    try {
      await migrate(drizzle(sql), { migrationsFolder: migrationsFolder() });
    } finally {
      await sql`select pg_advisory_unlock(${LOCK_KEY})`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}
