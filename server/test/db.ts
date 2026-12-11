// Test helper: a fresh, migrated database per test file.
//
//   const t = await testDb();      // in beforeAll; skips the suite if no Postgres
//   afterAll(() => t?.drop());
//
// Needs TEST_DATABASE_URL pointing at a database whose role can CREATE DATABASE,
// e.g. postgres://mitdle:mitdle@localhost:5432/mitdle_test. Without it, DB suites skip.
import postgres from 'postgres';
import { randomBytes } from 'node:crypto';
import { createDb, type DB } from '../src/db/client';
import { runMigrations } from '../src/db/migrate';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
export const hasDb = !!TEST_DATABASE_URL;

export interface TestDb {
  db: DB;
  url: string;
  sql: ReturnType<typeof postgres>;
  /** Deletes all rows from every app table (fast reset between tests). */
  truncate(): Promise<void>;
  drop(): Promise<void>;
}

export async function testDb(): Promise<TestDb> {
  if (!TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL not set');
  const name = `mitdle_t_${randomBytes(5).toString('hex')}`;
  const admin = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE DATABASE ${name}`);
  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${name}`;
  await runMigrations(url.href);
  const { db, sql } = createDb(url.href, { max: 4 });
  return {
    db,
    sql,
    url: url.href,
    async truncate() {
      const rows = await sql<{ tablename: string }[]>`select tablename from pg_tables where schemaname = 'public'`;
      if (rows.length) await sql.unsafe(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} CASCADE`);
    },
    async drop() {
      await sql.end({ timeout: 5 });
      await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end({ timeout: 5 });
    },
  };
}
