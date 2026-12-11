// Opaque keyset cursors over (created_at, id), newest first (§7.2).
import { badRequest } from './errors';

export interface Keyset {
  createdAt: Date;
  id: string;
}

export function encodeCursor(k: Keyset): string {
  return Buffer.from(`${k.createdAt.toISOString()}|${k.id}`).toString('base64url');
}

export function decodeCursor(cursor: string | undefined | null): Keyset | null {
  if (!cursor) return null;
  const raw = Buffer.from(cursor, 'base64url').toString();
  const [iso, id] = raw.split('|');
  const createdAt = new Date(iso ?? '');
  if (!id || Number.isNaN(createdAt.getTime())) throw badRequest('Invalid cursor');
  return { createdAt, id };
}

/**
 * Given `limit + 1` rows fetched newest-first, returns the page and the next cursor.
 * Query with: `WHERE (created_at, id) < (cursor.createdAt, cursor.id) ORDER BY created_at DESC, id DESC LIMIT limit + 1`.
 */
export function pageOf<T extends Keyset, U = T>(rows: T[], limit: number, map: (r: T) => U = (r) => r as unknown as U) {
  const more = rows.length > limit;
  const page = more ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return { items: page.map(map), nextCursor: more && last ? encodeCursor(last) : null };
}
