// The class dex (GET /api/users/:name/dex, GET /api/user/dex): every class a user has rolled.
// Derived from `rolls` (one row per user per day), so there is no table of its own.
// Grouping by course and rarity order happen on the client from classes.json.
import { asc, eq, sql } from 'drizzle-orm';
import type { DB, Tx } from '../db/client';
import { rolls, type User } from '../db/schema';
import { toUserRef } from '../lib/views';
import type { DexEntryView, DexResponse } from '../types';

export async function dexEntries(db: DB | Tx, userId: string): Promise<DexEntryView[]> {
  const rows = await db
    .select({
      classId: rolls.classId,
      rollNumbers: sql<number[]>`array_agg(${rolls.rollNumber} ORDER BY ${rolls.rollNumber})`,
      firstCollectedAt: sql<Date | string>`min(${rolls.createdAt})`,
    })
    .from(rolls)
    .where(eq(rolls.userId, userId))
    .groupBy(rolls.classId)
    .orderBy(asc(sql`min(${rolls.rollNumber})`));
  return rows.map((r) => ({
    classId: r.classId,
    rollNumbers: r.rollNumbers.map(Number),
    firstCollectedAt: new Date(r.firstCollectedAt).toISOString(),
  }));
}

export async function loadDex(db: DB | Tx, user: User): Promise<DexResponse> {
  return { user: toUserRef(user), entries: await dexEntries(db, user.id) };
}
