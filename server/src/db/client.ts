// Postgres connection + Drizzle instance. One pool per process.
import postgres from 'postgres';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { env } from '../env';
import * as schema from './schema';

export type DB = PostgresJsDatabase<typeof schema>;
/** A transaction handle; use it like `db`. */
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];

export function createDb(url: string = env.DATABASE_URL, opts: { max?: number } = {}) {
  const sql = postgres(url, { max: opts.max ?? 10, onnotice: () => {} });
  const db = drizzle(sql, { schema, casing: undefined });
  return { db, sql };
}

let instance: ReturnType<typeof createDb> | null = null;

/** Lazily-created process-wide connection. */
export function getDb(): DB {
  instance ??= createDb();
  return instance.db;
}

export async function closeDb(): Promise<void> {
  if (instance) {
    await instance.sql.end({ timeout: 5 });
    instance = null;
  }
}
